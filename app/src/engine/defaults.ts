import type { Block, Sliders } from "./types";
import { DEFAULT_AI_PROPENSITY, DEFAULT_SL_BAR } from "./threat-sl";
import { DEFAULT_AI_AFTER_2030 } from "./ai-curve";
import { blockCostBasis } from "./budget";
import { DEFAULT_BUILD_PACE } from "../utils/decision-windows";

/**
 * The default world, engine-side, so code outside the app (the SL5Con deck)
 * can import it without the store. `store/simulation.ts` re-exports it as the
 * app's opening sliders.
 */

/**
 * The default budget: $1B of NEW security money over five years, 2026–2030,
 * on top of what the lab already runs (the user, Dec 2026, from the budget
 * research). The engine spends it as one pot with no years, so it is a total,
 * and the copy says so. How it was built: about $200M a year of new programme
 * money for a lab of today's size (roughly half of an estimated $400M-a-year
 * security budget; triangulated, no lab publishes one), times five years.
 * Range of that estimate: about $0.5–2B. Five years because RAND and the field
 * agenda put SL3 at about a year, SL4 at two to three and SL5 at five or more,
 * and large security commitments are stated as five-year totals (Microsoft and
 * Google, 2021).
 */
export const DEFAULT_BUDGET_MILLIONS = 1000;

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
  ai_after_2030: DEFAULT_AI_AFTER_2030,
};

/**
 * The budget control's range, for whoever draws it (the Parameters panel; a
 * log scale suits it, since the realistic range, $0.2–2B, is the bottom fifth
 * of the track). From $0 to the whole catalogue at the conservative end of
 * every cost range (`risk_tolerance` 0, about $10B), never below a story's
 * own budget or the default, rounded up to `BUDGET_RANGE.roundMillions`.
 * Computed from the data, so it follows the catalogue.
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
