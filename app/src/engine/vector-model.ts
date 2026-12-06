import type {
  AcTable,
  Approach,
  AttackVector,
  Block,
  BlockState,
  CounterStrength,
  DefenseType,
  OcTable,
  Sliders,
  Stage,
  ThreatModel,
} from "./types";
import { STAGES } from "./types";
import { counterRetention } from "./breach";
import { blockEffectiveness } from "./scoring";
import { aiAfterTopRateOf, getAiCapability } from "./ai-curve";
import type { EngineOverrides } from "./overrides";

/**
 * The vector backbone: RAND's attack vectors, staged into approaches, against
 * the blocks that counter them.
 *
 *   vector p     = feasibility(effective tier) × counter stack × government relief
 *   path         = one vector per stage (entry → reach the weights → get them out)
 *   approach p   = the attacker's easiest path within the approach
 *   campaign p   = at least one headline approach works, tried most-likely first,
 *                  with a chance q that a failed attempt is caught and stops it
 *
 * A counter's erosion is read relative to the tier the control was built for
 * (`DESIGN_TIER_RELIEF`), and AI-augmented defenses win back part of the
 * attacker's AI uplift (`DEFENDER_AI_SHARE`).
 *
 * Everything here is a pure function of (threat model, catalogue, effective
 * block states, year, sliders). See research/scoring-model.md for the
 * constants' rationale and the calibration they produce.
 */

// --------------------------------------------------------------------------
// Constants (authored; each is explained in research/scoring-model.md)
// --------------------------------------------------------------------------

/** RAND Table 5.2 score → probability that one operation completes this step
 * against an SL1-grade victim. 2–5 are the midpoints of RAND's bins; a 1
 * ("up to 20%", RAND calls it likely infeasible) is read as 0.02 rather than
 * the 0.10 midpoint, which is what lets an undefended lab hold OC1. */
export const SCORE_TO_P: Readonly<Record<number, number>> = { 1: 0.02, 2: 0.3, 3: 0.5, 4: 0.7, 5: 0.9 };

/** The best strong counter on a vector multiplies it by this. */
export const STRONG_MULTIPLIER = 0.3;
/** Every further counter (extra strong ones first, then partials), most
 * durable first, multiplies by the next rung. Counters past the last rung add
 * nothing: diminishing returns. */
export const LADDER: readonly number[] = [0.8, 0.9, 0.95];

/** Detection: the chance a failed attempt is caught and the campaign stopped,
 * built from DET-01 (security operations) and DEC-01 (deception). Mature both:
 * 0.4 + 0.1 = 0.5. */
export const DETECTION_BLOCKS: Readonly<Record<string, number>> = { "DET-01": 0.4, "DEC-01": 0.1 };
/** q falls by this share at full AI capability (AI-assisted evasion). */
export const DETECTION_AI_EROSION = 0.4;

/** At full government cooperation, a `needs_government` vector is halved.
 * Small, but not inert: V-HUM-5 (access the organisation itself approves) is
 * the insider approach's next bottleneck at OC5 after bribery, so in the
 * favourable world removing the relief raises the full catalogue's OC5
 * campaign by about 0.01 and costs Proactive and Crash 0.02–0.03 of SL in
 * 2030. In the app's default world (gov_cooperation 0.2, a factor of 0.9) it
 * moves almost nothing, so a sensitivity sweep run only there misses it. */
export const GOVERNMENT_RELIEF = 0.5;

/** Erosion is read relative to what a control was built for: a control first
 * required at SL-d (`sl_requirement.first_required`) reads its erosion band
 * this many tiers lower per level above SL1, i.e. at
 * max(1, tier − DESIGN_TIER_RELIEF·(d − 1)). RAND specifies SL-n's measures to
 * thwart OC-n, so an SL5-grade insider programme holds up against OC5 better
 * than an SL2-grade background check does. 0.75 is the reading that lets the
 * mature catalogue — RAND's SL5 benchmark plus the SL5 Standard — hold OC5 in
 * the app's default world, as RAND defines SL5 to; it still leaves SL5-grade
 * monitoring losing about a fifth of its effect against OC5, and commodity
 * controls losing about half. See research/scoring-model.md, Part 3. */
export const DESIGN_TIER_RELIEF = 0.75;

/** Defender AI: an AI-augmented defense (a block flagged `defender_ai`:
 * detection, monitoring, review, patching) wins back this share of the
 * attacker's AI uplift on the vectors it counters, and the same share of the
 * AI erosion of detection q. It is bounded by the attacker's uplift, so it can
 * never make a later year safer than an earlier one, and never acts where
 * attacker AI does not. */
export const DEFENDER_AI_SHARE = 0.5;

