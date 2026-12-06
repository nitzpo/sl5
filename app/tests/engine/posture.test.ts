import { describe, it, expect } from "vitest";
import {
  counterRelevance,
  scorePosture,
  scoreTiers,
  targetSl,
  threatRelevance,
  type PostureInput,
} from "../../src/engine";
import { deriveScore } from "../../src/store/derived";
import { RACE_YEARS, slOverYears } from "../../src/model/race";
import { recommendInvestments } from "../../src/utils/ciso-recommendations";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates } from "../../src/timelapse/compute-script-state";
import type { BlockState } from "../../src/engine/types";
import { DEFAULT_SLIDERS } from "../../src/store/simulation";
import { allAt, APP_SLIDERS, loadBlocks, loadModel } from "../load-data";
import { gapLinkOverrides, OPERATOR_MANIPULATION_GAP, type EngineOverrides } from "../../src/engine/overrides";

const blocks = loadBlocks();
const model = loadModel();

/** Reactive CISO at 2030, made deliberately awkward: a budget that can't pay for
 * the whole plan, and a block deployed without its prerequisite, so the budget
 * cap, the dependency cap and the slider multipliers all bite. */
function awkwardPosture(): PostureInput {
  const script = SCRIPTS.find((s) => s.id === "reactive-ciso")!;
  const blockStates: Record<string, BlockState> = {
    ...computeScriptBlockStates(script, 2030, blocks),
    "HW-07": "deployed", // requires HW-01, which nobody bought
  };
  return {
    blocks,
    model,
    blockStates,
    // HW-07 first, so it is funded — and then capped by its missing prerequisite.
    advanceOrder: ["HW-07", ...(script.deployments ?? []).map((d) => d.blockId)],
    year: 2030,
    sliders: { ...APP_SLIDERS, ...script.sliderOverrides, budget_millions: 600 },
    adversaryOc: 4,
    modelServedExternally: true,
  };
}

describe("one source of truth for derived numbers", () => {
  const input = awkwardPosture();
  const reference = scorePosture(input);

  it("the reference posture really is non-trivial", () => {
    expect(reference.budgetExceededIds.size).toBeGreaterThan(0);
    expect(reference.dependencyUnmetIds.has("HW-07")).toBe(true);
    expect(reference.programCompleteness).toBeGreaterThan(1.2);
    expect(reference.campaign).toBeGreaterThan(0.05);
  });

  it("the test helpers use the store's own default sliders", () => {
    expect(APP_SLIDERS).toEqual(DEFAULT_SLIDERS);
  });

  it("the rail, the race strip and the next-defense ranking agree exactly", () => {
    // Before the shared pipeline the v1 panels read 2.02 / 2.12 / 2.46 for
    // Reactive 2030. Every v2 readout goes through the same `scorePosture`.
    const rail = deriveScore({
      ...input,
      threatModel: model,
      advanceOrder: input.advanceOrder!,
    });
    const { year: _year, ...rest } = input;
    void _year;
    const strip = slOverYears(rest);
    const idx = RACE_YEARS.indexOf(2030);
    expect(idx).toBeGreaterThanOrEqual(0);
    const ranked = recommendInvestments(input).baseline;

    for (const [name, score] of [
      ["rail", rail],
      ["next-defense ranking", ranked],
    ] as const) {
      expect(score.sl, `${name} SL`).toEqual(reference.sl);
      expect(score.tiers, `${name} tiers`).toEqual(reference.tiers);
      expect(score.approaches, `${name} approaches`).toEqual(reference.approaches);
      expect(score.rogueAi, `${name} rogue-AI meter`).toEqual(reference.rogueAi);
      expect(score.scenarios, `${name} scenarios`).toEqual(reference.scenarios);
    }
    expect(strip[idx].value, "race strip SL at 2030").toBe(reference.sl.value);
    expect(strip[idx].level).toBe(reference.sl.level);
    expect(rail.categoryScores).toEqual(reference.categoryScores);
    expect(rail.effectiveStates).toEqual(reference.effectiveStates);
    expect(rail.blockRelevance).toEqual(reference.blockRelevance);
  });

  it("reports the campaign at the adversary tier, and no chain-era fields", () => {
    expect(reference.campaign).toBe(reference.tiers[3].p);
    for (const gone of ["overallSl", "breachProbabilities", "residualFloors", "bestChain", "breach"]) {
      expect(reference, gone).not.toHaveProperty(gone);
    }
  });

  it("keeps a deprecated aiInsider alias for pre-D32 callers (the SL5Con deck): overall rogue-AI, not an SL gate", () => {
    expect(reference.aiInsider.p).toBe(reference.rogueAi.overall);
    expect(reference.aiInsider.pathP).toBe(reference.rogueAi.p);
    expect(reference.aiInsider.propensity).toBe(reference.rogueAi.misalignment);
  });

  it("scores completeness over every block that counters something, weighting strong counters fully", () => {
    const full = threatRelevance(blocks);
    expect(full).toEqual(counterRelevance(blocks));
    expect(full.size).toBe(blocks.length);
    expect([...full.values()].some((w) => w < 1)).toBe(true);
    // Memoized on identity, so the hot path doesn't rebuild it.
    expect(threatRelevance(blocks)).toBe(full);
  });

  it("the race strip holds the posture fixed and moves only the clock", () => {
    const { year: _year, ...rest } = input;
    void _year;
    const strip = slOverYears(rest);
    for (const sample of strip.filter((_, i) => i % 3 === 0)) {
      const direct = scorePosture({ ...input, year: sample.year });
      expect(sample.value).toBe(direct.sl.value);
      expect(sample.marginal).toBe(direct.sl.marginal);
    }
  });
});

