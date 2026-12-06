import { blockCostBasis } from "../engine/budget";
import { baselineStates } from "../engine/baseline";
import { DEFAULT_SLIDERS } from "../engine/defaults";
import { blockStateAtYear } from "../engine/maturation";
import { scoreTiers, type TiersScore } from "../engine/posture";
import { SERVING_NEVER, servedInYear, type ServingTrigger } from "../engine/serving";
import { DEFAULT_SL_BAR } from "../engine/threat-sl";
import type { Block, BlockState, Sliders, ThreatModel } from "../engine/types";
import { engineConstants, type VectorMemo } from "../engine/vector-model";
import type { EngineOverrides } from "../engine/overrides";
import { buildPaceOf, DEFAULT_BUILD_PACE, schedulableDeployMonths, type LeadTimeMonths } from "../utils/decision-windows";
import { TIMELINE_START } from "../utils/timeline";
import type { StoryPlan, TimeLapseDeployment, TimeLapseScript } from "./types";

/**
 * Turning a story's plan (`StoryPlan`, the ordering rule) into start years.
 *
 * The rule (the user, 29 Nov 2026, Notion rows 14 and 17; brief A4):
 *
 * 1. RESEARCH TRACK. Every `research_required` control in the plan starts its
 *    research on the plan's first day. Research is run by researchers and
 *    vendors, not by the security organisation's programme managers, so it
 *    takes no place in the management capacity.
 * 2. DEPLOYMENT TRACK. Everything else waits in one queue and starts in
 *    half-year waves: each wave starts as many programmes as there are places
 *    free, a place being one programme in build (started, not yet deployed),
 *    `waveCapacity` places in all. That is management capacity as the user
 *    put it ("how many programmes run at once"), and the SL5Con question "How
 *    many major security programmes can a lab run at once?" plugs straight in.
 * 3. ORDER (`order: "tier"`, "today's order"). By the SL tier that first
 *    requires the control
 *    (`sl_requirement.first_required`, lower first); then quick wins first
 *    (months to deployed at the world's build pace and government partnership,
 *    `scheduleMonths`); then cheaper first; then
 *    id, so the order is total. A prerequisite takes the tier of the earliest
 *    control that requires it, and is queued just before it: a control can't
 *    work until what it requires is in, so a plan that wants it wants that too.
 *    (`order: "listed"` keeps the plan's own order, prerequisites still first.)
 * 4. BUDGET. Funded in that order, research first, each programme right
 *    after its in-plan prerequisites (so a research control's prerequisites
 *    are funded at research priority). A programme the rest of the budget
 *    can't pay for is left out, and so is anything that requires it; cheaper
 *    programmes after it can still be bought. Nothing a planned story starts
 *    is ever past its budget line (`scripts.test.ts`).
 * 5. THREAT-FIRST START ORDER (`order: "threat"`; D34, Dec 2026). The budget
 *    buys exactly what `order: "tier"` buys (same funding pass, same left-out
 *    list), and research still starts on day one. Only WHEN each bought
 *    programme on the deployment track starts changes: see `threatOrder`
 *    below. Proactive and the Crash Program use it; Budget-Constrained keeps
 *    its own engine-ranked list (`order: "listed"`).
 *
 * Every input is authored (plan membership, capacity, budget) or data (tiers,
 * lead times, costs, prerequisites); nothing is chosen for the dates or levels
 * it produces (D28/D29).
 */

/** Waves start every half-year. */
export const WAVE_YEARS = 0.5;

/** What shapes a schedule: the world's lead times and build pace, the
 * management capacity, and the budget that caps the plan. */
export interface ScheduleOptions {
  /** Per-block months to deployed, over the build pace
   * (`EngineOverrides.leadTimeMonths`). */
  leadTimeMonths?: LeadTimeMonths;
  /** 0 (fast end) to 1 (slow end). Default `DEFAULT_BUILD_PACE`. */
  buildPace?: number;
  /** Over the plan's own `waveCapacity` (`EngineOverrides.waveCapacity`).
   * Wins over `waveCapacityScale`. */
  waveCapacity?: number;
  /** The plan's own `waveCapacity` times this, rounded, at least 1
   * (`EngineOverrides.waveCapacityScale`). Ignored when `waveCapacity` is set. */
  waveCapacityScale?: number;
  /** The budget and cost basis the plan is capped by. Default: the story's own
   * `sliderOverrides`. */
  budgetMillions?: number;
  riskTolerance?: number;
  /** The world's government partnership (`Sliders.gov_cooperation`), which
   * shortens construction-type builds (B2; `schedulableDeployMonths`).
   * Default 0: no shortening. */
  govCooperation?: number;
  /** The world the story is scored in. A plan ordered by the threat
   * (`order: "threat"`) runs the engine in it to choose its start order, so
   * it needs one; the other orders ignore it. */
  world?: PlanWorld;
}