/** OC5's AI lift (B4, Nov 2026). RAND's scale stops at OC5, so the attacker's
 * effective tier is capped there (`effectiveTier`) and AI gives the top tier no
 * new capability. The part of the lift that would land above 5 (OC + ai_shift
 * × aiCap − 5, where positive) counts at this share as speed only: it is added
 * to the tier counters erode at (`erosionInputTier`), so it wears defenses
 * down faster (probabilistic ones most: detection, monitoring, response), and
 * never raises feasibility. A quarter of what the lower tiers get, as the user
 * asked (Notion rows 27 and 52); the size is the user's judgement, not RAND's.
 * It moves OC5 by about +0.002–0.003. OC5 already gains from AI without it,
 * through detection q (AI-assisted evasion, `DETECTION_AI_EROSION`): about
 * 6–11% more campaign success by 2030. */
export const ABOVE_TOP_SPEED_SHARE = 0.25;

// --------------------------------------------------------------------------
// Options (the defaults are the app's model; tests reproduce the probe with them)
// --------------------------------------------------------------------------

export interface ModelOptions {
  /** Override the score → probability table (the reference probe reads a 1 as 0.05). */
  scoreToP?: Readonly<Record<number, number>>;
  /** Counter erosion with attacker tier (default true). */
  erosion?: boolean;
  /** Override the year's AI capability (0–1). */
  aiCapability?: number;
  /** Campaign-level detection q (default true). */
  detection?: boolean;
  /** Read erosion relative to each control's design tier (default true). */
  designTierRelief?: boolean;
  /** Defender AI on `defender_ai` blocks (default true). */
  defenderAi?: boolean;
  /** Treat every operational counter as fully effective (state 1.0, no slider
   * penalties, no enablement discount) — the reference probe's "all mature". */
  idealCounters?: boolean;
  /** What-ifs on the authored constants (see `engine/overrides.ts`). Omitted
   * fields keep the constants above. `scorePosture` fills this from its own
   * `overrides`. */
  overrides?: EngineOverrides;
}

/** The authored constants as this call sees them: the defaults above, with
 * any `opts.overrides` on top. */
export interface EngineConstants {
  scoreToP: Readonly<Record<number, number>>;
  strongMultiplier: number;
  ladder: readonly number[];
  detectionBlocks: Readonly<Record<string, number>>;
  detectionAiErosion: number;
  governmentRelief: number;
  designTierRelief: number;
  defenderAiShare: number;
  aboveTopShare: number;
}

const DEFAULT_CONSTANTS: EngineConstants = {
  scoreToP: SCORE_TO_P,
  strongMultiplier: STRONG_MULTIPLIER,
  ladder: LADDER,
  detectionBlocks: DETECTION_BLOCKS,
  detectionAiErosion: DETECTION_AI_EROSION,
  governmentRelief: GOVERNMENT_RELIEF,
  designTierRelief: DESIGN_TIER_RELIEF,
  defenderAiShare: DEFENDER_AI_SHARE,
  aboveTopShare: ABOVE_TOP_SPEED_SHARE,
};
const resolvedCache = new WeakMap<object, EngineConstants>();

/**
 * Resolve the constants for these options, memoised on the overrides object so
 * the hot paths (one call per vector evaluation) don't rebuild it. With no
 * overrides it is the shipped constants themselves. `opts.scoreToP` (the
 * reference probe's table) still applies; an `overrides.scoreToP` merges over
 * whichever table that leaves.
 */
export function engineConstants(opts: Pick<ModelOptions, "overrides" | "scoreToP"> = {}): EngineConstants {
  const o = opts.overrides;
  const probe = opts.scoreToP;
  if (!o && !probe) return DEFAULT_CONSTANTS;
  if (o && probe) return resolveConstants(o, probe); // only ever in a test: not cached
  const key: object = o ?? probe!;
  let c = resolvedCache.get(key);
  if (!c) {
    c = resolveConstants(o ?? {}, probe ?? SCORE_TO_P);
    resolvedCache.set(key, c);
  }
  return c;
}

/** A partial table's entries that are set (an explicit `undefined` keeps the default). */
const setEntries = (t: object) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined));

function resolveConstants(o: EngineOverrides, baseP: Readonly<Record<number, number>>): EngineConstants {
  return {
    scoreToP: o.scoreToP ? { ...baseP, ...setEntries(o.scoreToP) } : baseP,
    strongMultiplier: o.strongMultiplier ?? STRONG_MULTIPLIER,
    ladder: o.ladder ?? LADDER,
    detectionBlocks: o.detectionBlocks ? { ...DETECTION_BLOCKS, ...setEntries(o.detectionBlocks) } : DETECTION_BLOCKS,
    detectionAiErosion: o.detectionAiErosion ?? DETECTION_AI_EROSION,
    governmentRelief: o.governmentRelief ?? GOVERNMENT_RELIEF,
    designTierRelief: o.designTierRelief ?? DESIGN_TIER_RELIEF,
    defenderAiShare: o.defenderAiShare ?? DEFENDER_AI_SHARE,
    aboveTopShare: o.aboveTopShare ?? ABOVE_TOP_SPEED_SHARE,
  };
}

