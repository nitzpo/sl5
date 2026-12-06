import type {
  Block,
  BlockState,
  Category,
  CounterStrength,
  DefenseType,
  Scenario,
  Sliders,
  Stage,
  ThreatModel,
} from "./types";
import { STAGES } from "./types";
import { applyBudgetConstraint } from "./budget";
import { isAtOrBelowBaseline } from "./baseline";
import { applyDependencyConstraint } from "./dependencies";
import { computeCategoryScores, counterRelevance, overallSlScore, type RelevanceWeights } from "./scoring";
import {
  acBand,
  aiAfterTopRateFor,
  aiCapabilityFor,
  buildCounterIndex,
  detectionQ,
  evaluateApproach,
  evaluateTier,
  vectorEvaluator,
  type CounterIndex,
  type EvalContext,
  type ModelOptions,
  type PathStep,
  type TierEval,
  type VectorEval,
  type VectorMemo,
} from "./vector-model";
import { distillationProgress } from "./distillation";
import { applyLinkOverrides, applyStructuralP, applyVectorAiShift, type EngineOverrides } from "./overrides";
import { servedInYear } from "./serving";
import {
  bandWord,
  DEFAULT_AI_PROPENSITY,
  DEFAULT_SL_BAR,
  DEFAULT_SL_PROGRESS,
  isSlProgress,
  icd203Word,
  securityLevel,
  type BandWord,
  type Icd203Word,
} from "./threat-sl";

/**
 * The one pipeline every derived number goes through.
 *
 *   budget → prerequisites → (catalogue in force) → vector model at every tier
 *          → campaign per tier → threat-relative SL, approaches, the rogue-AI
 *            meter and the other meters, per-block relevance, programme
 *            completeness
 *
 * Before this existed the Score card, the timeline and the Policy view each
 * re-assembled the engine calls themselves and disagreed about the same
 * posture. Everything that shows a score, a level or a recommendation calls
 * `scorePosture`, so they cannot disagree; `tests/engine/posture.test.ts`
 * asserts it.
 */

export interface PostureInput {
  blocks: Block[];
  model: ThreatModel;
  /** What the reader clicked — before any budget or prerequisite cap. */
  blockStates: Record<string, BlockState>;
  /** Funding priority (see `applyBudgetConstraint`). */
  advanceOrder?: string[];
  year: number;
  sliders: Sliders;
  /** The adversary tier the approach and scenario readouts are for (1–5). The
   * SL itself is computed over every tier. */
  adversaryOc: number;
  /** Whether the model is on the public API in `year`. The app resolves the
   * world's serving trigger into this per year (`servedInYear` in
   * engine/serving.ts); `overrides.servingTrigger` applies one here. */
  modelServedExternally: boolean;
  /** Model switches for tests and the reference-probe fixture. */
  options?: ModelOptions;
  /** What-ifs on the authored constants and the vector map (the talk deck's
   * reruns; `engine/overrides.ts`). Omitted: the engine as shipped. Its
   * `leadTimeMonths`, `buildPace`, `waveCapacity` and `waveCapacityScale` are
   * not read here — they shape the schedules that produce `blockStates` (`computeScriptBlockStates`).
   * Its `servingTrigger` is. The bar is `sliders.sl_bar`. */
  overrides?: EngineOverrides;
}

export interface TierResult {
  tier: number;
  /** Campaign success for OC-tier this year (after detection). */
  p: number;
  band: BandWord;
  detail: Icd203Word;
  held: boolean;
  easiestApproach: string | null;
}

export interface PathCounter {
  blockId: string;
  strength: CounterStrength;
  type: DefenseType;
  /** Factor this counter multiplies the vector by (1 = nothing). */
  multiplier: number;
  /** Share of the vector's success it removes: 1 − multiplier. */
  effect: number;
}

export interface ApproachPathStep {
  stage: Stage;
  vectorId: string;
  p: number;
  baseP: number;
  /** Effective tier the vector was scored at. */
  tier: number;
  counters: PathCounter[];
}

export interface ApproachResult {
  id: string;
  name: string;
  adversary: "human" | "ai";
  /** False for the served approach when the model is not served externally. */
  active: boolean;
  /** OC for human approaches; the AC band for the lab's own model. */
  tier: number;
  /** For the lab's own model: if it is misaligned (it tries), as on the
   * rogue-AI meter. */
  p: number;
  path: ApproachPathStep[];
  needsGovernment: boolean;
}