/** The world a story is scored in, as the threat-first order reads it: the
 * same engine, sliders, serving and what-ifs the story's levels are scored
 * with (`storySlSeries`, playback), so a what-if re-plans the story. */
export interface PlanWorld {
  model: ThreatModel;
  /** The sliders the story is scored with, its own overrides included.
   * Missing fields take `DEFAULT_SLIDERS`. */
  sliders: Partial<Sliders>;
  /** Whether the lab serves its model at all. Default: the story's own
   * `modelServedExternally`, else served. */
  modelServedExternally?: boolean;
  /** When the top model leaves the public API. `overrides.servingTrigger`
   * wins, as in `scorePosture`. Default: never. */
  servingTrigger?: ServingTrigger;
  /** The engine what-ifs the story is scored with (`EngineOverrides`). */
  overrides?: EngineOverrides;
}

/** The schedule options for a world (its sliders, after the story's own
 * overrides) and any engine overrides, which win: `leadTimeMonths` over
 * `buildPace` over `sliders.build_pace`. With `scoring` (the threat model and
 * the serving), the options carry the whole scoring world (`world`), which a
 * threat-ordered plan needs. */
export function scheduleOptionsFor(
  sliders: Partial<Sliders> | undefined,
  overrides?: EngineOverrides,
  scoring?: { model: ThreatModel; modelServedExternally?: boolean; servingTrigger?: ServingTrigger }
): ScheduleOptions {
  return {
    leadTimeMonths: overrides?.leadTimeMonths,
    buildPace: overrides?.buildPace ?? buildPaceOf(sliders),
    waveCapacity: overrides?.waveCapacity,
    waveCapacityScale: overrides?.waveCapacityScale,
    budgetMillions: sliders?.budget_millions,
    riskTolerance: sliders?.risk_tolerance,
    govCooperation: sliders?.gov_cooperation,
    ...(scoring
      ? {
          world: {
            model: scoring.model,
            sliders: sliders ?? {},
            modelServedExternally: scoring.modelServedExternally,
            servingTrigger: scoring.servingTrigger,
            overrides,
          },
        }
      : {}),
  };
}

/** A block's months to deployed in a schedule with these options: the one
 * months function (`schedulableDeployMonths`) at their lead times, build pace
 * and government partnership. The planner, playback, the race's story lines
 * and the tests all go through this, so none of them can leave the
 * government's shortening out. */
export function scheduleMonths(block: Block, opts: ScheduleOptions = {}): number {
  return schedulableDeployMonths(block, opts.leadTimeMonths, opts.buildPace ?? DEFAULT_BUILD_PACE, opts.govCooperation ?? 0);
}

export type LeftOutReason = "plan" | "budget" | "prerequisite";

export interface PlannedSchedule {
  deployments: TimeLapseDeployment[];
  /** Ids on the research track (they start on day one). */
  research: string[];
  /** Blocks the plan would have bought but doesn't, and why: left out of the
   * plan by its author, past what the budget can pay, or requiring one of
   * those. */
  leftOut: { blockId: string; reason: LeftOutReason; note?: string }[];
  /** Upfront $M the plan commits, at its cost basis. */
  costMillions: number;
  /** The deployment track's funded programmes in the plan's own order
   * (`order: "tier"` or `"listed"`), prerequisites first. A threat-ordered
   * plan funds in this order and falls back to it (`threatOrder`). */
  queue: string[];
  /** Why each started programme starts when it does: on day one with the
   * research ("research"), chosen against the threat ("threat"), or in the
   * plan's own order ("order"). */
  track: Record<string, StartTrack>;
  /** A threat-ordered plan's waves: what it worked on at each half-year it
   * had places free. Empty for the other orders. */
  waves: ThreatWave[];
  /** Each member's ordering tier: the SL tier that first requires it, or an
   * earlier one it takes from a control that requires it. */
  tier: Record<string, number>;
  /** Programmes in build at once on the deployment track. */
  capacity: number;
}