// --------------------------------------------------------------------------
// Counters in force
// --------------------------------------------------------------------------

export interface CounterInForce {
  blockId: string;
  strength: CounterStrength;
  type: DefenseType;
  /** Block effectiveness 0–1: state × slider multipliers × enablement, with NO
   * defender-side AI erosion (AI enters through the attacker's tier instead). */
  effectiveness: number;
  /** The SL that first requires this control (`sl_requirement.first_required`):
   * the tier it was built to hold. Absent: 1 (no relief). */
  designTier?: number;
  /** The block is AI-augmented (`defender_ai`). */
  defenderAi?: boolean;
  /** For a `strong_needs_government` link: the share of its strong rung in
   * force (= gov_cooperation). Absent: 1. On the ladder it counts in full. */
  strongShare?: number;
}

/** Vector id → the counters the deployed posture puts on it. */
export type CounterIndex = Map<string, CounterInForce[]>;

export function buildCounterIndex(
  blocks: Block[],
  states: Record<string, BlockState | string>,
  year: number,
  sliders: Sliders,
  opts: ModelOptions = {}
): CounterIndex {
  const index: CounterIndex = new Map();
  for (const block of blocks) {
    const state = states[block.id] ?? "not_started";
    let effectiveness: number;
    if (opts.idealCounters) {
      effectiveness = state === "deployed" || state === "mature" ? 1 : 0;
    } else {
      effectiveness = blockEffectiveness(block, state, year, sliders, {
        aiErosion: false,
        blockStates: states,
      });
    }
    if (effectiveness <= 0) continue;
    for (const c of block.counters ?? []) {
      const list = index.get(c.vector_id) ?? [];
      list.push({
        blockId: block.id,
        strength: c.strength,
        type: c.type_override ?? block.defense_type,
        effectiveness,
        designTier: block.sl_requirement?.first_required ?? 1,
        defenderAi: !!block.defender_ai,
        ...(c.strong_needs_government && c.strength === "strong"
          ? { strongShare: opts.idealCounters ? 1 : Math.min(1, Math.max(0, sliders.gov_cooperation)) }
          : {}),
      });
      index.set(c.vector_id, list);
    }
  }
  return index;
}

// --------------------------------------------------------------------------
// Counter stacking
// --------------------------------------------------------------------------

/**
 * The tier a counter's erosion band is read at.
 *
 *   max(1, tier − DESIGN_TIER_RELIEF·(design − 1))   relative to what it was built for
 *     − DEFENDER_AI_SHARE·aiUplift                   AI-augmented defenses only
 *
 * `tier` is the attacker's effective tier on the vector and `aiUplift` the part
 * of it AI added (see `evaluateVector`). Non-decreasing in the attacker's tier
 * and in the year: the defender-AI term never exceeds the uplift it offsets.
 * `counterRetention` clamps the result to the band.
 */
export function erosionTier(
  c: Pick<CounterInForce, "designTier" | "defenderAi">,
  tier: number,
  aiUplift = 0,
  opts: Pick<ModelOptions, "designTierRelief" | "defenderAi" | "overrides"> = {}
): number {
  const k = engineConstants(opts);
  const relief = opts.designTierRelief === false ? 0 : k.designTierRelief * Math.max(0, (c.designTier ?? 1) - 1);
  const won = opts.defenderAi !== false && c.defenderAi ? k.defenderAiShare * Math.max(0, aiUplift) : 0;
  return Math.max(1, tier - relief) - won;
}

export interface AppliedCounter {
  blockId: string;
  strength: CounterStrength;
  type: DefenseType;
  /** The rung this counter took (0.3 for the best strong, then the ladder);
   * null when it was past the last rung and added nothing. */
  rung: number | null;
  /** The factor it multiplied the vector by (1 = nothing). */
  multiplier: number;
}

