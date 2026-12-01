// The default world lives engine-side (engine/defaults.ts), so code outside the
// app (the SL5Con deck) can read it without the store; the store re-exports
// it. The default budget is $1B of new security money over 2026–2030 (the
// user, Dec 2026), and the budget control runs from $0 to the whole catalogue
// at the conservative end of every cost range.
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { BUDGET_RANGE, DEFAULT_BUDGET_MILLIONS, DEFAULT_SLIDERS, budgetMaxMillions } from "../../src/engine/defaults";
import * as engine from "../../src/engine";
import { DEFAULT_SLIDERS as STORE_DEFAULT_SLIDERS } from "../../src/store/simulation";
import { blockCostBasis } from "../../src/engine/budget";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { storySliderOverrides } from "../../src/timelapse/plan";
import { EVERYDAY_SETTINGS } from "../../src/model/settings";
import { loadBlocks } from "../load-data";

const blocks = loadBlocks();
const storyBudgets = SCRIPTS.map((s) => (s.type === "scripted" ? storySliderOverrides(s, blocks).budget_millions : undefined) ?? 0);

describe("the default world, engine-side", () => {
  it("is one object, which the store and the engine index re-export", () => {
    expect(STORE_DEFAULT_SLIDERS).toBe(DEFAULT_SLIDERS);
    expect(engine.DEFAULT_SLIDERS).toBe(DEFAULT_SLIDERS);
    expect(engine.budgetMaxMillions).toBe(budgetMaxMillions);
  });

  it("needs nothing from the app's store", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../src/engine/defaults.ts"), "utf-8");
    expect(src).not.toMatch(/from "zustand"|from "\.\.\/store\//);
  });

  it("spends $1B of new security money over five years by default", () => {
    expect(DEFAULT_BUDGET_MILLIONS).toBe(1000);
    expect(DEFAULT_SLIDERS.budget_millions).toBe(DEFAULT_BUDGET_MILLIONS);
    expect(BUDGET_RANGE.defaultMillions).toBe(DEFAULT_BUDGET_MILLIONS);
  });

  it("says it is new money, over 2026–2030, on the Parameters control", () => {
    const budget = EVERYDAY_SETTINGS.find((s) => s.key === "budget_millions")!;
    expect(budget.label).toBe("New security money, 2026–2030");
    expect(budget.hint).toBe("Money for new programmes on top of what the lab already runs, over five years.");
    expect(budget.min).toBe(BUDGET_RANGE.minMillions);
    expect(budget.step).toBe(BUDGET_RANGE.stepMillions);
  });
});

describe("the budget control's range", () => {
  const top = budgetMaxMillions(blocks, storyBudgets);

  it("runs from $0 to the whole catalogue at the conservative cost end, rounded up", () => {
    expect(BUDGET_RANGE.minMillions).toBe(0);
    const wholeConservative = blocks.reduce((s, b) => s + blockCostBasis(b, 0), 0);
    expect(top).toBeGreaterThanOrEqual(wholeConservative);
    expect(top - wholeConservative).toBeLessThan(BUDGET_RANGE.roundMillions);
    expect(top % BUDGET_RANGE.roundMillions).toBe(0);
  });

  it("reaches every story's budget and the default", () => {
    for (const [i, s] of SCRIPTS.entries()) expect(top, s.id).toBeGreaterThanOrEqual(storyBudgets[i]);
    expect(top).toBeGreaterThanOrEqual(DEFAULT_BUDGET_MILLIONS);
    // A story above the catalogue lifts the top with it.
    expect(budgetMaxMillions(blocks, [top + 1])).toBe(top + BUDGET_RANGE.roundMillions);
  });

  it("keeps Budget-Constrained at $200M, a fifth of the default", () => {
    const constrained = SCRIPTS.find((s) => s.id === "budget-constrained")!;
    expect(constrained.sliderOverrides?.budget_millions).toBe(200);
    expect(constrained.description).toMatch(/about \$20M a year/);
  });
});