export type StartTrack = "research" | "threat" | "order";

/** One half-year of a threat-ordered plan. */
export interface ThreatWave {
  year: number;
  /** The lowest human tier still getting through at the wave's start, and
   * its easiest way in; null when every tier is held. */
  target: number | null;
  approach: string | null;
  /** The rogue-AI meter's overall reading at the wave's start. */
  rogueAi: number;
  /** What it started, in order: each move (a programme with the bought
   * prerequisites it still needs), the tier it was chosen against (null: for
   * the own model alone, or in the plan's order), and the cuts it made. */
  picks: { ids: string[]; track: "threat" | "order"; tier: number | null; tierCut: number; rogueCut: number }[];
}

const tierOf = (b: Block) => b.sl_requirement?.first_required ?? 5;

/** Programmes in build at once on a plan's deployment track in a schedule with
 * these options: an absolute `waveCapacity` if one is given (floored), else
 * the plan's own times `waveCapacityScale` (rounded); at least 1 either way.
 * With neither it is the plan's own. */
export function planCapacity(plan: Pick<StoryPlan, "waveCapacity">, opts: Pick<ScheduleOptions, "waveCapacity" | "waveCapacityScale"> = {}): number {
  if (opts.waveCapacity !== undefined) return Math.max(1, Math.floor(opts.waveCapacity));
  const scale = opts.waveCapacityScale;
  if (scale === undefined) return Math.max(1, Math.floor(plan.waveCapacity));
  if (!(scale >= 0) || !Number.isFinite(scale)) throw new Error(`waveCapacityScale: ${scale} is not a non-negative number`);
  return Math.max(1, Math.round(plan.waveCapacity * scale));
}

/** The blocks a plan buys from this catalogue. */
export function planMembers(plan: StoryPlan, blocks: Block[]): Block[] {
  if (plan.buys === "catalogue") return blocks.filter((b) => plan.leaveOut?.[b.id] === undefined);
  const byId = new Map(blocks.map((b) => [b.id, b]));
  return plan.buys.map((id) => {
    const b = byId.get(id);
    if (!b) throw new Error(`story plan: unknown block ${id}`);
    return b;
  });
}

/** What a plan costs in all, upfront, at a cost basis: the budget that leaves
 * nothing of it out (the same sum `planSchedule` spends). */
export function planCostMillions(plan: StoryPlan, blocks: Block[], riskTolerance: number): number {
  return planMembers(plan, blocks).reduce((s, b) => s + blockCostBasis(b, riskTolerance), 0);
}

/**
 * A story's own slider overrides in this catalogue. A plan with
 * `budget: "everything"` (the Crash Program, "the money for all of it") gets
 * the budget its whole plan costs at its cost basis, computed here so it stays
 * "everything" as the catalogue grows (the user, Nov 2026, Q5). Everything
 * that builds a story's world goes through this: playback (`storyWorld`), the
 * race's story lines and `storySlOutcome`, the schedule.
 */
export function storySliderOverrides(
  script: Pick<TimeLapseScript, "id" | "sliderOverrides" | "plan">,
  blocks?: Block[]
): Partial<Sliders> {
  const own = script.sliderOverrides ?? {};
  if (script.plan?.budget !== "everything") return own;
  if (!blocks) throw new Error(`story "${script.id}" is budgeted at its plan's cost: its sliders need the catalogue`);
  return { ...own, budget_millions: planCostMillions(script.plan, blocks, own.risk_tolerance ?? 0.5) };
}

/** The plan as start years, in this world. Deterministic. `check.exhaustive`
 * (tests only) makes the threat-first order try every candidate instead of
 * only those that touch the threat's paths. */