/**
 * Stack the counters on one vector at one effective tier.
 *
 * Each counter's reach x = retention(type, tier) × effectiveness. One strong
 * counter takes the 0.3 rung; every other counter (strong or partial) takes
 * the ladder 0.8, 0.9, 0.95 in order of reach, most effective first; counters
 * past the last rung add nothing. A counter on rung r multiplies by
 * 1 − (1 − r)·x, so an absent or eroded counter falls back toward 1.
 *
 * Which strong counter takes the 0.3 rung is chosen to give the defender the
 * most credit (usually the one with the highest reach). Equivalently, the
 * result is the minimum over every valid rung assignment — and that is what
 * makes it monotone: raising one counter's reach lowers every assignment's
 * product, and adding a counter only adds assignments, so the minimum can
 * never rise. (The reference probe put extra strong counters ahead of partials
 * on the ladder. With fractional effectiveness that is not monotone: a
 * barely-started strong counter took the 0.8 rung and pushed a mature partial
 * down, so starting a block raised success.)
 *
 * Partials alone can never beat one strong counter: with three rungs the best
 * they reach is 0.8·0.9·0.95 = 0.684 > 0.3.
 *
 * A `strong_needs_government` link (RAND: the SL5 version needs the national
 * security community) takes the strong rung scaled by `strongShare`
 * (gov_cooperation): at 0 it can only sit on the ladder, like a partial; at 1
 * it is a full strong counter. Monotone in gov_cooperation for the same reason
 * as above: the share only raises one assignment's reach.
 */
export function stackCounters(
  counters: CounterInForce[],
  tier: number,
  erosion = true,
  aiUplift = 0,
  opts: Pick<ModelOptions, "designTierRelief" | "defenderAi" | "overrides"> = {}
): { multiplier: number; applied: AppliedCounter[] } {
  const { strongMultiplier, ladder: rungs } = engineConstants(opts);
  const reach = (c: CounterInForce) =>
    (erosion ? counterRetention(c.type, erosionTier(c, tier, aiUplift, opts)) : 1) * c.effectiveness;
  const byReach = (a: CounterInForce, b: CounterInForce) =>
    reach(b) - reach(a) || a.blockId.localeCompare(b.blockId);

  // The ladder for a given set: most effective first onto 0.8, 0.9, 0.95.
  const ladder = (cs: CounterInForce[]) => {
    const sorted = [...cs].sort(byReach);
    let m = 1;
    const applied: AppliedCounter[] = sorted.map((c, i) => {
      const rung = i < rungs.length ? rungs[i] : null;
      const f = rung === null ? 1 : 1 - (1 - rung) * reach(c);
      m *= f;
      return { blockId: c.blockId, strength: c.strength, type: c.type, rung, multiplier: f };
    });
    return { multiplier: m, applied };
  };

  let best = ladder(counters);
  for (const c of [...counters].sort(byReach)) {
    if (c.strength !== "strong") continue;
    // A government-dependent strong link takes the strong rung only in the
    // share a national-security partnership puts in force; at none it is just
    // a partial (the ladder assignment, above, already counts it in full).
    const f = 1 - (1 - strongMultiplier) * reach(c) * (c.strongShare ?? 1);
    const rest = ladder(counters.filter((x) => x !== c));
    const m = f * rest.multiplier;
    if (m < best.multiplier - 1e-15) {
      best = {
        multiplier: m,
        applied: [{ blockId: c.blockId, strength: c.strength, type: c.type, rung: strongMultiplier, multiplier: f }, ...rest.applied],
      };
    }
  }
  return best;
}

// --------------------------------------------------------------------------
// Vector probabilities
// --------------------------------------------------------------------------

function lerpTable(values: number[], tier: number): number {
  const t = Math.min(5, Math.max(1, tier));
  const lo = Math.floor(t);
  const hi = Math.ceil(t);
  const a = values[lo - 1];
  const b = values[hi - 1];
  return a + (b - a) * (t - lo);
}

const OC_KEYS = ["oc1", "oc2", "oc3", "oc4", "oc5"] as const;
const AC_KEYS = ["ac1", "ac2", "ac3", "ac4", "ac5"] as const;

/** Feasibility of a vector at a (fractional) tier, before counters. RAND and
 * authored scores map through `scoreToP` and interpolate linearly in
 * probability between whole tiers; the top tier is a cap. */
export function baseFeasibility(
  vector: AttackVector,
  tier: number,
  scoreToP: Readonly<Record<number, number>> = SCORE_TO_P
): number {
  if (vector.source === "structural") {
    const sp = vector.structural_p as OcTable;
    return lerpTable(OC_KEYS.map((k) => sp[k]), tier);
  }
  const table =
    vector.source === "authored"
      ? AC_KEYS.map((k) => (vector.ai_feasibility as AcTable)[k])
      : OC_KEYS.map((k) => (vector.rand_feasibility as OcTable)[k]);
  return lerpTable(table.map((s) => scoreToP[s]), tier);
}

/** The tier a vector is scored at. Human-attacker vectors: OC + ai_shift ×
 * aiCap, capped at 5 — AI lifts the attacker, once, here. The lab's own model
 * is scored on its AC band directly. */
export function effectiveTier(vector: AttackVector, tier: number, aiCap: number): number {
  if (vector.source === "authored") return Math.min(5, Math.max(1, tier));
  return Math.min(5, Math.max(1, tier + (vector.ai_shift ?? 0) * aiCap));
}