export interface BlockRelevance {
  /** Approaches with a candidate vector this block counters. */
  approaches: string[];
  /** Approaches whose easiest path (at the adversary tier) runs through a
   * vector this block counters — where it is doing the work right now. */
  binding: string[];
  vectors: Array<{
    vectorId: string;
    strength: CounterStrength;
    /** Factor it applies at the current tier; 1 when not in force. */
    multiplier: number;
    approaches: string[];
  }>;
}

export interface SlResult {
  level: number;
  /** 0–1 toward the next level (1 at SL5). */
  progress: number;
  /** level + progress, capped at 5. */
  value: number;
  marginal: boolean;
  bar: number;
  limitedBy: { tier: number; approach: string | null; path: ApproachPathStep[] } | null;
}

export interface PostureScore {
  /** What each block counts as after the budget and prerequisite caps. */
  effectiveStates: Record<string, BlockState>;
  budgetExceededIds: Set<string>;
  spentMillions: number;
  dependencyUnmetIds: Set<string>;
  dependencyUnmetRequires: Map<string, string[]>;
  /** The blocks in force: the whole catalogue. */
  catalogue: Block[];

  /** The old coverage SL, kept as a secondary readout (1–5). */
  programCompleteness: number;
  categoryScores: Record<Category, number>;

  /** OC1..OC5, index 0 = OC1. */
  tiers: TierResult[];
  sl: SlResult;
  /** Headline approaches: human ones at the adversary OC, the lab's own model
   * (the rogue-AI meter's approach) at this year's AC band. */
  approaches: ApproachResult[];
  /**
   * The rogue-AI meter: the lab's own model, misaligned, getting its weights
   * out or running its own jobs on lab compute (the `ai_insider` approach,
   * V-SELF-*), at this year's AC band. Outside the SL, which measures human
   * attackers only (D32).
   */
  rogueAi: {
    acBand: number;
    /** If the model is misaligned: it tries, and this is its easiest path's
     * success. The meter's main readout. */
    p: number;
    band: BandWord;
    detail: Icd203Word;
    /** `sliders.ai_propensity`, read as: how likely the model is misaligned. */
    misalignment: number;
    /** Overall this year: misalignment × p. The secondary readout. */
    overall: number;
    overallDetail: Icd203Word;
    path: ApproachPathStep[];
  };
  /**
   * @deprecated Compatibility alias for code written before D32 (e.g. the
   * SL5Con deck's scripts): the old shape, with `p` = misalignment × path
   * success (the old propensity × path). It no longer gates SL5. Use `rogueAi`.
   */
  aiInsider: {
    acBand: number;
    p: number;
    pathP: number;
    propensity: number;
    held: boolean;
    band: BandWord;
    detail: Icd203Word;
    floor: number;
    path: ApproachPathStep[];
  };
  /**
   * CONTEXT, not a meter: API distillation (V-ML-5 → V-X-7), capability
   * copied rather than weights. Since B1 (Nov 2026) distillation is an
   * approach inside the SL (`capability_copy`, in `tiers` and `approaches`),
   * so `p` repeats that approach at the adversary OC and must not be read as a
   * second count. `cumulative` is the context the rail keeps.
   */
  capabilityLeakage: {
    /** Always "context" (see above). */
    role: "context";
    active: boolean;
    /** Per campaign at the adversary OC: the SL approach's own value. */
    p: number;
    band: BandWord;
    detail: Icd203Word;
    /** Cumulative extraction since 2026 (`distillationProgress`), with the
     * rate cut by every counter on the distillation path. */
    cumulative: number;
    path: ApproachPathStep[];
  };
  /** Sabotage by the lab's own model (V-SELF-5), overall this year:
   * misalignment × its success if it tries. Outside SL. */
  integrity: { acBand: number; p: number; band: BandWord; detail: Icd203Word; path: ApproachPathStep[] };
  detection: { q: number };
  /** Campaign success against the adversary OC: tiers[adversaryOc − 1].p. */
  campaign: number;
  /** Scenario (story) path success, by scenario id. */
  scenarios: Record<string, number>;
  blockRelevance: Record<string, BlockRelevance>;
}

/**
 * The security level a posture needs to stop this adversary: SL-n stops OC-n,
 * so the target is the adversary tier, clamped to the 1–5 scale.
 */
export function targetSl(adversaryOc: number): number {
  return Math.min(5, Math.max(1, adversaryOc));
}