export function planSchedule(
  plan: StoryPlan,
  startYear: number,
  blocks: Block[],
  opts: ScheduleOptions & { budgetMillions: number; riskTolerance: number },
  check: { exhaustive?: boolean } = {}
): PlannedSchedule {
  if (plan.order === "threat" && !opts.world) throw new Error("a plan ordered by the threat needs the world it is scored in (ScheduleOptions.world)");
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const months = (b: Block) => scheduleMonths(b, opts);
  const cost = (b: Block) => blockCostBasis(b, opts.riskTolerance);
  const leftOut: PlannedSchedule["leftOut"] = [];

  // Membership.
  const members = planMembers(plan, blocks);
  if (plan.buys === "catalogue") {
    for (const b of blocks) {
      const note = plan.leaveOut?.[b.id];
      if (note !== undefined) leftOut.push({ blockId: b.id, reason: "plan", note });
    }
  }
  const inPlan = new Set(members.map((b) => b.id));
  const requires = (b: Block) => (b.dependencies?.requires ?? []).filter((id) => inPlan.has(id));

  // A prerequisite takes the tier of the earliest control that needs it.
  const tier = new Map(members.map((b) => [b.id, tierOf(b)]));
  for (let changed = true, guard = members.length + 1; changed && guard-- > 0; ) {
    changed = false;
    for (const d of members) {
      for (const id of requires(d)) {
        if (tier.get(d.id)! < tier.get(id)!) {
          tier.set(id, tier.get(d.id)!);
          changed = true;
        }
      }
    }
  }
  const listed = new Map(members.map((b, i) => [b.id, i]));
  const key = (a: Block, b: Block) =>
    plan.order === "listed"
      ? listed.get(a.id)! - listed.get(b.id)!
      : tier.get(a.id)! - tier.get(b.id)! || months(a) - months(b) || cost(a) - cost(b) || a.id.localeCompare(b.id);

  const research = members.filter((b) => b.research_required).sort(key);
  const deployment = members.filter((b) => !b.research_required).sort(key);

  // Prerequisites first, each in the plan's order.
  const queue: Block[] = [];
  const placed = new Set<string>();
  const onTrack = new Set(deployment.map((b) => b.id));
  const place = (b: Block) => {
    if (placed.has(b.id)) return;
    placed.add(b.id);
    const prereqs = requires(b)
      .filter((id) => onTrack.has(id))
      .map((id) => byId.get(id)!)
      .sort(key);
    for (const p of prereqs) place(p);
    queue.push(b);
  };
  for (const b of deployment) place(b);

  // The budget, in funding order: research first, and every programme right
  // after its in-plan prerequisites (recursively, as `place` queues them), so a
  // research control's prerequisite is funded at research priority. A
  // programme whose prerequisite the budget left out is left out too
  // ("prerequisite"); with prerequisites always funded first, nothing is ever
  // dropped for a prerequisite that is then funded. (Until Dec 2026 a rerun
  // loop kept such drops for good: the independent review of SRV-03 found it
  // leaving research out as "prerequisite" while its prerequisite was bought.)
  const fundingOrder: Block[] = [];
  const inFunding = new Set<string>();
  const addFunding = (b: Block) => {
    if (inFunding.has(b.id)) return;
    inFunding.add(b.id);
    for (const id of requires(b)) addFunding(byId.get(id)!);
    fundingOrder.push(b);
  };
  for (const b of [...research, ...queue]) addFunding(b);
  const funded: Block[] = [];
  const reasons = new Map<string, LeftOutReason>();
  const skipped = new Set<string>();
  let spent = 0;
  for (const b of fundingOrder) {
    if (requires(b).some((id) => skipped.has(id))) {
      skipped.add(b.id);
      reasons.set(b.id, "prerequisite");
      continue;
    }
    const c = cost(b);
    if (spent + c - opts.budgetMillions > 1e-9) {
      skipped.add(b.id);
      reasons.set(b.id, "budget");
      continue;
    }
    spent += c;
    funded.push(b);
  }
  for (const b of members) {
    const reason = reasons.get(b.id);
    if (reason) leftOut.push({ blockId: b.id, reason });
  }

  // Research on day one; the deployment track in waves.
  const fundedIds = new Set(funded.map((b) => b.id));
  const onDayOne = research.filter((b) => fundedIds.has(b.id));
  const capacity = planCapacity(plan, opts);
  const waiting = queue.filter((b) => fundedIds.has(b.id));
  const track: Record<string, StartTrack> = Object.fromEntries(onDayOne.map((b) => [b.id, "research"]));
  let deployments: TimeLapseDeployment[] = onDayOne.map((b) => ({ blockId: b.id, startYear }));
  let waves: ThreatWave[] = [];
  if (plan.order === "threat") {
    const threat = threatOrder({ startYear, blocks, research: onDayOne, waiting, requires, months, capacity, world: opts.world!, exhaustive: !!check.exhaustive });
    deployments = [...deployments, ...threat.deployments];
    Object.assign(track, threat.track);
    waves = threat.waves;
  } else {
    let inBuild: number[] = [];
    for (let wave = 0, i = 0; i < waiting.length && wave < 400; wave++) {
      const t = startYear + wave * WAVE_YEARS;
      inBuild = inBuild.filter((deployedAt) => deployedAt > t + 1e-9);
      for (let free = capacity - inBuild.length; free > 0 && i < waiting.length; free--, i++) {
        deployments.push({ blockId: waiting[i].id, startYear: t });
        track[waiting[i].id] = "order";
        inBuild.push(t + months(waiting[i]) / 12);
      }
    }
  }

  return {
    deployments,
    research: onDayOne.map((b) => b.id),
    leftOut,
    costMillions: spent,
    queue: waiting.map((b) => b.id),
    track,
    waves,
    tier: Object.fromEntries(tier),
    capacity,
  };
}