/** The tier a vector's COUNTERS are eroded at: the feasibility tier
 * (`effectiveTier`), plus `aboveTopShare` of whatever AI lift lands above the
 * top of RAND's scale (`ABOVE_TOP_SPEED_SHARE`). The excess is speed, not
 * capability: it wears counters down, but never raises feasibility, which
 * stays capped at OC5. With share 0 this is `effectiveTier`. The lab's own
 * model is scored on its AC band, so it gets no excess. */
export function erosionInputTier(vector: AttackVector, tier: number, aiCap: number, aboveTopShare = ABOVE_TOP_SPEED_SHARE): number {
  const t = effectiveTier(vector, tier, aiCap);
  if (vector.source === "authored" || aboveTopShare <= 0) return t;
  const raw = Math.max(1, tier + (vector.ai_shift ?? 0) * aiCap);
  return t + aboveTopShare * Math.max(0, raw - 5);
}

export interface VectorEval {
  vectorId: string;
  /** Effective tier it was scored at. */
  tier: number;
  /** Feasibility before counters. */
  baseP: number;
  /** After counters and government relief. */
  p: number;
  multiplier: number;
  governmentRelief: number;
  applied: AppliedCounter[];
}

export interface EvalContext {
  model: ThreatModel;
  vectorsById: Map<string, AttackVector>;
  counters: CounterIndex;
  aiCap: number;
  sliders: Sliders;
  opts: ModelOptions;
  /** Vector evaluations kept across calls (`VectorMemo`). Omitted: none. */
  memo?: VectorMemo;
}

/**
 * Vector evaluations kept across scoring calls, for code that scores many
 * near-identical postures (the threat-first story order, `timelapse/plan.ts`,
 * scores hundreds of candidates a wave, each one programme away from the
 * last). It changes no number: an entry is reused only when everything
 * `evaluateVector` reads is the same — the vector object, the tier, the AI
 * capability, the government partnership, the options and the counters in
 * force on the vector, field for field — and is recomputed otherwise.
 * `tests/engine/posture.test.ts` checks a memoised run against fresh ones.
 */
export type VectorMemo = Map<number, Map<string, VectorMemoEntry[]>>;

/** Entries kept per vector and tier: the posture a batch of candidates
 * starts from, and the last few candidates'. */
const MEMO_ENTRIES = 4;

interface VectorMemoEntry {
  vector: AttackVector;
  aiCap: number;
  gov: number;
  opts: ModelOptions;
  counters: CounterInForce[] | undefined;
  e: VectorEval;
}

/** Every `ModelOptions` field, as a record so the compiler refuses a field
 * added to the options and missing here: the memo must compare them all. */
const MODEL_OPTION_FIELDS: Record<keyof ModelOptions, true> = {
  scoreToP: true,
  erosion: true,
  aiCapability: true,
  detection: true,
  designTierRelief: true,
  defenderAi: true,
  idealCounters: true,
  overrides: true,
};
const MODEL_OPTION_KEYS = Object.keys(MODEL_OPTION_FIELDS) as (keyof ModelOptions)[];

function sameOptions(a: ModelOptions, b: ModelOptions): boolean {
  return MODEL_OPTION_KEYS.every((k) => a[k] === b[k]);
}

function sameCounters(a: CounterInForce[] | undefined, b: CounterInForce[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.blockId !== y.blockId ||
      x.strength !== y.strength ||
      x.type !== y.type ||
      x.effectiveness !== y.effectiveness ||
      x.designTier !== y.designTier ||
      x.defenderAi !== y.defenderAi ||
      x.strongShare !== y.strongShare
    )
      return false;
  }
  return true;
}

/** The part of a vector's effective tier that AI added: for a human attacker
 * the lift above its OC (after the cap at 5, plus any speed share above it:
 * pass the erosion tier); for the lab's own model, whose capability is its AC
 * band, the band's AI share (AC − 1)/4 — at most one tier, as for a human
 * attacker. Defender AI offsets a share of this. */
export function aiUpliftOf(vector: AttackVector, tier: number, effective: number): number {
  if (vector.source === "authored") return Math.max(0, effective - 1) / 4;
  return Math.max(0, effective - Math.min(5, Math.max(1, tier)));
}

export function evaluateVector(ctx: EvalContext, vector: AttackVector, tier: number): VectorEval {
  const k = engineConstants(ctx.opts);
  const t = effectiveTier(vector, tier, ctx.aiCap);
  const baseP = baseFeasibility(vector, t, k.scoreToP);
  // Counters erode at the feasibility tier plus OC5's speed share above the
  // scale's top (`erosionInputTier`); below the top the two are the same.
  const te = erosionInputTier(vector, tier, ctx.aiCap, k.aboveTopShare);
  const { multiplier, applied } = stackCounters(
    ctx.counters.get(vector.id) ?? [],
    te,
    ctx.opts.erosion ?? true,
    aiUpliftOf(vector, tier, te),
    ctx.opts
  );
  const governmentRelief = vector.needs_government ? 1 - k.governmentRelief * ctx.sliders.gov_cooperation : 1;
  return {
    vectorId: vector.id,
    tier: t,
    baseP,
    p: baseP * multiplier * governmentRelief,
    multiplier,
    governmentRelief,
    applied,
  };
}

