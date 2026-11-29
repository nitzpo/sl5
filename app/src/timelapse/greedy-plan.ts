import { baselineStates } from "../engine/baseline";
import { scorePosture } from "../engine/posture";
import type { Block, BlockState, Sliders, ThreatModel } from "../engine/types";
import { recommendInvestments } from "../utils/ciso-recommendations";

/**
 * The Budget-Constrained story's plan, as a rule: what the rail's "Next
 * defense to fund" would buy, one move after another, from today's typical lab
 * until the budget has nothing affordable left that moves a number.
 *
 * - From the 2026 baseline, in 2026: the plan is made now, with what is known
 *   now.
 * - Value per $: the rail's own ranking (`recommendInvestments`, paths
 *   objective), the cut in campaign success against the tier the posture is
 *   trying to hold next (its level + 1, at most OC5; plus a quarter of the cut
 *   one tier above, as the rail weighs it), per $M at the story's cost basis.
 *   A move is a control plus any prerequisites it lacks.
 * - In the story's own world (its sliders over the defaults), model served.
 *
 * It runs the whole engine on every candidate (about 60 a step), so it is too
 * slow for playback: `scripts.ts` keeps its result as the story's list and
 * `scripts.test.ts` checks the list is still what this computes.
 */
export function greedyBudgetPicks(input: {
  blocks: Block[];
  model: ThreatModel;
  sliders: Sliders;
  year?: number;
  modelServedExternally?: boolean;
}): string[] {
  const { blocks, model, sliders } = input;
  const year = input.year ?? 2026;
  const served = input.modelServedExternally ?? true;
  const states: Record<string, BlockState> = baselineStates(blocks, year);
  const order: string[] = [];
  for (let step = 0; step < blocks.length; step++) {
    const base = { blocks, model, blockStates: states, advanceOrder: order, year, sliders, modelServedExternally: served };
    const level = scorePosture({ ...base, adversaryOc: 4 }).sl.level;
    const adversaryOc = Math.min(5, Math.max(1, level + 1));
    const top = recommendInvestments({ ...base, adversaryOc }, { limit: 1 }).candidates[0];
    if (!top) break;
    for (const id of top.blockIds) {
      states[id] = "deployed";
      if (!order.includes(id)) order.push(id);
    }
  }
  return order;
}