/** A cut smaller than this (a hundredth of a point of campaign success)
 * counts as no cut. Fixed with the rule, before measuring (the study's). */
const CUT_EPSILON = 1e-4;

const STATE_RANK: Record<BlockState, number> = { not_started: 0, investing: 1, implementing: 2, deployed: 3, mature: 4 };
const atLeast = (a: BlockState, b: BlockState | undefined): BlockState => (!b || STATE_RANK[a] >= STATE_RANK[b] ? a : b);

/**
 * The threat-first start order (`order: "threat"`; D34, Dec 2026). The
 * budget has already decided WHAT is bought (`waiting`, in today's order,
 * prerequisites first); this decides WHEN each of those starts.
 *
 * - Research starts on day one (the caller has already started it).
 * - Every half-year wave, the places free in the management capacity go,
 *   one move at a time, to the bought programme that most cuts the threat
 *   now, per place it takes (a move is the programme plus the bought
 *   prerequisites it still needs; each takes a place). Per place, not per
 *   dollar: the money is already committed, and what is scarce for WHEN is
 *   places (the study's "R3 per $" variant only postponed the expensive
 *   necessary builds).
 * - The threat is judged at the wave's date, in the world the story is
 *   scored in (`world`: its sliders, serving and what-ifs; a plan does not
 *   see the serving trigger coming), with every programme already started on
 *   the deployment track, and the candidate, counted as done: at the state
 *   it builds to, mature, as playback takes it (the projection already looks
 *   past lead times). Research counts as scheduled (D32: research counts
 *   once deployed). Until the independent review (Dec 2026) "done" was
 *   "deployed", which gave a programme on a control labs already run at
 *   baseline (IAM-01, END-01, CFG-01, SW-01, AI-08, all deployed in 2026)
 *   a value of exactly zero, so only the fallback ever started it.
 * - THE RULE, fixed before measuring:
 *     value(move) = [cut in p_n + cut in r] / places
 *   where p_n is the campaign success of the lowest human tier still getting
 *   through (the first OC tier at or above the bar: the SL's next step), and
 *   r is the rogue-AI meter's overall reading (`rogueAi.overall`:
 *   misalignment × the own model's success if it tries).
 *   What that weighs, plainly: p_n assumes the OC-n campaign happens (the
 *   SL's "if they try"), while r is the own model's success weighted by the
 *   misalignment setting (`ai_propensity`, half by default). So the own
 *   model counts at the misalignment setting's weight against the human
 *   tier at the bar, half by default; on the SL's own "if it tries" footing
 *   the comparable number would be `rogueAi.p`. That is deliberate:
 *   misalignment is the owner's uncertain input (A1), and the reader can
 *   change it, so a world that thinks a rogue model more likely gives its
 *   controls more weight. At misalignment 0 the rule is the study's R3
 *   exactly. No gate: comparing the two first and letting the own model in
 *   only when it is worse would switch its weight between 0 and 1 on two
 *   numbers that both move every wave, a knife edge with no reason behind
 *   it. (The orchestrating session's addition to the study's R3, Dec 2026:
 *   the lab's own model going rogue counts as a threat too, so the controls
 *   the rogue-AI meter depends on do not slip behind.)
 * - The target tier is chosen by the human tiers alone. A tier no waiting
 *   programme can cut is passed over for the rest of the wave and the next
 *   one up is targeted; with no human tier left to cut (all held, or none
 *   cuttable), the cut in r alone ranks.
 * - Ties: the larger total cut, then today's order.
 * - When nothing waiting cuts anything, the wave's remaining places go to the
 *   bought programmes in today's order, so no place idles and everything
 *   bought starts.
 *
 * The candidates are only the programmes that can change a number: those
 * countering a vector on an active approach's easiest path at the target
 * tier or on the own model's easiest path, the detection blocks, the
 * companions (`completed_by`) of those, and their prerequisites. Counters
 * only ever lower a vector, so nothing else can lower an easiest path. The
 * prefilter is exact (`scripts.test.ts` compares it with trying everything).
 * Deterministic.
 */
