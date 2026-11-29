import type { Block, BlockState } from "../engine/types";

export type WindowUrgency = "overdue" | "urgent" | "upcoming";

/**
 * The year a long-lead defense has to be operational by for the catalogue's
 * "start now" marks: 2030, when the threat front arrives on the default AI
 * timeline (`model/race.ts`). It used to be the end of the time axis; when the
 * axis grew to 2035 (Nov 2026) it stayed here, so the marks did not quietly
 * relax by five years.
 */
export const DECISION_DEADLINE_YEAR = 2030;

/** Per-block lead-time overrides, in months to deployed (block id → months).
 * A what-if for the talk deck (`EngineOverrides.leadTimeMonths`): it replaces
 * the block's schedulable estimate everywhere a schedule is built. */
export type LeadTimeMonths = Readonly<Record<string, number>>;

/**
 * Deploy-time maxima at or above this are a data convention for
 * "research-gated, no reliable estimate" (e.g. SC-03's 999), not a real
 * duration. Such blocks have no computable deadline.
 */
export const NO_DEADLINE_MONTHS = 600;

/**
 * The build pace (a world setting, `Sliders.build_pace`): where in each
 * control's lead-time range builds land, from 0 (the fast end, `min`) to 1 (the
 * slow end, `max`). The user's answer (29 Nov 2026, Notion row 11): "middle to
 * slow end ... default three-quarters of the way toward slow". Every schedule
 * used the slow end (1) before the setting existed.
 */
export const DEFAULT_BUILD_PACE = 0.75;

/** A world's build pace, defaulted and clamped to 0–1. Sliders saved before the
 * setting existed have none, and read as the default. */
export function buildPaceOf(sliders: { build_pace?: number } | undefined): number {
  const pace = sliders?.build_pace;
  return typeof pace === "number" && Number.isFinite(pace) ? Math.min(1, Math.max(0, pace)) : DEFAULT_BUILD_PACE;
}

/**
 * Months from a programme's start to deployed, as every schedule uses them
 * (stories, the race, the "start now" marks): `min + pace × (max − min)` at the
 * world's build pace (default three-quarters toward the slow end). An
 * open-ended range (a maximum at or above `NO_DEADLINE_MONTHS`, e.g. SC-03's
 * 999) keeps the fast estimate, as it did before the setting. A
 * `leadTimeMonths` entry for the block replaces all of it (the talk deck's
 * what-if, `EngineOverrides.leadTimeMonths`).
 */
export function schedulableDeployMonths(
  block: Block,
  leadTimeMonths?: LeadTimeMonths,
  buildPace: number = DEFAULT_BUILD_PACE
): number {
  const override = leadTimeMonths?.[block.id];
  if (override !== undefined) return override;
  const { min, max } = block.dimensions.time_to_deploy_months;
  if (max >= NO_DEADLINE_MONTHS) return min;
  return min + Math.min(1, Math.max(0, buildPace)) * (max - min);
}

export interface DecisionWindow {
  block: Block;
  mustStartBy: number;
  urgency: WindowUrgency;
}

/** A prerequisite already operational adds nothing to the remaining schedule. */
const OPERATIONAL: ReadonlySet<string> = new Set(["deployed", "mature"]);

