// The two mechanics added with the second review of the vector map
// (research/v2/decisions.md D28):
//  - `strong_needs_government`: a strong link whose strong form needs the
//    national security community (RAND SL5). Partial without a partnership,
//    strong with one, monotone in between.
//  - `exits_by_entry`: an approach can pair entries with the only exits they
//    can use (model extraction leaves through the API; a serving-stack foothold
//    leaves by network egress).
import { describe, it, expect } from "vitest";
import { evaluateApproach, stackCounters, type CounterInForce } from "../../src/engine/vector-model";
import { scorePosture } from "../../src/engine/posture";
import type { Approach, AttackVector } from "../../src/engine/types";
import { allAt, APP_SLIDERS, loadBlocks, loadModel } from "../load-data";

const counter = (over: Partial<CounterInForce>): CounterInForce => ({
  blockId: "X",
  strength: "strong",
  type: "probabilistic",
  effectiveness: 1,
  ...over,
});

describe("strong_needs_government", () => {
  it("at no partnership, a government-dependent strong link stacks exactly like a partial", () => {
    const gov0 = stackCounters([counter({ strongShare: 0 })], 3, false).multiplier;
    const partial = stackCounters([counter({ strength: "partial" })], 3, false).multiplier;
    expect(gov0).toBeCloseTo(partial, 12);
  });

  it("at full partnership it is a full strong counter", () => {
    const gov1 = stackCounters([counter({ strongShare: 1 })], 3, false).multiplier;
    const strong = stackCounters([counter({})], 3, false).multiplier;
    expect(gov1).toBeCloseTo(strong, 12);
  });

  it("is monotone in the partnership, alone and next to other counters", () => {
    for (const others of [[], [counter({ blockId: "Y", strength: "partial" })], [counter({ blockId: "Z" })]]) {
      let prev = Infinity;
      for (let g = 0; g <= 1.0001; g += 0.05) {
        const m = stackCounters([counter({ strongShare: g }), ...others], 4, true).multiplier;
        expect(m).toBeLessThanOrEqual(prev + 1e-12);
        prev = m;
      }
    }
  });

  it("raising gov_cooperation never raises campaign success on the shipped data", () => {
    const blocks = loadBlocks();
    const model = loadModel();
    const at = (g: number) =>
      scorePosture({
        blocks,
        model,
        blockStates: allAt(blocks, "mature"),
        year: 2030,
        sliders: { ...APP_SLIDERS, budget_millions: 1e6, gov_cooperation: g },
        adversaryOc: 5,
        modelServedExternally: true,
      }).campaign;
    let prev = Infinity;
    for (let g = 0; g <= 1.0001; g += 0.1) {
      expect(at(g)).toBeLessThanOrEqual(prev + 1e-12);
      prev = at(g);
    }
  });
});

describe("exits_by_entry", () => {
  const v = (id: string, stage: AttackVector["stage"], skipped: AttackVector["stages_skipped"] = []) =>
    ({ id, stage, stages_skipped: skipped }) as unknown as AttackVector;
  const vectors = new Map(
    [v("E1", "entry", ["reach"]), v("E2", "entry"), v("R1", "reach"), v("X1", "exfil"), v("X2", "exfil")].map((x) => [x.id, x])
  );
  const p: Record<string, number> = { E1: 0.9, E2: 0.5, R1: 0.8, X1: 0.2, X2: 1.0 };
  const evalV = (id: string) => ({ p: p[id] }) as never;
  const approach = (pairs?: Record<string, string[]>): Approach => ({
    id: "t",
    name: "t",
    adversary: "human",
    headline: true,
    stages: { entry: ["E1", "E2"], reach: ["R1"], exfil: ["X1", "X2"] },
    ...(pairs ? { exits_by_entry: pairs } : {}),
    notes: "",
  });

  it("without pairings, the easiest path takes the best exit for any entry", () => {
    const r = evaluateApproach(approach(), evalV, vectors);
    expect(r.p).toBeCloseTo(0.9 * 1.0, 12);
    expect(r.path.map((s) => s.vectorId)).toEqual(["E1", "X2"]);
  });

  it("a paired entry may only use its listed exits; the path is the best valid one", () => {
    // E1 may only leave by X1: 0.9 × 0.2 = 0.18. E2 (unlisted) via R1 and X2: 0.5 × 0.8 × 1.0 = 0.4.
    const r = evaluateApproach(approach({ E1: ["X1"] }), evalV, vectors);
    expect(r.p).toBeCloseTo(0.4, 12);
    expect(r.path.map((s) => s.vectorId)).toEqual(["E2", "R1", "X2"]);
  });

  it("pairing never makes an approach easier", () => {
    const free = evaluateApproach(approach(), evalV, vectors).p;
    for (const pairs of [{ E1: ["X1"] }, { E2: ["X1"] }, { E1: ["X1"], E2: ["X1"] }]) {
      expect(evaluateApproach(approach(pairs), evalV, vectors).p).toBeLessThanOrEqual(free + 1e-12);
    }
  });

  it("the shipped served approach: extraction leaves only through the API, footholds only by network", () => {
    const served = loadModel().approaches.find((a) => a.id === "served")!;
    expect(served.exits_by_entry).toEqual({ "V-ML-4": ["V-X-5"], "V-ML-3": ["V-X-3"], "V-ML-1": ["V-X-3"] });
  });
});