describe("scenarios", () => {
  it("is zero for a scenario held inert by its precondition", () => {
    const score = scorePosture({
      blocks,
      model,
      blockStates: allAt(blocks, "not_started"),
      year: 2030,
      sliders: APP_SLIDERS,
      adversaryOc: 5,
      modelServedExternally: false,
    });
    const api = model.scenarios.find((s) => s.requires_external_serving)!;
    expect(score.scenarios[api.id]).toBe(0);
  });
});

describe("target SL", () => {
  it("is the adversary tier — SL-n is meant to stop OC-n — whatever the risk tolerance", () => {
    expect([1, 2, 3, 4, 5].map(targetSl)).toEqual([1, 2, 3, 4, 5]);
    expect(targetSl(0)).toBe(1);
    expect(targetSl(6)).toBe(5);
  });
});

describe("scoreTiers: the tiers and the rogue-AI meter alone", () => {
  // The threat-first story order (`timelapse/plan.ts`) runs the engine on
  // hundreds of candidate postures through `scoreTiers`. It must read exactly
  // what `scorePosture` reads, overrides included, or a plan could chase a
  // number the rail never shows.
  const OVERRIDES: { label: string; o?: EngineOverrides }[] = [
    { label: "as shipped" },
    { label: "gaps", o: { linkOverrides: gapLinkOverrides({ "V-X-5": "open", "V-ML-5": "research", [OPERATOR_MANIPULATION_GAP]: "open" }) } },
    { label: "constants", o: { strongMultiplier: 0.2, ladder: [0.7, 0.85, 0.95], detectionBlocks: { "DET-01": 0.6 }, defenderAiShare: 0.3 } },
    { label: "vectors", o: { vectorAiShift: { "V-ML-5": 1 }, structuralExitP: { "V-X-1": 0.5, "V-X-3": 0.5 } } },
    { label: "serving trigger", o: { servingTrigger: { kind: "year", year: 2028 }, aiAfterTopRate: 0 } },
  ];
  const postures: { label: string; input: Omit<PostureInput, "year"> }[] = [
    { label: "awkward", input: awkwardPosture() },
    { label: "everything deployed", input: { blocks, model, blockStates: allAt(blocks, "deployed"), year: 2030, sliders: APP_SLIDERS, adversaryOc: 4, modelServedExternally: true } },
  ];

  for (const { label, input } of postures) {
    for (const { label: ol, o } of OVERRIDES) {
      it(`matches scorePosture number for number (${label}, ${ol})`, () => {
        for (const year of [2026, 2030, 2035]) {
          for (const served of [true, false]) {
            const full = { ...input, year, modelServedExternally: served, overrides: o };
            const ref = scorePosture({ ...full, adversaryOc: 3 });
            const fast = scoreTiers(full);
            const at = `${year} ${served ? "served" : "internal"}`;
            expect(fast.tiers.map((t) => t.p), at).toEqual(ref.tiers.map((t) => t.p));
            expect(fast.rogueAi.p, at).toBe(ref.rogueAi.p);
            expect(fast.rogueAi.overall, at).toBe(ref.rogueAi.overall);
            expect(fast.rogueAi.acBand, at).toBe(ref.rogueAi.acBand);
            expect(fast.rogueAi.path.map((s) => s.vectorId), at).toEqual(ref.rogueAi.path.map((s) => s.vectorId));
            expect(fast.catalogue, at).toBe(ref.catalogue);
            // The approaches at a tier and their easiest paths are the ones the
            // rail shows for that tier.
            const tier3 = fast.tiers[2];
            const human = ref.approaches.filter((a) => a.adversary === "human");
            expect(tier3.approaches.map((a) => [a.approachId, a.active, a.p]), at).toEqual(human.map((a) => [a.id, a.active, a.p]));
            expect(tier3.approaches.map((a) => a.path.map((s) => s.vectorId)), at).toEqual(human.map((a) => a.path.map((s) => s.vectorId)));
          }
        }
      });
    }
  }

  it("a memo shared across calls changes no number, whatever changes between them", () => {
    // The planner keeps vector evaluations across hundreds of near-identical
    // postures (`VectorMemo`). Here one memo sees postures a block apart, other
    // years, another partnership, other what-ifs and both servings, in a
    // shuffled order, and every result must equal a fresh scorePosture.
    const memo = new Map();
    const base = awkwardPosture();
    const ids = ["PHY-08", "AI-04", "NET-01", "HW-01", "HW-07", "PER-03", "DET-01", "SRV-01"];
    const cases: { label: string; input: Omit<PostureInput, "adversaryOc"> }[] = [];
    for (const [i, id] of ids.entries()) {
      const o = OVERRIDES[i % OVERRIDES.length].o;
      cases.push({
        label: `${id} ${OVERRIDES[i % OVERRIDES.length].label}`,
        input: {
          ...base,
          blockStates: { ...base.blockStates, [id]: "deployed" },
          year: [2026, 2030, 2035][i % 3],
          sliders: { ...base.sliders, gov_cooperation: i % 2 ? 0.9 : 0.5 },
          modelServedExternally: i % 4 !== 3,
          overrides: o,
        },
      });
    }
    for (const round of [0, 1]) {
      for (const c of round ? [...cases].reverse() : cases) {
        const fast = scoreTiers(c.input, [1, 2, 3, 4, 5], memo);
        const ref = scorePosture({ ...c.input, adversaryOc: 4 });
        expect(fast.tiers.map((t) => t.p), c.label).toEqual(ref.tiers.map((t) => t.p));
        expect(fast.rogueAi.p, c.label).toBe(ref.rogueAi.p);
        expect(fast.rogueAi.overall, c.label).toBe(ref.rogueAi.overall);
      }
    }
    expect(memo.size).toBeGreaterThan(0);
  });

  it("evaluates only the tiers asked for, in that order", () => {
    const input = { ...awkwardPosture() };
    const all = scoreTiers(input);
    const some = scoreTiers(input, [4, 2]);
    expect(some.tiers.map((t) => t.tier)).toEqual([4, 2]);
    expect(some.tiers.map((t) => t.p)).toEqual([all.tiers[3].p, all.tiers[1].p]);
  });
});