// --------------------------------------------------------------------------
// Paths and approaches
// --------------------------------------------------------------------------

export interface PathStep {
  stage: Stage;
  vectorId: string;
  p: number;
}

export interface ApproachEval {
  approachId: string;
  p: number;
  path: PathStep[];
}

/**
 * The attacker's easiest path within an approach: one vector per stage, the
 * product of their probabilities, skipping any stage a chosen vector makes
 * unnecessary (`stages_skipped`). Each stage otherwise takes its best vector.
 *
 * Residual vectors (`assumes_defense`) are always candidates. RAND scored them
 * as if the defense they defeat exists, so their score is a lower bound on the
 * stage when it doesn't, and the defenses they assume never counter them. (The
 * reference probe admitted them only once the assumed defense was deployed,
 * which let deploying it raise the stage — e.g. mantraps opening "evasion of
 * physical access control". Always-on is the monotone reading and agrees with
 * the probe whenever the assumed defense is in place.)
 *
 * An approach whose entries restrict their reach vectors (`reach_by_entry`) is
 * scored by `evaluatePairedApproach`, which enumerates every valid path; with
 * no pairing it gives the same result as the anchor loop here
 * (`tests/engine/review-mechanics.test.ts`).
 */
export function evaluateApproach(
  approach: Approach,
  evalVector: (vectorId: string) => VectorEval | undefined,
  vectorsById: Map<string, AttackVector>
): ApproachEval {
  if (approach.reach_by_entry && approach.stages.entry.length > 0) {
    return evaluatePairedApproach(approach, evalVector, vectorsById);
  }
  const stages = STAGES.filter((s) => approach.stages[s].length > 0);
  const best = new Map<Stage, { p: number; vectorId: string | null }>();
  for (const s of stages) {
    let top: { p: number; vectorId: string | null } = { p: 0, vectorId: null };
    for (const vid of approach.stages[s]) {
      const e = evalVector(vid);
      if (e && (top.vectorId === null || e.p > top.p)) top = { p: e.p, vectorId: vid };
    }
    best.set(s, top);
  }

  // `exits_by_entry`: an entry that lists exits pairs only with those. The
  // anchor loop below stays exact: an entry anchor restricts its exit; an exit
  // anchor takes the best entry that may use it; a reach anchor takes the best
  // compatible (entry, exit) pair.
  const pairs = approach.exits_by_entry;
  const mayExit = (entry: string | null, exit: string) => !entry || !pairs?.[entry] || pairs[entry].includes(exit);
  const bestOf = (stage: Stage, ok: (vid: string) => boolean) => {
    let top: { p: number; vectorId: string | null } = { p: 0, vectorId: null };
    for (const vid of approach.stages[stage]) {
      if (!ok(vid)) continue;
      const e = evalVector(vid);
      if (e && (top.vectorId === null || e.p > top.p)) top = { p: e.p, vectorId: vid };
    }
    return top;
  };
  /** Best (entry, exit) pair that respects `exits_by_entry`. */
  const bestPair = () => {
    let top: { p: number; entry: { p: number; vectorId: string | null }; exit: { p: number; vectorId: string | null } } | null = null;
    for (const eid of approach.stages.entry) {
      const e = evalVector(eid);
      if (!e) continue;
      const x = bestOf("exfil", (xid) => mayExit(eid, xid));
      if (x.vectorId === null) continue;
      const p = e.p * x.p;
      if (!top || p > top.p) top = { p, entry: { p: e.p, vectorId: eid }, exit: x };
    }
    return top;
  };

  let result: ApproachEval = { approachId: approach.id, p: 0, path: [] };
  let found = false;
  for (const s of stages) {
    for (const vid of approach.stages[s]) {
      const e = evalVector(vid);
      if (!e) continue;
      const skipped = vectorsById.get(vid)?.stages_skipped ?? [];
      // The other stages' picks, given this anchor.
      const picks = new Map<Stage, { p: number; vectorId: string | null }>();
      if (pairs && stages.includes("entry") && stages.includes("exfil")) {
        if (s === "entry") {
          if (!skipped.includes("exfil")) picks.set("exfil", bestOf("exfil", (xid) => mayExit(vid, xid)));
        } else if (s === "exfil") {
          if (!skipped.includes("entry")) picks.set("entry", bestOf("entry", (eid) => mayExit(eid, vid)));
        } else if (!skipped.includes("entry") && !skipped.includes("exfil")) {
          const bp = bestPair();
          if (bp) {
            picks.set("entry", bp.entry);
            picks.set("exfil", bp.exit);
          }
        }
      }
      let p = e.p;
      const path: PathStep[] = [];
      for (const t of stages) {
        if (t === s) {
          path.push({ stage: s, vectorId: vid, p: e.p });
          continue;
        }
        if (skipped.includes(t)) continue;
        const b = picks.get(t) ?? best.get(t)!;
        p *= b.p;
        if (b.vectorId) path.push({ stage: t, vectorId: b.vectorId, p: b.p });
      }
      if (!found || p > result.p) {
        result = { approachId: approach.id, p, path };
        found = true;
      }
    }
  }
  return result;
}

