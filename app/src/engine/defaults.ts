import type { Block, Sliders } from "./types";
import { DEFAULT_AI_PROPENSITY, DEFAULT_SL_BAR } from "./threat-sl";
import { blockCostBasis } from "./budget";
import { DEFAULT_BUILD_PACE } from "../utils/decision-windows";

/**
 * The default world, engine-side, so code outside the app (the SL5Con deck)
 * can import it without the store. `store/simulation.ts` re-exports it as the
 * app's opening sliders.
 *
 * The same names as the numbers branch's `engine/defaults.ts` (which also sets
 * the default budget to $1B and adds `ai_after_2030`): at the merge, that file
 * replaces this one. Until then the numbers stay as they were ($200M).
 */

/** The default budget: new security money over five years, 2026–2030, on top
 * of what the lab already runs. The engine spends it as one pot. */
export const DEFAULT_BUDGET_MILLIONS = 200;

export const DEFAULT_SLIDERS: Sliders = {
  ai_timeline: 0.5,
  gov_cooperation: 0.2,
  vendor_cooperation: 0.3,
  budget_millions: DEFAULT_BUDGET_MILLIONS,
  org_transformation: 0.3,
  risk_tolerance: 0.5,
  sl_bar: DEFAULT_SL_BAR,
  ai_propensity: DEFAULT_AI_PROPENSITY,
  build_pace: DEFAULT_BUILD_PACE,
};

/**
 * The budget control's range, for whoever draws it (the Parameters panel draws
 * it on a log scale). From $0 to the whole catalogue at the conservative end
 * of every cost range (`risk_tolerance` 0), never below a story's own budget
 * or the default, rounded up to `BUDGET_RANGE.roundMillions`. Computed from
 * the data, so it follows the catalogue.
 */
export const BUDGET_RANGE = {
  minMillions: 0,
  stepMillions: 50,
  roundMillions: 500,
  defaultMillions: DEFAULT_BUDGET_MILLIONS,
} as const;

/** The top of the budget control for this catalogue and these story budgets. */
export function budgetMaxMillions(blocks: Block[], storyBudgets: number[] = []): number {
  const whole = blocks.reduce((sum, b) => sum + blockCostBasis(b, 0), 0);
  const top = Math.max(BUDGET_RANGE.defaultMillions, whole, ...storyBudgets);
  return Math.ceil(top / BUDGET_RANGE.roundMillions) * BUDGET_RANGE.roundMillions;
}