function threatOrder(input: {
  startYear: number;
  blocks: Block[];
  research: Block[];
  waiting: Block[];
  requires: (b: Block) => string[];
  months: (b: Block) => number;
  capacity: number;
  world: PlanWorld;
  exhaustive: boolean;
}): { deployments: TimeLapseDeployment[]; track: Record<string, StartTrack>; waves: ThreatWave[] } {
  const { startYear, blocks, waiting, requires, months, capacity, world } = input;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const sliders = { ...DEFAULT_SLIDERS, ...world.sliders } as Sliders;
  const bar = sliders.sl_bar ?? DEFAULT_SL_BAR;
  const servingTrigger = world.overrides?.servingTrigger ?? world.servingTrigger;
  const servedAt = (year: number) =>
    servedInYear(year, { modelServedExternally: world.modelServedExternally ?? true, servingTrigger, aiTimeline: sliders.ai_timeline });
  const detection = Object.entries(engineConstants({ overrides: world.overrides }).detectionBlocks)
    .filter(([, w]) => w > 0)
    .map(([id]) => id);

  const started = new Map<string, number>(input.research.map((b) => [b.id, startYear]));
  const order: string[] = input.research.map((b) => b.id);
  const deployments: TimeLapseDeployment[] = [];
  const track: Record<string, StartTrack> = {};
  const waves: ThreatWave[] = [];

  const baselines = new Map<number, Record<string, BlockState>>();
  const statesAt = (year: number, extra: readonly string[]): Record<string, BlockState> => {
    let base = baselines.get(year);
    if (!base) baselines.set(year, (base = baselineStates(blocks, year)));
    const states = { ...base };
    for (const [id, from] of started) {
      const b = byId.get(id)!;
      states[id] = atLeast(b.research_required ? blockStateAtYear(from, year, months(b)) : "mature", states[id]);
    }
    for (const id of extra) states[id] = atLeast("mature", states[id]);
    return states;
  };
  // Candidates a wave apart differ in a programme or two: most vectors'
  // evaluations carry over (`VectorMemo`, exact).
  const memo: VectorMemo = new Map();
  const score = (year: number, extra: readonly string[], tiers: readonly number[]): TiersScore =>
    scoreTiers(
      {
        blocks,
        model: world.model,
        blockStates: statesAt(year, extra),
        advanceOrder: [...order, ...extra],
        year,
        sliders,
        modelServedExternally: servedAt(year),
        overrides: world.overrides,
      },
      tiers,
      memo
    );

  /** The blocks that can change a number on these vectors' paths. */
  const relevantTo = (vectors: Set<string>, catalogue: Block[]): Set<string> => {
    const rel = new Set<string>(detection);
    for (const b of catalogue) if ((b.counters ?? []).some((c) => vectors.has(c.vector_id))) rel.add(b.id);
    for (const b of catalogue) if (rel.has(b.id)) for (const id of b.dependencies?.completed_by?.blocks ?? []) rel.add(id);
    const stack = [...rel];
    while (stack.length) {
      for (const id of byId.get(stack.pop()!)?.dependencies?.requires ?? []) {
        if (rel.has(id)) continue;
        rel.add(id);
        stack.push(id);
      }
    }
    return rel;
  };

  /** A waiting programme with the bought prerequisites it still needs,
   * deepest first. */
  const moveOf = (b: Block): Block[] => {
    const out: Block[] = [];
    const seen = new Set<string>();
    const visit = (x: Block) => {
      for (const id of requires(x)) {
        if (seen.has(id) || started.has(id)) continue;
        seen.add(id);
        visit(byId.get(id)!);
        out.push(byId.get(id)!);
      }
    };
    visit(b);
    out.push(b);
    return out;
  };

  let inBuild: { id: string; until: number }[] = [];
  const begin = (move: Block[], t: number, why: "threat" | "order") => {
    for (const x of move) {
      started.set(x.id, t);
      order.push(x.id);
      deployments.push({ blockId: x.id, startYear: t });
      track[x.id] = why;
      inBuild.push({ id: x.id, until: t + months(x) / 12 });
    }
  };
  const left = () => waiting.some((b) => !started.has(b.id));

  for (let wave = 0; wave < 400 && left(); wave++) {
    const t = startYear + wave * WAVE_YEARS;
    inBuild = inBuild.filter((x) => x.until > t + 1e-9);
    let free = capacity - inBuild.length;
    if (free <= 0) continue;
    const log: ThreatWave = { year: t, target: null, approach: null, rogueAi: 0, picks: [] };
    waves.push(log);
    const passed = new Set<number>(); // tiers nothing waiting can cut, this wave

    while (free > 0 && left()) {
      const base = score(t, [], [1, 2, 3, 4, 5]);
      const open = (n: number) => !(base.tiers[n - 1].p < bar);
      if (log.picks.length === 0) {
        const first = [1, 2, 3, 4, 5].find(open) ?? null;
        log.target = first;
        log.rogueAi = base.rogueAi.overall;
        if (first !== null) {
          const active = base.tiers[first - 1].approaches.filter((a) => a.active);
          log.approach = active.reduce<(typeof active)[number] | null>((m, a) => (!m || a.p > m.p ? a : m), null)?.approachId ?? null;
        }
      }
      const rogueVectors = new Set(base.rogueAi.path.map((s) => s.vectorId));
      let pick: { move: Block[]; tier: number | null; tierCut: number; rogueCut: number } | null = null;
      for (;;) {
        const n = [1, 2, 3, 4, 5].find((k) => open(k) && !passed.has(k)) ?? null;
        const vectors = new Set(rogueVectors);
        if (n !== null) for (const a of base.tiers[n - 1].approaches) if (a.active) for (const s of a.path) vectors.add(s.vectorId);
        const relevant = relevantTo(vectors, base.catalogue);
        let best: { move: Block[]; value: number; total: number; tierCut: number; rogueCut: number } | null = null;
        let cutsTier = false;
        for (const b of waiting) {
          if (started.has(b.id)) continue;
          const move = moveOf(b);
          if (move.length > free) continue;
          if (!input.exhaustive && !move.some((x) => relevant.has(x.id))) continue;
          const sc = score(t, move.map((x) => x.id), n === null ? [] : [n]);
          const tierCut = n === null ? 0 : base.tiers[n - 1].p - sc.tiers[0].p;
          const rogueCut = base.rogueAi.overall - sc.rogueAi.overall;
          if (tierCut > CUT_EPSILON) cutsTier = true;
          const total = tierCut + rogueCut;
          if (!(total > CUT_EPSILON)) continue;
          const value = total / move.length;
          if (!best || value > best.value + 1e-12 || (Math.abs(value - best.value) <= 1e-12 && total > best.total + 1e-12)) {
            best = { move, value, total, tierCut, rogueCut };
          }
        }
        if (n !== null && !cutsTier) {
          passed.add(n);
          continue;
        }
        if (best) pick = { move: best.move, tier: n, tierCut: best.tierCut, rogueCut: best.rogueCut };
        break;
      }
      if (!pick) break;
      begin(pick.move, t, "threat");
      free -= pick.move.length;
      log.picks.push({ ids: pick.move.map((x) => x.id), track: "threat", tier: pick.tier, tierCut: pick.tierCut, rogueCut: pick.rogueCut });
    }

    // Nothing waiting cuts anything now: the rest of the wave in today's order.
    for (const b of waiting) {
      if (free <= 0) break;
      if (started.has(b.id)) continue;
      begin([b], t, "order");
      free -= 1;
      log.picks.push({ ids: [b.id], track: "order", tier: null, tierCut: 0, rogueCut: 0 });
    }
  }
  return { deployments, track, waves };
}