// Relevance depends only on the catalogue, so cache it by identity.
const relevanceCache = new WeakMap<Block[], RelevanceWeights>();

/** `counterRelevance(blocks)`, memoized on the array's identity. */
export function threatRelevance(blocks: Block[]): RelevanceWeights {
  let weights = relevanceCache.get(blocks);
  if (!weights) {
    weights = counterRelevance(blocks);
    relevanceCache.set(blocks, weights);
  }
  return weights;
}

/**
 * The funding order after the program starts paying for `ids`, in that
 * sequence. Any of them not already costing money joins the END of the queue
 * — the same rule the store applies — so a what-if can only ever unfund its
 * own blocks, never an earlier commitment.
 */
export function orderAfterActivating(
  input: Pick<PostureInput, "blocks" | "blockStates" | "advanceOrder">,
  ids: string[]
): string[] {
  const byId = new Map(input.blocks.map((b) => [b.id, b]));
  const costing = (id: string) => {
    const block = byId.get(id);
    const state = input.blockStates[id] ?? "not_started";
    return !!block && state !== "not_started" && !isAtOrBelowBaseline(block, state);
  };
  const joining = ids.filter((id) => !costing(id));
  return [...(input.advanceOrder ?? []).filter((id) => !joining.includes(id)), ...joining];
}

/** The budget then the prerequisite cap, in that order — the states a posture
 * actually delivers. */
export function effectivePosture(
  input: Pick<PostureInput, "blocks" | "blockStates" | "advanceOrder" | "sliders">
) {
  const catalogue = input.blocks;
  const {
    effectiveStates: budgeted,
    exceededIds: budgetExceededIds,
    spentMillions,
  } = applyBudgetConstraint(catalogue, input.blockStates, input.sliders.budget_millions, {
    order: input.advanceOrder,
    riskTolerance: input.sliders.risk_tolerance,
  });
  const {
    effectiveStates,
    unmetIds: dependencyUnmetIds,
    unmetRequires: dependencyUnmetRequires,
  } = applyDependencyConstraint(catalogue, budgeted);
  return {
    catalogue,
    effectiveStates,
    budgetExceededIds,
    spentMillions,
    dependencyUnmetIds,
    dependencyUnmetRequires,
  };
}

function describePath(path: PathStep[], evalV: (id: string) => VectorEval | undefined): ApproachPathStep[] {
  return path.map((s) => {
    const e = evalV(s.vectorId)!;
    return {
      stage: s.stage,
      vectorId: s.vectorId,
      p: e.p,
      baseP: e.baseP,
      tier: e.tier,
      counters: e.applied
        .filter((a) => a.multiplier < 1)
        .map((a) => ({
          blockId: a.blockId,
          strength: a.strength,
          type: a.type,
          multiplier: a.multiplier,
          effect: 1 - a.multiplier,
        })),
    };
  });
}

/** A scenario's success as told: every step has to work, so it is the product
 * over its distinct vectors (a vector used in two steps counts once). Unlike an
 * approach, a scenario is one specific way in, not the attacker's easiest, so
 * every block that counters one of its vectors moves it. */
function scenarioSuccess(s: Scenario, evalV: (id: string) => VectorEval | undefined) {
  if (s.vectors.length === 0) return 0;
  return [...new Set(s.vectors)].reduce((p, id) => p * (evalV(id)?.p ?? 0), 1);
}

/**
 * The engine a posture is scored with, after the overrides and the caps: the
 * vectors and the catalogue's links as the overrides edit them, the posture
 * after its budget and prerequisite caps, whether the model is on the public
 * API this year, and the vector model's context (counters, AI capability,
 * detection). `scorePosture` and `scoreTiers` both start here, so a what-if
 * reads the same in both.
 */