/**
 * Months of work REMAINING to reach operational at the build pace, counting
 * any `requires` chain that is not yet in place.
 *
 * Thirteen blocks in the catalogue declare a prerequisite slower than themselves —
 * `HW-09` is 18 months but needs `HW-01`'s 48, `PHY-08` is 12 but needs
 * `PHY-01`'s 48 — so their own `time_to_deploy_months` understates when they
 * must start. The engine already caps such a block at `implementing` until its
 * prerequisite lands (see `dependencies.ts`); this makes the *displayed*
 * deadline agree with that, which matters because the deployment-race argument
 * depends on readers trusting these dates.
 *
 * `blockStates` is what keeps that from becoming a permanent tax: once `HW-01`
 * is deployed, `HW-09` is an 18-month job again, and charging it 48 would tell
 * a player they had missed a deadline they have in fact already cleared. Omit
 * the argument and every prerequisite counts as outstanding, which is the right
 * default for "nothing built yet" but wrong for a live posture.
 *
 * Work is assumed to OVERLAP rather than queue: you can pour concrete and
 * procure the racks that go inside it at the same time, so the effective time
 * is the longest single path, not the sum. Summing instead would mark 22 of 46
 * blocks overdue in 2026 and put `AI-02`'s deadline in 2017, which is both
 * implausible and useless — a badge on half the catalogue says nothing. The
 * remaining understatement is deliberate: this is the optimistic reading of a
 * dependency, and the model errs toward telling you there is still time.
 *
 * Cycles are impossible (asserted in the data) but the visited set keeps this
 * total anyway.
 */
export function effectiveDeployMonths(
  block: Block,
  allBlocks: Block[],
  blockStates?: Record<string, BlockState | string>,
  leadTimeMonths?: LeadTimeMonths,
  buildPace: number = DEFAULT_BUILD_PACE
): number {
  const byId = new Map(allBlocks.map((b) => [b.id, b]));
  const walk = (b: Block, seen: Set<string>): number => {
    if (seen.has(b.id)) return 0;
    seen.add(b.id);
    let longest = schedulableDeployMonths(b, leadTimeMonths, buildPace);
    for (const id of b.dependencies?.requires ?? []) {
      // Already operational: no work left on this branch.
      if (blockStates && OPERATIONAL.has(blockStates[id] ?? "not_started")) continue;
      const prereq = byId.get(id);
      if (prereq) longest = Math.max(longest, walk(prereq, seen));
    }
    return longest;
  };
  return walk(block, new Set());
}

/**
 * Blocks whose deployment window is closing: not started, and the latest
 * possible start year (deadline minus the build time at the world's pace)
 * falls within the horizon. Single source of truth for the catalogue's "start
 * now" marks.
 */
export function computeDecisionWindows(
  blocks: Block[],
  blockStates: Record<string, BlockState | string>,
  year: number,
  opts?: {
    deadlineYear?: number;
    horizonYears?: number;
    minYear?: number;
    leadTimeMonths?: LeadTimeMonths;
    /** The world's build pace (default `DEFAULT_BUILD_PACE`). */
    buildPace?: number;
  }
): DecisionWindow[] {
  const deadline = opts?.deadlineYear ?? DECISION_DEADLINE_YEAR;
  const horizon = opts?.horizonYears ?? 2;
  const minYear = opts?.minYear ?? -Infinity;

  const result: DecisionWindow[] = [];
  for (const block of blocks) {
    const state = blockStates[block.id] ?? "not_started";
    if (state !== "not_started") continue;
    // Open-ended deploy times have no meaningful deadline to warn about
    // (unless a lead-time override gives the block a real one).
    if (
      opts?.leadTimeMonths?.[block.id] === undefined &&
      block.dimensions.time_to_deploy_months.max >= NO_DEADLINE_MONTHS
    )
      continue;
    // Counts the `requires` chain, not just the block's own build time — a
    // block gated behind a 48-month prerequisite has to start much earlier
    // than its own duration suggests. Prerequisites already operational are
    // excluded, so the deadline reflects the work actually left.
    const mustStartBy =
      deadline - effectiveDeployMonths(block, blocks, blockStates, opts?.leadTimeMonths, opts?.buildPace) / 12;
    if (mustStartBy > year + horizon || mustStartBy <= minYear) continue;
    const urgency: WindowUrgency =
      mustStartBy <= year ? "overdue" : mustStartBy <= year + 1 ? "urgent" : "upcoming";
    result.push({ block, mustStartBy, urgency });
  }
  return result.sort((a, b) => a.mustStartBy - b.mustStartBy);
}

// The catalogue marks overdue and urgent windows "start now" (a corner mark);
// the Race view draws every long-lead block against the threat front.
