// "What would help" (v1's Policy tab, rebuilt) and the rail's "What's next".
// Both are the engine's own numbers said in words: a lever is the posture
// scored once more with that setting at its best; what's next is the rail's
// next-defense ranking aimed at the first tier that still gets through, new
// money only.
import { describe, it, expect } from "vitest";
import { baselineStates } from "../../src/engine/baseline";
import { blockEffectiveness } from "../../src/engine/scoring";
import { orderAfterActivating, scorePosture, type PostureInput } from "../../src/engine/posture";
import type { BlockState } from "../../src/engine/types";
import { LEVER_IDS, leverEffect, leverInput, whatWouldHelp } from "../../src/model/what-would-help";
import { togetherWords, whatsNext } from "../../src/model/whats-next";
import { recommendInvestments } from "../../src/utils/ciso-recommendations";
import { budgetMaxMillions } from "../../src/engine/defaults";
import { blockName } from "../../src/model/names";
import { APP_SLIDERS, loadBlocks, loadModel } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const ctx = { budgetMax: budgetMaxMillions(blocks), servesModel: true };

function start(overrides: Partial<PostureInput> = {}): PostureInput {
  const states = baselineStates(blocks);
  return {
    blocks,
    model,
    blockStates: states,
    advanceOrder: Object.keys(states).filter((id) => states[id] !== "not_started"),
    year: 2026,
    sliders: APP_SLIDERS,
    adversaryOc: 4,
    modelServedExternally: true,
    ...overrides,
  };
}

const text = (e: ReturnType<typeof leverEffect>) => [e.label, e.now, e.best, e.levelLine, ...e.bandLines, ...e.notes].join("\n");

describe("what would help", () => {
  const input = start();
  const effects = whatWouldHelp(input, ctx);

  it("has the five levers, each scored by the engine with that lever at its favourable end", () => {
    expect(effects.map((e) => e.id)).toEqual([...LEVER_IDS]);
    const now = scorePosture(input);
    for (const e of effects) {
      const withIt = leverInput(e.id, input, ctx)!;
      const after = scorePosture(withIt);
      expect(e.levelFrom, e.id).toBe(now.sl.level);
      expect(e.levelTo, e.id).toBe(after.sl.level);
      for (const b of e.bands) expect(after.tiers[b.tier - 1].band, e.id).toBe(b.to);
      expect(text(e)).not.toMatch(/%/);
    }
    expect(leverInput("gov_cooperation", input, ctx)!.sliders.gov_cooperation).toBe(1);
    expect(leverInput("budget_millions", input, ctx)!.sliders.budget_millions).toBe(ctx.budgetMax);
    expect(leverInput("serving", input, ctx)!.modelServedExternally).toBe(false);
  });

  it("government help: names the controls that are strong only with a partner, and what no lab stops alone", () => {
    const gov = effects.find((e) => e.id === "gov_cooperation")!;
    const sng = blocks.filter((b) => (b.counters ?? []).some((c) => c.strong_needs_government && c.strength === "strong"));
    expect(sng.length).toBeGreaterThan(0);
    for (const b of sng) expect(gov.notes.join(" ")).toMatch(new RegExp(`Strong only with a government partner: .*${blockName(b.id)} against `));
    const needsGov = model.vectors.filter((v) => v.needs_government);
    if (needsGov.length) expect(gov.notes.join(" ")).toMatch(/^.*Eases what no lab can stop alone: .+\./m);
  });

  it("'stronger' is the engine's own block strength rising, for blocks you have built", () => {
    const now = scorePosture(input);
    for (const id of ["vendor_cooperation", "org_transformation", "gov_cooperation"] as const) {
      const e = effects.find((x) => x.id === id)!;
      const withIt = leverInput(id, input, ctx)!;
      for (const bid of e.stronger) {
        const b = blocks.find((x) => x.id === bid)!;
        const state = now.effectiveStates[bid] as BlockState;
        expect(state, bid).not.toBe("not_started");
        const sng = id === "gov_cooperation" && b.counters.some((c) => c.strong_needs_government);
        if (!sng) {
          expect(blockEffectiveness(b, state, 2026, withIt.sliders, { aiErosion: false }), `${id} ${bid}`).toBeGreaterThan(
            blockEffectiveness(b, state, 2026, input.sliders, { aiErosion: false })
          );
        }
      }
    }
  });

  it("budget: unlocks what is past the budget line, and the blocks that wait on it", () => {
    // Over budget: the air gap and what requires it, on $50M.
    const reqs = blocks.filter((b) => b.dependencies.requires.includes("NET-01")).map((b) => b.id);
    expect(reqs.length).toBeGreaterThan(0);
    const states: Record<string, BlockState> = { ...baselineStates(blocks) };
    const order = [...start().advanceOrder!];
    for (const id of ["NET-01", ...reqs]) {
      states[id] = "deployed";
      order.push(id);
    }
    const over = start({ blockStates: states, advanceOrder: order, sliders: { ...APP_SLIDERS, budget_millions: 50 } });
    const before = scorePosture(over);
    expect(before.budgetExceededIds.has("NET-01")).toBe(true);
    const e = leverEffect("budget_millions", over, ctx);
    expect(e.unlocks).toContain("NET-01");
    // A block that waited on the air gap (or was itself past the line) comes with it.
    expect(reqs.some((id) => e.unlocks.includes(id))).toBe(true);
    // Nothing over budget: says so instead.
    const fine = effects.find((x) => x.id === "budget_millions")!;
    expect(fine.unlocks).toEqual([]);
    expect(fine.notes.join(" ")).toContain("Nothing you've planned is past the budget line");
  });

  it("a lever already at its best has nothing to try", () => {
    const full = start({ sliders: { ...APP_SLIDERS, gov_cooperation: 1 } });
    expect(leverEffect("gov_cooperation", full, ctx).atBest).toBe(true);
    expect(leverEffect("serving", start({ modelServedExternally: false }), ctx).atBest).toBe(true);
  });
});

