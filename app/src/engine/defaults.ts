import type { Block } from "./types";
import { blockCostBasis } from "./budget";

/**
 * The budget control's range, for whoever draws it (the Parameters panel draws
 * it on a log scale). Mirrors the numbers branch's `engine/defaults.ts`, which
 * also moves the default sliders here and the default budget to $1B; at the
 * merge that file replaces this one. Until then the default stays the store's
 * $200M.
 */
export const DEFAULT_BUDGET_MILLIONS = 200;

/**
 * From $0 to the whole catalogue at the conservative end of every cost range
 * (`risk_tolerance` 0), never below a story's own budget or the default,
 * rounded up to `BUDGET_RANGE.roundMillions`. Computed from the data, so it
 * follows the catalogue.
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
