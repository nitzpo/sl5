import type { Block, BlockState } from "../engine/types";
import type { TimeLapseScript } from "./types";
import { blockStateAtYear } from "../engine/maturation";
import { baselineStates } from "../engine/baseline";
import { DEFAULT_BUILD_PACE, schedulableDeployMonths } from "../utils/decision-windows";
import { storyDeployments, type ScheduleOptions } from "./plan";

/**
 * The order a story funds its programmes in (the budget queue): blocks it
 * starts above not_started first, then its deployments in schedule order.
 * Playback and the race's story lines both fund in this order. A planned story
 * (`script.plan`) needs the catalogue and the world's schedule options to know
 * its deployments.
 */
export function scriptAdvanceOrder(script: TimeLapseScript, blocks?: Block[], opts: ScheduleOptions = {}): string[] {
  return [
    ...Object.keys(script.initialBlockStates ?? {}).filter(
      (id) => script.initialBlockStates?.[id] !== "not_started"
    ),
    ...storyDeployments(script, blocks, opts).map((d) => d.blockId),
  ].filter((id, i, arr) => arr.indexOf(id) === i);
}

/**
 * Every block's state in a story at `currentYear`. Each block builds over its
 * lead time at the world's build pace (`opts.buildPace`, default 0.75 toward
 * the slow end; `schedulableDeployMonths`); `opts.leadTimeMonths` replaces a
 * block's months to deployed — a what-if for the talk deck
 * (`EngineOverrides.leadTimeMonths`, `.buildPace` and `.waveCapacity` all fit
 * here). A planned story's start years come from its plan in that world.
 */
export function computeScriptBlockStates(
  script: TimeLapseScript,
  currentYear: number,
  blocks: Block[],
  opts: ScheduleOptions = {}
): Record<string, BlockState> {
  // Stories start from where labs actually are, not from a bare field — the
  // same baseline the app opens on, evaluated at the year being played (every
  // story now starts in 2026, so that is today's typical lab). A script's own
  // `initialBlockStates` still overrides it, which is how "Do Nothing" could
  // stay a true zero if it wanted to.
  const states: Record<string, BlockState> = baselineStates(blocks, currentYear);

  if (script.initialBlockStates) {
    for (const [id, state] of Object.entries(script.initialBlockStates)) {
      states[id] = state;
    }
  }

  const deployments = storyDeployments(script, blocks, opts);
  if (deployments.length) {
    const blockMap = new Map(blocks.map((b) => [b.id, b]));
    const pace = opts.buildPace ?? DEFAULT_BUILD_PACE;
    for (const dep of deployments) {
      if (currentYear >= dep.startYear) {
        const block = blockMap.get(dep.blockId);
        if (block) {
          const scheduled = blockStateAtYear(
            dep.startYear,
            currentYear,
            schedulableDeployMonths(block, opts.leadTimeMonths, pace)
          );
          // Never regress below what the block already had. A story that starts
          // a programme on a control the lab partly runs today begins its build
          // curve at `investing`, and without this clamp the block would visibly
          // go BACKWARDS from its baseline for the first year or two — defenses
          // un-deploying as the story "invests" in them.
          states[dep.blockId] = higherOf(scheduled, states[dep.blockId]);
        }
      }
    }
  }

  return states;
}

const STATE_ORDER: BlockState[] = [
  "not_started",
  "investing",
  "implementing",
  "deployed",
  "mature",
];

function higherOf(a: BlockState, b: BlockState | undefined): BlockState {
  if (!b) return a;
  return STATE_ORDER.indexOf(a) >= STATE_ORDER.indexOf(b) ? a : b;
}