function engineFor(input: Omit<PostureInput, "adversaryOc">, memo?: VectorMemo) {
  const overrides = input.overrides ?? input.options?.overrides;
  // Per-vector AI shifts (`overrides.vectorAiShift`) and structural base ps
  // (`overrides.structuralExitP`) edit the vectors every evaluation below
  // reads. Without them these are the model's own.
  const vectors = applyStructuralP(
    applyVectorAiShift(input.model.vectors, overrides?.vectorAiShift),
    overrides?.structuralExitP
  );
  const model = vectors === input.model.vectors ? input.model : { ...input.model, vectors };
  const vectorsById = new Map(model.vectors.map((v) => [v.id, v]));
  // Link overrides edit the catalogue's vector map; everything below — the
  // counters, the relevance, programme completeness — reads the edited one.
  // Without them this is `input.blocks` itself.
  const links = overrides?.linkOverrides;
  const blocks = links?.length ? applyLinkOverrides(input.blocks, links, new Set(vectorsById.keys())) : input.blocks;
  const posture = effectivePosture({ ...input, blocks });
  const { effectiveStates, catalogue } = posture;
  const opts: ModelOptions = overrides ? { ...input.options, overrides } : (input.options ?? {});
  const sliders = input.sliders;
  // The serving trigger, when an override sets one: a served model counts as
  // internal from the year it fires (`engine/serving.ts`). The app passes the
  // already-resolved value for each year instead (`servedInYear`).
  const served = overrides?.servingTrigger
    ? servedInYear(input.year, {
        modelServedExternally: input.modelServedExternally,
        servingTrigger: overrides.servingTrigger,
        aiTimeline: sliders.ai_timeline,
      })
    : input.modelServedExternally;
  const aiCap = aiCapabilityFor(input.year, sliders, opts);

  // The vector model.
  const counters: CounterIndex = buildCounterIndex(catalogue, effectiveStates, input.year, sliders, opts);
  const ctx: EvalContext = { model, vectorsById, counters, aiCap, sliders, opts, ...(memo ? { memo } : {}) };
  const q = detectionQ(catalogue, effectiveStates, input.year, sliders, aiCap, opts);
  return { overrides, model, vectorsById, blocks, posture, opts, sliders, served, aiCap, ctx, q };
}

/** The lab's own model at this year's AC band, if it is misaligned (it tries):
 * the rogue-AI meter's approach and its easiest path. */
function ownModelEval(ctx: EvalContext, aiCap: number) {
  const ac = acBand(aiCap);
  const evalAi = vectorEvaluator(ctx, ac);
  const aiApproach = ctx.model.approaches.find((a) => a.adversary === "ai" && a.headline);
  const aiEval = aiApproach ? evaluateApproach(aiApproach, evalAi, ctx.vectorsById) : { p: 0, path: [] as PathStep[] };
  return { ac, evalAi, aiApproach, aiEval };
}

/** The tiers asked for and the rogue-AI meter, without the readouts. */
export interface TiersScore {
  /** One `TierEval` per tier asked for, in the order asked. Each tier's `p` is
   * `scorePosture`'s `tiers[n − 1].p`; each approach's `path` is its easiest
   * path at that tier. */
  tiers: TierEval[];
  /** `scorePosture`'s `rogueAi`: `p` if the model is misaligned, `overall` =
   * misalignment × p, and the easiest path's vectors. */
  rogueAi: { acBand: number; p: number; overall: number; path: PathStep[] };
  /** The blocks in force, after any link overrides (`scorePosture`'s
   * `catalogue`): which block counters which vector here. */
  catalogue: Block[];
}

/**
 * The tier campaigns and the rogue-AI meter alone: the calls `scorePosture`
 * makes for them (the same overrides, caps, counters and detection, through
 * `engineFor`), without programme completeness, the scenarios, the per-block
 * relevance or the other readouts. A tenth of the time for one tier, for code
 * that runs the engine on many candidate postures (the threat-first story
 * order, `timelapse/plan.ts`). `tests/engine/posture.test.ts` checks it
 * matches `scorePosture` number for number. `memo` keeps vector evaluations
 * across calls (`VectorMemo`); it changes no number.
 */
export function scoreTiers(
  input: Omit<PostureInput, "adversaryOc">,
  tiers: readonly number[] = [1, 2, 3, 4, 5],
  memo?: VectorMemo
): TiersScore {
  const e = engineFor(input, memo);
  const misalignment = e.sliders.ai_propensity ?? DEFAULT_AI_PROPENSITY;
  const own = ownModelEval(e.ctx, e.aiCap);
  return {
    tiers: tiers.map((n) => evaluateTier(e.ctx, n, e.served, e.q)),
    rogueAi: { acBand: own.ac, p: own.aiEval.p, overall: misalignment * own.aiEval.p, path: own.aiEval.path },
    catalogue: e.posture.catalogue,
  };
}