/**
 * An approach whose entries restrict their reach vectors (`reach_by_entry`),
 * and possibly their exits (`exits_by_entry`): every valid (entry, reach,
 * exit) combination is enumerated, and the easiest one is the path. A stage is
 * skipped if the entry or the chosen reach vector skips it; an entry that
 * skips reach may still take a reach step. Exact by construction; the lists
 * are short (a few entries × a few reach vectors × two or three exits). A
 * pairing only removes combinations, so it can never make an approach easier
 * than the same approach unpaired, and with nothing restricted it equals the
 * anchor loop (`tests/engine/review-mechanics.test.ts`).
 *
 * The physical approach is the one that uses it (Nov 2026 physical review): an
 * armed break-in grabs hardware and reads it later off site, so it pairs with
 * reading hardware in hand (V-X-2) or breaking it after the alarm
 * (V-PHYS-5S), never with working on a live device in place or planting a
 * tap.
 */
function evaluatePairedApproach(
  approach: Approach,
  evalVector: (vectorId: string) => VectorEval | undefined,
  vectorsById: Map<string, AttackVector>
): ApproachEval {
  const has = (s: Stage) => approach.stages[s].length > 0;
  const skipsOf = (vid: string) => vectorsById.get(vid)?.stages_skipped ?? [];
  const reachFor = (eid: string) => approach.reach_by_entry?.[eid] ?? approach.stages.reach;
  const exitsFor = (eid: string) => approach.exits_by_entry?.[eid] ?? approach.stages.exfil;
  let result: ApproachEval = { approachId: approach.id, p: 0, path: [] };
  let found = false;
  for (const eid of approach.stages.entry) {
    const e = evalVector(eid);
    if (!e) continue;
    const skipE = skipsOf(eid);
    // An entry that skips reach needs no reach step, but may still take one
    // (one that skips the exit, say), as the anchor loop above allows.
    const reachOptional = !has("reach") || skipE.includes("reach");
    const reachOptions: Array<{ vid: string; p: number } | null> = reachOptional ? [null] : [];
    if (has("reach")) {
      for (const rid of reachFor(eid)) {
        const r = evalVector(rid);
        if (r) reachOptions.push({ vid: rid, p: r.p });
      }
    }
    if (reachOptions.length === 0) continue;
    for (const r of reachOptions) {
      const skip = new Set([...skipE, ...(r ? skipsOf(r.vid) : [])]);
      let x: { vid: string; p: number } | null = null;
      if (has("exfil") && !skip.has("exfil")) {
        for (const xid of exitsFor(eid)) {
          const ev = evalVector(xid);
          if (ev && (x === null || ev.p > x.p)) x = { vid: xid, p: ev.p };
        }
        if (x === null) continue;
      }
      const p = e.p * (r ? r.p : 1) * (x ? x.p : 1);
      if (!found || p > result.p) {
        const path: PathStep[] = [{ stage: "entry", vectorId: eid, p: e.p }];
        if (r) path.push({ stage: "reach", vectorId: r.vid, p: r.p });
        if (x) path.push({ stage: "exfil", vectorId: x.vid, p: x.p });
        result = { approachId: approach.id, p, path };
        found = true;
      }
    }
  }
  return result;
}

// --------------------------------------------------------------------------
// Campaign
// --------------------------------------------------------------------------

/**
 * Campaign success across approaches, tried in descending p (the attacker's
 * best order), where each failed attempt is caught — and the campaign stopped —
 * with probability q:
 *
 *   campaign = Σ_k p_k · Π_{j<k} (1 − p_j)(1 − q)
 *
 * q = 0 is the plain union 1 − Π(1 − p). Non-decreasing in every p (for any
 * fixed order, and descending order is the maximum over orders), and
 * non-increasing in q.
 */
export function campaignSuccess(ps: number[], q = 0): number {
  const sorted = [...ps].sort((a, b) => b - a);
  let reach = 1;
  let total = 0;
  for (const p of sorted) {
    total += reach * p;
    reach *= (1 - p) * (1 - q);
  }
  return Math.min(1, Math.max(0, total));
}