const cache = new WeakMap<Block[], Map<string, PlannedSchedule>>();
const objectIds = new WeakMap<object, number>();
let nextObjectId = 1;
/** A number per object, for cache keys that must tell two models apart. */
function idOf(o: object): number {
  let id = objectIds.get(o);
  if (id === undefined) objectIds.set(o, (id = nextObjectId++));
  return id;
}
/** JSON with object keys sorted, so equal worlds built in a different key
 * order share a cache entry. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v
  );
}

/** The sliders a plan's scores read: all but the display-only decimal style
 * (`sl_progress`), which changes how a level reads, never a tier's campaign
 * or the rogue-AI meter. Switching it must not re-plan the stories. */
function scoredSliders(sliders: Sliders): Partial<Sliders> {
  const { sl_progress: _display, ...rest } = sliders;
  void _display;
  return rest;
}

/** The overrides a plan's scores read: all but `slProgress` (display only). */
function scoredOverrides(overrides: EngineOverrides): EngineOverrides {
  const { slProgress: _display, ...rest } = overrides;
  void _display;
  return rest;
}

/** The schedule a planned story runs in this world, memoised per catalogue and
 * options (playback asks for it every frame). A threat-ordered plan is
 * memoised per scoring world too (model, sliders, serving, what-ifs), so it is
 * planned once per world: a what-if that changes the scores re-plans it. */