/** Score a posture. */
export function scorePosture(input: PostureInput): PostureScore {
  const { overrides, model, vectorsById, blocks, posture, opts, sliders, served, aiCap, ctx, q } = engineFor(input);
  const { effectiveStates, catalogue } = posture;
  const bar = sliders.sl_bar ?? DEFAULT_SL_BAR;
  const misalignment = sliders.ai_propensity ?? DEFAULT_AI_PROPENSITY;
  // What AI does after 2030 (the world's option, or the override), for the
  // readouts that read the curve themselves: completeness and distillation.
  const aiAfterTopRate = aiAfterTopRateFor(sliders, opts);
  const adversaryOc = Math.min(5, Math.max(1, Math.round(input.adversaryOc)));

  // Programme completeness: the old coverage score.
  const categoryScores = computeCategoryScores(
    catalogue,
    effectiveStates,
    input.year,
    sliders,
    threatRelevance(blocks),
    undefined,
    aiAfterTopRate
  );
  const programCompleteness = overallSlScore(categoryScores);

  const tierEvals: TierEval[] = [1, 2, 3, 4, 5].map((n) => evaluateTier(ctx, n, served, q));
  const tiers: TierResult[] = tierEvals.map((t) => {
    const easiest = t.approaches
      .filter((a) => a.active)
      .reduce<(typeof t.approaches)[number] | null>((m, a) => (!m || a.p > m.p ? a : m), null);
    return {
      tier: t.tier,
      p: t.p,
      band: bandWord(t.p, bar),
      detail: icd203Word(t.p),
      held: t.p < bar,
      easiestApproach: easiest?.approachId ?? null,
    };
  });

  // The SL: human attackers only.
  // How the decimal reads: the override, else the world's (default "jump").
  const progressMode = overrides?.slProgress ?? (isSlProgress(sliders.sl_progress) ? sliders.sl_progress : DEFAULT_SL_PROGRESS);
  const level = securityLevel({ tierP: tiers.map((t) => t.p), bar, progressMode });

  // The lab's own model, at this year's AC band: the rogue-AI meter. If it is
  // misaligned it tries (as a human attacker is scored "if they try");
  // misalignment, the uncertain input, enters only the overall readout.
  const { ac, evalAi, aiApproach, aiEval } = ownModelEval(ctx, aiCap);
  const aiP = aiEval.p;
  const aiOverall = misalignment * aiP;

  // Approaches at the adversary tier.
  const evalAt = vectorEvaluator(ctx, adversaryOc);
  const atTier = tierEvals[adversaryOc - 1];
  const nameOf = new Map(model.approaches.map((a) => [a.id, a.name]));
  const needsGov = (path: PathStep[]) => path.some((s) => vectorsById.get(s.vectorId)?.needs_government);
  const approaches: ApproachResult[] = atTier.approaches.map((a) => ({
    id: a.approachId,
    name: nameOf.get(a.approachId) ?? a.approachId,
    adversary: "human",
    active: a.active,
    tier: adversaryOc,
    p: a.p,
    path: describePath(a.path, evalAt),
    needsGovernment: needsGov(a.path),
  }));
  const aiPath = describePath(aiEval.path, evalAi);
  if (aiApproach) {
    approaches.push({
      id: aiApproach.id,
      name: aiApproach.name,
      adversary: "ai",
      active: true,
      tier: ac,
      p: aiP,
      path: aiPath,
      needsGovernment: needsGov(aiEval.path),
    });
  }

  // Context and meters outside the SL. Distillation (the capability_copy
  // approach) is inside the SL since B1 (Nov 2026); its readout here is
  // context: the same approach at the adversary tier, and how much has been
  // copied since 2026.
  const capApproach = model.approaches.find((a) => a.meter === "capability_leakage");
  const capEval = capApproach ? evaluateApproach(capApproach, evalAt, vectorsById) : { p: 0, path: [] };
  const capActive = !!capApproach && (!capApproach.requires_external_serving || served);
  const capP = capActive ? capEval.p : 0;
  // The extraction rate is cut by every counter on the distillation path: what
  // each answer teaches (entry) and how much leaves (the API exit).
  const capMultiplier = capEval.path.reduce((m, s) => m * (evalAt(s.vectorId)?.multiplier ?? 1), 1);
  const cumulative = capActive
    ? distillationProgress(input.year, 2026, 1 - capMultiplier, sliders.ai_timeline, {}, aiAfterTopRate)
    : 0;
  const intApproach = model.approaches.find((a) => a.meter === "integrity");
  const intEval = intApproach ? evaluateApproach(intApproach, evalAi, vectorsById) : { p: 0, path: [] };
  const intP = misalignment * intEval.p;

  // Scenarios (stories): each told as one specific path.
  const scenarios: Record<string, number> = {};
  for (const s of model.scenarios) {
    const approach = model.approaches.find((a) => a.id === s.approach);
    const isAi = approach?.adversary === "ai";
    const live = !s.requires_external_serving || served;
    // The own model's scenarios, like its meter, are told as if it is misaligned.
    scenarios[s.id] = live ? scenarioSuccess(s, isAi ? evalAi : evalAt) : 0;
  }

  // Which approaches and vectors each block touches, at the current posture.
  const candidateApproaches = new Map<string, string[]>();
  for (const a of model.approaches) {
    for (const st of STAGES) {
      for (const vid of a.stages[st]) {
        const list = candidateApproaches.get(vid) ?? [];
        if (!list.includes(a.id)) list.push(a.id);
        candidateApproaches.set(vid, list);
      }
    }
  }
  const onPath = new Map<string, Set<string>>(); // vector → approaches whose easiest path uses it
  const notePath = (approachId: string, path: PathStep[]) => {
    for (const s of path) {
      const set = onPath.get(s.vectorId) ?? new Set();
      set.add(approachId);
      onPath.set(s.vectorId, set);
    }
  };
  for (const a of atTier.approaches) if (a.active) notePath(a.approachId, a.path);
  if (aiApproach) notePath(aiApproach.id, aiEval.path);
  if (capApproach && capActive) notePath(capApproach.id, capEval.path);
  if (intApproach) notePath(intApproach.id, intEval.path);

  const blockRelevance: Record<string, BlockRelevance> = {};
  for (const b of catalogue) {
    const approachesTouched = new Set<string>();
    const binding = new Set<string>();
    const vectors: BlockRelevance["vectors"] = [];
    for (const c of b.counters ?? []) {
      const v = vectorsById.get(c.vector_id);
      if (!v) continue;
      const e = v.source === "authored" ? evalAi(c.vector_id) : evalAt(c.vector_id);
      const applied = e?.applied.find((a) => a.blockId === b.id);
      const aps = candidateApproaches.get(c.vector_id) ?? [];
      aps.forEach((x) => approachesTouched.add(x));
      onPath.get(c.vector_id)?.forEach((x) => binding.add(x));
      vectors.push({ vectorId: c.vector_id, strength: c.strength, multiplier: applied?.multiplier ?? 1, approaches: aps });
    }
    blockRelevance[b.id] = { approaches: [...approachesTouched], binding: [...binding], vectors };
  }

  // limitedBy: the tier that blocks the next level and its easiest path there.
  let limitedBy: SlResult["limitedBy"] = null;
  if (level.blocking) {
    const t = tierEvals[level.blocking.tier - 1];
    const top = t.approaches.filter((a) => a.active).reduce<(typeof t.approaches)[number] | null>(
      (m, a) => (!m || a.p > m.p ? a : m),
      null
    );
    limitedBy = {
      tier: level.blocking.tier,
      approach: top?.approachId ?? null,
      path: top ? describePath(top.path, vectorEvaluator(ctx, level.blocking.tier)) : [],
    };
  }

  const campaign = tiers[adversaryOc - 1].p;
  return {
    ...posture,
    programCompleteness,
    categoryScores,
    tiers,
    sl: { ...level, bar, limitedBy },
    approaches,
    rogueAi: {
      acBand: ac,
      p: aiP,
      band: bandWord(aiP, bar),
      detail: icd203Word(aiP),
      misalignment,
      overall: aiOverall,
      overallDetail: icd203Word(aiOverall),
      path: aiPath,
    },
    aiInsider: {
      acBand: ac,
      p: aiOverall,
      pathP: aiP,
      propensity: misalignment,
      held: aiOverall < bar,
      band: bandWord(aiOverall, bar),
      detail: icd203Word(aiOverall),
      floor: 0,
      path: aiPath,
    },
    capabilityLeakage: {
      role: "context",
      active: capActive,
      p: capP,
      band: bandWord(capP, bar),
      detail: icd203Word(capP),
      cumulative,
      path: capActive ? describePath(capEval.path, evalAt) : [],
    },
    integrity: {
      acBand: ac,
      p: intP,
      band: bandWord(intP, bar),
      detail: icd203Word(intP),
      path: describePath(intEval.path, evalAi),
    },
    detection: { q },
    campaign,
    scenarios,
    blockRelevance,
  };
}
