// The two mechanics added with the second review of the vector map
// (research/v2/decisions.md D28):
//  - `strong_needs_government`: a strong link whose strong form needs the
//    national security community (RAND SL5). Partial without a partnership,
//    strong with one, monotone in between.
//  - `exits_by_entry`: an approach can pair entries with the only exits they
//    can use (model extraction leaves through the API; a serving-stack foothold
//    leaves by network egress).
// And the ones added with the Nov 2026 batch review:
//  - `reach_by_entry` (the physical review, C1): an approach can pair entries
//    with the only reach steps they can use (an armed break-in grabs hardware
//    and reads it later; it never works on a live device in place or plants a
//    tap).
//  - OC5's AI lift (B4): a quarter of the lift above the scale's top, on
//    erosion only.
import { describe, it, expect } from "vitest";
import {
  ABOVE_TOP_SPEED_SHARE,
  effectiveTier,
  erosionInputTier,
  evaluateApproach,
  stackCounters,
  type CounterInForce,
} from "../../src/engine/vector-model";
import { scorePosture } from "../../src/engine/posture";
import type { Approach, AttackVector, Stage } from "../../src/engine/types";
import { allAt, APP_SLIDERS, FAVOURABLE_SLIDERS, loadBlocks, loadModel } from "../load-data";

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

  it("the shipped served approach: extraction leaves only through the API, footholds by network or the serving boundary", () => {
    const served = loadModel().approaches.find((a) => a.id === "served")!;
    // A6-b (Nov 2026): a foothold on a public serving host can also leave
    // through the serving path itself (V-X-8), where no air gap or cap sits.
    expect(served.exits_by_entry).toEqual({ "V-ML-4": ["V-X-5"], "V-ML-3": ["V-X-3", "V-X-8"], "V-ML-1": ["V-X-3", "V-X-8"] });
    // And a serving-stack bug as the way in reaches the weights by another step.
    expect(served.reach_by_entry).toEqual({ "V-ML-1": ["V-CRED-4", "V-BYP-1"] });
  });

  it("no evaluated path on the shipped data uses a vector twice (V-ML-1 on the served approach, fixed Nov 2026)", () => {
    const blocks = loadBlocks();
    const model = loadModel();
    for (const states of [allAt(blocks, "not_started"), allAt(blocks, "deployed"), allAt(blocks, "mature")])
      for (const year of [2024, 2026, 2030, 2035])
        for (const oc of [1, 2, 3, 4, 5]) {
          const r = scorePosture({ blocks, model, blockStates: states, year, sliders: { ...APP_SLIDERS, budget_millions: 1e6 }, adversaryOc: oc, modelServedExternally: true });
          for (const a of r.approaches) {
            const ids = a.path.map((s) => s.vectorId);
            expect(new Set(ids).size, `${a.id} OC${oc} ${year}: ${ids.join(" > ")}`).toBe(ids.length);
          }
        }
  });
});

describe("OC5's AI lift: a quarter, as speed only (B4)", () => {
  const blocks = loadBlocks();
  const model = loadModel();
  const score = (aboveTopShare: number | undefined, year: number, sliders = { ...APP_SLIDERS, budget_millions: 1e6 }) =>
    scorePosture({
      blocks,
      model,
      blockStates: allAt(blocks, "deployed"),
      year,
      sliders,
      adversaryOc: 5,
      modelServedExternally: true,
      overrides: aboveTopShare === undefined ? undefined : { aboveTopShare },
    });

  it("ships at a quarter", () => {
    expect(ABOVE_TOP_SPEED_SHARE).toBe(0.25);
  });

  it("adds erosion only above the top of the scale, and never touches feasibility", () => {
    for (const v of model.vectors.filter((x) => x.source !== "authored")) {
      for (const tier of [1, 2, 3, 4, 5])
        for (const aiCap of [0, 0.5, 1, 1.42]) {
          const t = effectiveTier(v, tier, aiCap);
          const raw = tier + (v.ai_shift ?? 0) * aiCap;
          const te = erosionInputTier(v, tier, aiCap, 0.25);
          expect(te, `${v.id} OC${tier} cap ${aiCap}`).toBeCloseTo(raw <= 5 ? t : t + 0.25 * (raw - 5), 12);
          expect(erosionInputTier(v, tier, aiCap, 0), v.id).toBe(t);
        }
    }
    // The lab's own model is scored on its AC band: no excess.
    for (const v of model.vectors.filter((x) => x.source === "authored")) expect(erosionInputTier(v, 5, 1, 1)).toBe(effectiveTier(v, 5, 1));
  });

  it("raises OC5 a little and leaves the lower tiers alone while AI is at or below the scale's top", () => {
    const off = score(0, 2030);
    const on = score(undefined, 2030);
    for (let i = 0; i < 4; i++) expect(on.tiers[i].p, `OC${i + 1}`).toBe(off.tiers[i].p);
    expect(on.tiers[4].p).toBeGreaterThan(off.tiers[4].p);
    expect(on.tiers[4].p - off.tiers[4].p).toBeLessThan(0.02);
    // Before AI arrives there is no lift to share.
    expect(score(undefined, 2024).tiers[4].p).toBe(score(0, 2024).tiers[4].p);
  });

  it("is monotone in the share", () => {
    let prev = -Infinity;
    for (let s = 0; s <= 1.0001; s += 0.125) {
      const p = score(s, 2035).tiers[4].p;
      expect(p).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = p;
    }
  });
});

