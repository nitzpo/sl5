import { blockCostBasis } from "../engine/budget";
import type { Block, Sliders } from "../engine/types";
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
 * 3. ORDER (`order: "tier"`). By the SL tier that first requires the control
 *    (`sl_requirement.first_required`, lower first); then quick wins first
 *    (months to deployed at the world's build pace and government partnership,
 *    `scheduleMonths`); then cheaper first; then
 *    id, so the order is total. A prerequisite takes the tier of the earliest
 *    control that requires it, and is queued just before it: a control can't
 *    work until what it requires is in, so a plan that wants it wants that too.
 *    (`order: "listed"` keeps the plan's own order, prerequisites still first.)
 * 4. BUDGET. Funded in start order, research first, each programme right
 *    after its in-plan prerequisites (so a research control's prerequisites
 *    are funded at research priority). A programme the rest of the budget
 *    can't pay for is left out, and so is anything that requires it; cheaper
 *    programmes after it can still be bought. Nothing a planned story starts
 *    is ever past its budget line (`scripts.test.ts`).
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
}

/** The schedule options for a world (its sliders, after the story's own
 * overrides) and any engine overrides, which win: `leadTimeMonths` over
 * `buildPace` over `sliders.build_pace`. */
export function scheduleOptionsFor(
  sliders: Partial<Sliders> | undefined,
  overrides?: Pick<EngineOverrides, "leadTimeMonths" | "buildPace" | "waveCapacity" | "waveCapacityScale">
): ScheduleOptions {
  return {
    leadTimeMonths: overrides?.leadTimeMonths,
    buildPace: overrides?.buildPace ?? buildPaceOf(sliders),
    waveCapacity: overrides?.waveCapacity,
    waveCapacityScale: overrides?.waveCapacityScale,
    budgetMillions: sliders?.budget_millions,
    riskTolerance: sliders?.risk_tolerance,
    govCooperation: sliders?.gov_cooperation,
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
  /** The deployment track's funded programmes in queue order. */
  queue: string[];
  /** Each member's ordering tier: the SL tier that first requires it, or an
   * earlier one it takes from a control that requires it. */
  tier: Record<string, number>;
  /** Programmes in build at once on the deployment track. */
  capacity: number;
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

/** The plan as start years, in this world. Deterministic. */
export function planSchedule(
  plan: StoryPlan,
  startYear: number,
  blocks: Block[],
  opts: ScheduleOptions & { budgetMillions: number; riskTolerance: number }
): PlannedSchedule {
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
  const deployments: TimeLapseDeployment[] = research
    .filter((b) => fundedIds.has(b.id))
    .map((b) => ({ blockId: b.id, startYear }));
  const capacity = planCapacity(plan, opts);
  const waiting = queue.filter((b) => fundedIds.has(b.id));
  let inBuild: number[] = [];
  for (let wave = 0, i = 0; i < waiting.length && wave < 400; wave++) {
    const t = startYear + wave * WAVE_YEARS;
    inBuild = inBuild.filter((deployedAt) => deployedAt > t + 1e-9);
    for (let free = capacity - inBuild.length; free > 0 && i < waiting.length; free--, i++) {
      deployments.push({ blockId: waiting[i].id, startYear: t });
      inBuild.push(t + months(waiting[i]) / 12);
    }
  }

  return {
    deployments,
    research: research.filter((b) => fundedIds.has(b.id)).map((b) => b.id),
    leftOut,
    costMillions: spent,
    queue: waiting.map((b) => b.id),
    tier: Object.fromEntries(tier),
    capacity,
  };
}

const cache = new WeakMap<Block[], Map<string, PlannedSchedule>>();

/** The schedule a planned story runs in this world, memoised per catalogue and
 * options (playback asks for it every frame). */
export function storySchedule(script: TimeLapseScript, blocks: Block[], opts: ScheduleOptions = {}): PlannedSchedule | null {
  if (!script.plan) return null;
  const own = storySliderOverrides(script, blocks);
  const budgetMillions = opts.budgetMillions ?? own.budget_millions ?? Infinity;
  const riskTolerance = opts.riskTolerance ?? own.risk_tolerance ?? 0.5;
  const startYear = script.startYear ?? TIMELINE_START;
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
  ]);
  let byKey = cache.get(blocks);
  if (!byKey) {
    byKey = new Map();
    cache.set(blocks, byKey);
  }
  let hit = byKey.get(k);
  if (!hit) {
    hit = planSchedule(script.plan, startYear, blocks, { ...opts, budgetMillions, riskTolerance });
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