/** q from the detection blocks' effectiveness, eroded by AI-assisted evasion;
 * an AI-augmented detection block (`defender_ai`) wins back
 * `DEFENDER_AI_SHARE` of that erosion. */
export function detectionQ(
  blocks: Block[],
  states: Record<string, BlockState | string>,
  year: number,
  sliders: Sliders,
  aiCap: number,
  opts: ModelOptions = {}
): number {
  if (opts.detection === false) return 0;
  const k = engineConstants(opts);
  let q = 0;
  for (const block of blocks) {
    const weight = k.detectionBlocks[block.id];
    if (!weight) continue;
    const state = states[block.id] ?? "not_started";
    const e = opts.idealCounters
      ? state === "deployed" || state === "mature"
        ? 1
        : 0
      : blockEffectiveness(block, state, year, sliders, { aiErosion: false, blockStates: states });
    const won = opts.defenderAi !== false && block.defender_ai ? k.defenderAiShare : 0;
    // Clamped: with AI capability past 1 (`ai_after_2030` rising) the erosion
    // factor must not go negative.
    q += weight * e * Math.max(0, 1 - k.detectionAiErosion * (1 - won) * aiCap);
  }
  return q;
}

// --------------------------------------------------------------------------
// The whole model at one tier
// --------------------------------------------------------------------------

export interface TierEval {
  tier: number;
  approaches: Array<ApproachEval & { active: boolean }>;
  /** Campaign success: at least one active approach works. */
  p: number;
  q: number;
}

/** The AI rise per year after the curve's top this call uses: the override,
 * else the world's `ai_after_2030` option. */
export function aiAfterTopRateFor(sliders: Sliders, opts: Pick<ModelOptions, "overrides"> = {}): number {
  return opts.overrides?.aiAfterTopRate ?? aiAfterTopRateOf(sliders);
}

/** The year's AI capability: 0–1 to the curve's top, and past 1 after it when
 * the world's AI keeps rising (`ai_after_2030`). */
export function aiCapabilityFor(year: number, sliders: Sliders, opts: ModelOptions = {}): number {
  return opts.aiCapability ?? getAiCapability(year, sliders.ai_timeline, undefined, aiAfterTopRateFor(sliders, opts));
}

/** A memoising vector evaluator at one tier (and through `ctx.memo`, across
 * calls). */
export function vectorEvaluator(ctx: EvalContext, tier: number) {
  const cache = new Map<string, VectorEval>();
  const memo = ctx.memo;
  return (vectorId: string): VectorEval | undefined => {
    let e = cache.get(vectorId);
    if (!e) {
      const v = ctx.vectorsById.get(vectorId);
      if (!v) return undefined;
      if (memo) {
        let atTier = memo.get(tier);
        if (!atTier) memo.set(tier, (atTier = new Map()));
        let entries = atTier.get(vectorId);
        if (!entries) atTier.set(vectorId, (entries = []));
        const counters = ctx.counters.get(vectorId);
        const gov = ctx.sliders.gov_cooperation;
        const i = entries.findIndex(
          (h) => h.vector === v && h.aiCap === ctx.aiCap && h.gov === gov && sameOptions(h.opts, ctx.opts) && sameCounters(h.counters, counters)
        );
        if (i >= 0) {
          e = entries[i].e;
          if (i > 0) entries.unshift(entries.splice(i, 1)[0]);
        } else {
          e = evaluateVector(ctx, v, tier);
          entries.unshift({ vector: v, aiCap: ctx.aiCap, gov, opts: ctx.opts, counters, e });
          if (entries.length > MEMO_ENTRIES) entries.pop();
        }
      } else {
        e = evaluateVector(ctx, v, tier);
      }
      cache.set(vectorId, e);
    }
    return e;
  };
}

export function humanCampaignApproaches(model: ThreatModel): Approach[] {
  return model.approaches.filter((a) => a.adversary === "human" && a.headline);
}

export function evaluateTier(ctx: EvalContext, tier: number, served: boolean, q: number): TierEval {
  const evalV = vectorEvaluator(ctx, tier);
  const approaches = humanCampaignApproaches(ctx.model).map((a) => {
    const active = !a.requires_external_serving || served;
    const r = evaluateApproach(a, evalV, ctx.vectorsById);
    return { ...r, p: active ? r.p : 0, active };
  });
  const p = campaignSuccess(
    approaches.filter((a) => a.active).map((a) => a.p),
    q
  );
  return { tier, approaches, p, q };
}

/** The lab's own model's AI-capability band this year: AC = 1 + 4·aiCap. */
export function acBand(aiCap: number): number {
  return 1 + 4 * Math.min(1, Math.max(0, aiCap));
}