describe("what's next", () => {
  const input = start();
  const next = whatsNext(input)!;
  const now = scorePosture(input);

  it("is about the first tier that still gets through, and its easiest way in", () => {
    expect(next.tier).toBe(now.sl.level + 1);
    expect(next.approach).toBe(now.sl.limitedBy!.approach);
    expect(next.band).toBe(now.tiers[next.tier - 1].band);
  });

  it("names two or three blocks from the next-defense ranking aimed at that tier: new money only, each cutting that tier", () => {
    expect(next.picks.length).toBeGreaterThanOrEqual(2);
    expect(next.picks.length).toBeLessThanOrEqual(3);
    const ranked = recommendInvestments({ ...input, adversaryOc: next.tier }, { newOnly: true }).candidates.filter((c) => c.breachDelta < -1e-4);
    expect(next.picks.map((c) => c.block.id)).toEqual(ranked.slice(0, next.picks.length).map((c) => c.block.id));
    for (const c of next.picks) {
      expect(c.costs.some((x) => !x.alreadyFunded), c.block.id).toBe(true);
      expect(c.breachDelta, c.block.id).toBeLessThan(0);
    }
  });

  it("adds up their cost, and scores them together", () => {
    const sum = next.picks.reduce(
      (s, c) => {
        const all = [...c.prerequisites, c.block];
        return { min: s.min + all.reduce((a, b) => a + b.dimensions.cost.upfront_millions.min, 0), max: s.max + all.reduce((a, b) => a + b.dimensions.cost.upfront_millions.max, 0) };
      },
      { min: 0, max: 0 }
    );
    expect(next.cost).toEqual(sum);
    const ids = [...new Set(next.picks.flatMap((c) => c.blockIds))];
    const states: Record<string, BlockState> = { ...input.blockStates };
    for (const id of ids) states[id] = "deployed";
    const all = scorePosture({ ...input, blockStates: states, advanceOrder: orderAfterActivating(input, ids) });
    expect(next.together).toEqual({ band: all.tiers[next.tier - 1].band, level: all.sl.level, overBudget: false });
    // Whether they are enough, in one clause.
    expect(togetherWords(next)).toMatch(/^With (it|both|all three), OC\d would (usually fail|still [a-z ]+|only be contested)\.$/);
  });

  it("never offers a block the programme already funds", () => {
    const funded = next.picks[0].block.id;
    const states = { ...input.blockStates, [funded]: "investing" as BlockState };
    const again = whatsNext({ ...input, blockStates: states, advanceOrder: [...input.advanceOrder!, funded] })!;
    expect(again.picks.map((c) => c.block.id)).not.toContain(funded);
  });

  it("says when the budget is the problem", () => {
    const broke = whatsNext(start({ sliders: { ...APP_SLIDERS, budget_millions: 0 } }))!;
    expect(broke.picks).toEqual([]);
    expect(broke.together).toBeNull();
  });

  it("has nothing to say at SL5", () => {
    const states: Record<string, BlockState> = {};
    for (const b of blocks) states[b.id] = "mature";
    const top = start({
      blockStates: states,
      advanceOrder: blocks.map((b) => b.id),
      sliders: { ...APP_SLIDERS, budget_millions: 1e6, gov_cooperation: 1, vendor_cooperation: 1, org_transformation: 1 },
      modelServedExternally: false,
    });
    if (scorePosture(top).sl.level === 5) expect(whatsNext(top)).toBeNull();
  });
});