export function storySchedule(script: TimeLapseScript, blocks: Block[], opts: ScheduleOptions = {}): PlannedSchedule | null {
  if (!script.plan) return null;
  const own = storySliderOverrides(script, blocks);
  const budgetMillions = opts.budgetMillions ?? own.budget_millions ?? Infinity;
  const riskTolerance = opts.riskTolerance ?? own.risk_tolerance ?? 0.5;
  const startYear = script.startYear ?? TIMELINE_START;
  const threat = script.plan.order === "threat";
  if (threat && !opts.world) throw new Error(`story "${script.id}" is ordered by the threat: its schedule needs the world it is scored in (ScheduleOptions.world)`);
  const world: PlanWorld | undefined = threat
    ? { ...opts.world!, modelServedExternally: opts.world!.modelServedExternally ?? script.modelServedExternally ?? true }
    : undefined;
  const k = JSON.stringify([
    script.id,
    startYear,
    opts.buildPace ?? DEFAULT_BUILD_PACE,
    opts.waveCapacity ?? null,
    opts.waveCapacityScale ?? null,
    budgetMillions === Infinity ? "inf" : budgetMillions,
    riskTolerance,
    opts.leadTimeMonths ?? null,
    opts.govCooperation ?? 0,
    world
      ? [
          idOf(world.model),
          stableJson(scoredSliders({ ...DEFAULT_SLIDERS, ...world.sliders })),
          world.modelServedExternally,
          stableJson(world.overrides?.servingTrigger ?? world.servingTrigger ?? SERVING_NEVER),
          // No overrides, or none a score reads: the engine as shipped.
          stableJson(world.overrides ? scoredOverrides(world.overrides) : null).replace(/^\{\}$/, "null"),
        ]
      : null,
  ]);
  let byKey = cache.get(blocks);
  if (!byKey) {
    byKey = new Map();
    cache.set(blocks, byKey);
  }
  let hit = byKey.get(k);
  if (!hit) {
    hit = planSchedule(script.plan, startYear, blocks, { ...opts, world, budgetMillions, riskTolerance });
    byKey.set(k, hit);
  }
  return hit;
}

/** A story's deployments: its own, or its plan's in this world. */
export function storyDeployments(script: TimeLapseScript, blocks: Block[] | undefined, opts: ScheduleOptions = {}): TimeLapseDeployment[] {
  if (!script.plan) return script.deployments ?? [];
  if (!blocks) throw new Error(`story "${script.id}" is planned by a rule: its schedule needs the catalogue`);
  return storySchedule(script, blocks, opts)!.deployments;
}

/** The story with its deployments written out, for code that reads
 * `deployments` (the transport's stops, the beats). */
export function resolveStory(script: TimeLapseScript, blocks: Block[], opts: ScheduleOptions = {}): TimeLapseScript {
  if (!script.plan) return script;
  return { ...script, deployments: storyDeployments(script, blocks, opts) };
}