describe("reach_by_entry", () => {
  // A small deterministic PRNG, so the random cases are the same every run.
  const prng = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const vec = (id: string, stage: Stage, skipped: Stage[] = []) =>
    ({ id, stage, stages_skipped: skipped }) as unknown as AttackVector;
  const withoutReachPairing = (a: Approach): Approach => {
    const { reach_by_entry: _r, ...rest } = a;
    void _r;
    return rest;
  };
  const evalFrom = (p: Record<string, number>) => (id: string) => (id in p ? ({ p: p[id] } as never) : undefined);

  /** A random toy approach: 1–4 entries (some skip reach or the exit), 0–3
   * reach steps (some skip the exit), 0–3 exits, random exit pairings. Skips
   * are the kinds the shipped data uses: an entry skips reach or exit, a reach
   * step skips the exit. */
  function toy(rand: () => number) {
    const n = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    const entries = Array.from({ length: n(1, 4) }, (_, i) => `E${i}`);
    const reach = Array.from({ length: n(0, 3) }, (_, i) => `R${i}`);
    const exits = Array.from({ length: n(0, 3) }, (_, i) => `X${i}`);
    const skip = (): Stage[] => (rand() < 0.2 ? ["reach"] : rand() < 0.15 ? ["exfil"] : []);
    const vectors = new Map<string, AttackVector>([
      ...entries.map((id) => [id, vec(id, "entry", skip())] as const),
      ...reach.map((id) => [id, vec(id, "reach", rand() < 0.2 ? ["exfil"] : [])] as const),
      ...exits.map((id) => [id, vec(id, "exfil")] as const),
    ]);
    const p = Object.fromEntries([...vectors.keys()].map((id) => [id, rand()]));
    // A pairing lists at least one vector: an empty list is a data error
    // (data-integrity.test.ts), not a case either evaluator is built for.
    const pick = (list: string[]) => {
      const some = list.filter(() => rand() < 0.6);
      return some.length ? some : list.slice(0, 1);
    };
    const exitPairs = exits.length && rand() < 0.5 ? Object.fromEntries(entries.filter(() => rand() < 0.5).map((e) => [e, pick(exits)])) : undefined;
    const approach: Approach = {
      id: "t",
      name: "t",
      adversary: "human",
      headline: true,
      stages: { entry: entries, reach, exfil: exits },
      ...(exitPairs ? { exits_by_entry: exitPairs } : {}),
      notes: "",
    };
    const reachPairs = reach.length ? Object.fromEntries(entries.filter(() => rand() < 0.6).map((e) => [e, pick(reach)])) : {};
    return { approach, vectors, p, reachPairs };
  }

  it("with no reach pairing, the enumerating evaluator gives exactly the anchor evaluator's result", () => {
    const rand = prng(20261130);
    for (let i = 0; i < 2000; i++) {
      const { approach, vectors, p } = toy(rand);
      const evalV = evalFrom(p);
      const anchor = evaluateApproach(approach, evalV, vectors);
      // `reach_by_entry: {}` routes to the enumerating evaluator with nothing restricted.
      const paired = evaluateApproach({ ...approach, reach_by_entry: {} }, evalV, vectors);
      expect(paired.p, `case ${i}`).toBeCloseTo(anchor.p, 12);
    }
  });

  it("...and on the shipped approaches, over random vector probabilities", () => {
    const model = loadModel();
    const vectors = new Map(model.vectors.map((v) => [v.id, v]));
    const rand = prng(7);
    for (const a of model.approaches.filter((x) => x.stages.entry.length > 0)) {
      const plain = withoutReachPairing(a);
      for (let i = 0; i < 300; i++) {
        const evalV = evalFrom(Object.fromEntries(model.vectors.map((v) => [v.id, rand()])));
        const anchor = evaluateApproach(plain, evalV, vectors).p;
        expect(evaluateApproach({ ...plain, reach_by_entry: {} }, evalV, vectors).p, `${a.id} case ${i}`).toBeCloseTo(anchor, 12);
      }
    }
  });

  it("a paired entry may only use its listed reach steps; the path is the best valid one", () => {
    const vectors = new Map([vec("E1", "entry"), vec("E2", "entry"), vec("R1", "reach"), vec("R2", "reach"), vec("X1", "exfil")].map((x) => [x.id, x]));
    const evalV = evalFrom({ E1: 0.9, E2: 0.4, R1: 0.2, R2: 0.8, X1: 1.0 });
    const approach: Approach = {
      id: "t",
      name: "t",
      adversary: "human",
      headline: true,
      stages: { entry: ["E1", "E2"], reach: ["R1", "R2"], exfil: ["X1"] },
      notes: "",
    };
    expect(evaluateApproach(approach, evalV, vectors).p).toBeCloseTo(0.9 * 0.8, 12);
    // E1 may only read through R1: 0.9 × 0.2 = 0.18; E2 (unlisted) through R2: 0.4 × 0.8 = 0.32.
    const r = evaluateApproach({ ...approach, reach_by_entry: { E1: ["R1"] } }, evalV, vectors);
    expect(r.p).toBeCloseTo(0.32, 12);
    expect(r.path.map((s) => s.vectorId)).toEqual(["E2", "R2", "X1"]);
  });

  it("reach pairing never makes an approach easier (random toys)", () => {
    const rand = prng(42);
    for (let i = 0; i < 2000; i++) {
      const { approach, vectors, p, reachPairs } = toy(rand);
      const evalV = evalFrom(p);
      const free = evaluateApproach(approach, evalV, vectors).p;
      const paired = evaluateApproach({ ...approach, reach_by_entry: reachPairs }, evalV, vectors).p;
      expect(paired, `case ${i}`).toBeLessThanOrEqual(free + 1e-12);
    }
  });

  it("reach pairing never makes the shipped physical approach easier, at any tier, in any world", () => {
    const blocks = loadBlocks();
    const model = loadModel();
    const unpaired = { ...model, approaches: model.approaches.map((a) => (a.id === "physical" ? withoutReachPairing(a) : a)) };
    const physicalP = (m: typeof model, states: ReturnType<typeof allAt>, sliders: typeof APP_SLIDERS, year: number, oc: number) =>
      scorePosture({ blocks, model: m, blockStates: states, year, sliders, adversaryOc: oc, modelServedExternally: false }).approaches.find(
        (a) => a.id === "physical"
      )!.p;
    for (const states of [allAt(blocks, "not_started"), allAt(blocks, "deployed"), allAt(blocks, "mature")])
      for (const sliders of [{ ...APP_SLIDERS, budget_millions: 1e6 }, FAVOURABLE_SLIDERS])
        for (const year of [2026, 2030, 2035])
          for (const oc of [1, 3, 5]) {
            expect(physicalP(model, states, sliders, year, oc)).toBeLessThanOrEqual(physicalP(unpaired, states, sliders, year, oc) + 1e-12);
          }
  });

  it("the shipped physical approach: forcible entries read seized or held hardware; the break-in has to get away", () => {
    const physical = loadModel().approaches.find((a) => a.id === "physical")!;
    expect(physical.reach_by_entry).toEqual({ "V-PHYS-6": ["V-X-2", "V-PHYS-5S"], "V-PHYS-7": ["V-X-2", "V-PHYS-5S"] });
    expect(physical.exits_by_entry).toEqual({ "V-PHYS-1": ["V-X-4", "V-X-3"], "V-PHYS-4": ["V-X-4", "V-X-3"], "V-PHYS-6": ["V-X-6"] });
    // Every pairing names the approach's own stage members.
    for (const [e, rs] of Object.entries(physical.reach_by_entry!)) {
      expect(physical.stages.entry).toContain(e);
      for (const r of rs) expect(physical.stages.reach).toContain(r);
    }
  });
});
