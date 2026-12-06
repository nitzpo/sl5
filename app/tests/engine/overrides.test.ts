// Engine overrides (engine/overrides.ts): the SL5Con deck reruns v2 on the
// room's votes by passing what-ifs per call, instead of patching the source.
// With no overrides — or an empty object, or every field at its default — the
// engine must be exactly what it was; with one, the change must reach the
// number it is meant to move.
import { describe, it, expect } from "vitest";
import { scorePosture, type PostureInput } from "../../src/engine/posture";
import {
  applyLinkOverrides,
  GAP_HOSTS,
  GAP_METER,
  gapLinkOverrides,
  OPERATOR_MANIPULATION_GAP,
  type EngineOverrides,
  type GapId,
  type GapState,
} from "../../src/engine/overrides";
import { ownModelVectorIds } from "../../src/model/rogue-ai";
import {
  DEFENDER_AI_SHARE,
  DESIGN_TIER_RELIEF,
  DETECTION_AI_EROSION,
  DETECTION_BLOCKS,
  GOVERNMENT_RELIEF,
  LADDER,
  SCORE_TO_P,
  STRONG_MULTIPLIER,
} from "../../src/engine/vector-model";
import { baselineStates } from "../../src/engine/baseline";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../../src/timelapse/compute-script-state";
import { planCapacity, scheduleOptionsFor, storyDeployments, storySchedule, storySliderOverrides } from "../../src/timelapse/plan";
import { SERVING_NEVER, servedInYear, servingTriggerYear, type ServingTrigger } from "../../src/engine/serving";
import {
  DECISION_DEADLINE_YEAR,
  DEFAULT_BUILD_PACE,
  computeDecisionWindows,
  schedulableDeployMonths,
} from "../../src/utils/decision-windows";
import {
  RACE_YEARS,
  heldFromYear,
  storySlOutcome,
  storySlSeries,
  storyYears,
  type SlSample,
} from "../../src/model/race";
import { TIMELINE_END, TIMELINE_START } from "../../src/utils/timeline";
import type { BlockState, Sliders } from "../../src/engine/types";
import type { TimeLapseScript } from "../../src/timelapse/types";
import { allAt, APP_SLIDERS, FAVOURABLE_SLIDERS, loadBlocks, loadModel, NEUTRAL_SLIDERS } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const script = (id: string) => SCRIPTS.find((s) => s.id === id)!;
/** The schedule options a story plays with in the app's opening world, the
 * scoring world included (a threat-ordered plan reads it), with `o` on top. */
const playOptions = (s: TimeLapseScript, o?: EngineOverrides, over: Partial<Sliders> = {}, servingTrigger?: ServingTrigger) =>
  scheduleOptionsFor({ ...APP_SLIDERS, ...storySliderOverrides(s, blocks), ...over }, o, { model, servingTrigger: o?.servingTrigger ?? servingTrigger });

/** Every field at its shipped value. */
const AT_DEFAULTS: EngineOverrides = {
  strongMultiplier: STRONG_MULTIPLIER,
  ladder: [...LADDER],
  detectionBlocks: { ...DETECTION_BLOCKS },
  detectionAiErosion: DETECTION_AI_EROSION,
  defenderAiShare: DEFENDER_AI_SHARE,
  designTierRelief: DESIGN_TIER_RELIEF,
  governmentRelief: GOVERNMENT_RELIEF,
  scoreToP: { ...SCORE_TO_P },
  linkOverrides: [],
  leadTimeMonths: {},
  buildPace: DEFAULT_BUILD_PACE,
  servingTrigger: SERVING_NEVER,
  structuralExitP: { "V-X-1": 1, "V-X-3": 1, "V-X-4": 1 },
  waveCapacityScale: 1,
};

/** A pseudo-random mix of states, the same every run. */
function mixed(): Record<string, BlockState> {
  const states: BlockState[] = ["not_started", "investing", "implementing", "deployed", "mature"];
  let seed = 11;
  return Object.fromEntries(
    blocks.map((b) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return [b.id, states[Math.floor((seed / 2147483648) * 5)]];
    })
  );
}

function cases(): { label: string; input: PostureInput }[] {
  const worlds: [string, Sliders, boolean][] = [
    ["app, served", { ...APP_SLIDERS, budget_millions: 1e6 }, true],
    ["neutral, not served", NEUTRAL_SLIDERS, false],
    ["favourable, served", FAVOURABLE_SLIDERS, true],
    ["strict bar, fast AI", { ...APP_SLIDERS, sl_bar: 0.1, ai_timeline: 1, budget_millions: 3000 }, true],
  ];
  const out: { label: string; input: PostureInput }[] = [];
  for (const [w, sliders, served] of worlds) {
    for (const year of [2024, 2026.5, 2030, TIMELINE_END]) {
      const postures: [string, Record<string, BlockState>, string[] | undefined][] = [
        ["baseline", baselineStates(blocks, year), undefined],
        ["all mature", allAt(blocks, "mature"), undefined],
        ["mixed", mixed(), blocks.map((b) => b.id).reverse()],
        ["Crash Program", computeScriptBlockStates(script("crash-program"), year, blocks, playOptions(script("crash-program"))), scriptAdvanceOrder(script("crash-program"), blocks, playOptions(script("crash-program")))],
      ];
      for (const [p, blockStates, advanceOrder] of postures) {
        out.push({
          label: `${w} / ${year} / ${p}`,
          input: { blocks, model, blockStates, advanceOrder, year, sliders, adversaryOc: 4, modelServedExternally: served },
        });
      }
    }
  }
  return out;
}

describe("without overrides the engine is exactly as shipped", () => {
  it("an empty overrides object, or every field at its default, changes no number", () => {
    for (const { label, input } of cases()) {
      const shipped = scorePosture(input);
      expect(scorePosture({ ...input, overrides: {} }), label).toEqual(shipped);
      expect(scorePosture({ ...input, overrides: AT_DEFAULTS }), label).toEqual(shipped);
    }
  });

  it("an empty overrides object leaves the story schedules alone", () => {
    // A threat-ordered plan is planned again for `{}` (another cache key) and
    // must come out the same.
    for (const s of SCRIPTS.filter((x) => x.type === "scripted")) {
      for (const year of [2025, 2028.5, TIMELINE_END]) {
        expect(computeScriptBlockStates(s, year, blocks, playOptions(s, {})), s.id).toEqual(computeScriptBlockStates(s, year, blocks, playOptions(s)));
        expect(computeScriptBlockStates(s, year, blocks, playOptions(s, AT_DEFAULTS)), s.id).toEqual(computeScriptBlockStates(s, year, blocks, playOptions(s)));
      }
    }
  });
});

describe("each override reaches the number it is meant to move", () => {
  const full = (overrides: EngineOverrides | undefined, sliders: Sliders = { ...APP_SLIDERS, budget_millions: 1e6 }, year = 2030) =>
    scorePosture({ blocks, model, blockStates: allAt(blocks, "mature"), year, sliders, adversaryOc: 5, modelServedExternally: true, overrides });
  const shipped = full(undefined);
  const oc5 = (o: EngineOverrides) => full(o).tiers[4].p;

  it("strongMultiplier and the ladder: stronger counters, lower success", () => {
    expect(oc5({ strongMultiplier: 0.1 })).toBeLessThan(shipped.tiers[4].p);
    expect(oc5({ strongMultiplier: 0.6 })).toBeGreaterThan(shipped.tiers[4].p);
    expect(oc5({ ladder: [0.6, 0.7, 0.8] })).toBeLessThan(shipped.tiers[4].p);
    expect(oc5({ ladder: [1, 1, 1] })).toBeGreaterThan(shipped.tiers[4].p);
  });

  it("detection weights merge per block, and the AI erosion of q is its own knob", () => {
    expect(full({ detectionBlocks: { "DET-01": 0, "DEC-01": 0 } }).detection.q).toBe(0);
    // DEC-01 alone keeps its share of q.
    const decOnly = full({ detectionBlocks: { "DET-01": 0 } }).detection.q;
    expect(decOnly).toBeGreaterThan(0);
    expect(decOnly).toBeLessThan(shipped.detection.q);
    expect(full({ detectionBlocks: { "DET-01": 0.8 } }).detection.q).toBeGreaterThan(shipped.detection.q);
    // With no AI erosion, q at full AI capability is the plain weighted sum.
    expect(full({ detectionAiErosion: 0 }).detection.q).toBeCloseTo(DETECTION_BLOCKS["DET-01"] + DETECTION_BLOCKS["DEC-01"], 12);
    expect(oc5({ detectionAiErosion: 0 })).toBeLessThan(shipped.tiers[4].p);
  });

  it("defenderAiShare and designTierRelief: less of either, more success", () => {
    expect(oc5({ defenderAiShare: 0 })).toBeGreaterThan(shipped.tiers[4].p);
    expect(full({ defenderAiShare: 0 }).detection.q).toBeLessThan(shipped.detection.q);
    expect(oc5({ defenderAiShare: 1 })).toBeLessThan(shipped.tiers[4].p);
    expect(oc5({ designTierRelief: 0 })).toBeGreaterThan(shipped.tiers[4].p);
    expect(full({ designTierRelief: 0 }).rogueAi.p).toBeGreaterThan(shipped.rogueAi.p);
  });

  it("has no residual floor to override (deleted, D32)", () => {
    // A stale field from an old deck build is ignored, not applied.
    const stale = { residualFloorShare: 0.2 } as unknown as EngineOverrides;
    expect(full(stale)).toEqual(shipped);
  });

  it("governmentRelief scales what full cooperation takes off a government-dependent vector", () => {
    const fav = (o?: EngineOverrides) => full(o, FAVOURABLE_SLIDERS).tiers[4].p;
    expect(fav({ governmentRelief: 0 })).toBeGreaterThan(fav());
    expect(fav({ governmentRelief: 0.9 })).toBeLessThanOrEqual(fav());
  });

  it("scoreToP merges over RAND's bins", () => {
    const bare = (overrides?: EngineOverrides) =>
      scorePosture({ blocks, model, blockStates: allAt(blocks, "not_started"), year: 2030, sliders: { ...APP_SLIDERS, budget_millions: 1e6 }, adversaryOc: 5, modelServedExternally: true, overrides });
    const undefended = bare();
    expect(bare({ scoreToP: { 5: 0.99 } }).tiers[4].p).toBeGreaterThan(undefended.tiers[4].p);
    // Only the 5 changed: an OC1 attacker in 2024, with no AI lift, against an
    // undefended lab is unmoved.
    const oc1 = (overrides?: EngineOverrides) =>
      scorePosture({ blocks, model, blockStates: allAt(blocks, "not_started"), year: 2024, sliders: { ...APP_SLIDERS, budget_millions: 1e6 }, adversaryOc: 1, modelServedExternally: false, overrides }).tiers[0].p;
    expect(oc1({ scoreToP: { 5: 0.99 } })).toBe(oc1());
  });

  it("the bar is the sl_bar slider, not an override", () => {
    const strict = full(undefined, { ...APP_SLIDERS, budget_millions: 1e6, sl_bar: 0.1 });
    expect(strict.sl.bar).toBe(0.1);
    expect(strict.sl.value).toBeLessThan(shipped.sl.value);
  });
});

describe("link overrides edit the vector map", () => {
  const input = (overrides?: EngineOverrides): PostureInput => ({
    blocks,
    model,
    blockStates: allAt(blocks, "mature"),
    year: 2030,
    sliders: { ...APP_SLIDERS, budget_millions: 1e6 },
    adversaryOc: 5,
    modelServedExternally: true,
    overrides,
  });
  const physical = (o?: EngineOverrides) => scorePosture(input(o)).approaches.find((a) => a.id === "physical")!.p;

  it("“none” removes a link, “strong” adds or upgrades one, and the result is scored", () => {
    const removed = scorePosture(input({ linkOverrides: [{ blockId: "PHY-04", vectorId: "V-PHYS-6", strength: "none" }] }));
    expect(removed.blockRelevance["PHY-04"].vectors.map((v) => v.vectorId)).not.toContain("V-PHYS-6");
    expect(removed.approaches.find((a) => a.id === "physical")!.p).toBeGreaterThan(physical());

    // Added on the armed break-in's entry, which the physical path runs
    // through. (Until Dec 2026 this upgraded HW-04 on V-PHYS-5; since C1 the
    // armed path reads hardware in hand, V-X-2, and leaves by V-X-6, so
    // V-PHYS-5 is no longer on it and the upgrade moved nothing.)
    const added = scorePosture(input({ linkOverrides: [{ blockId: "PHY-10", vectorId: "V-PHYS-6", strength: "strong" }] }));
    expect(added.blockRelevance["PHY-10"].vectors.find((v) => v.vectorId === "V-PHYS-6")?.strength).toBe("strong");
    expect(added.approaches.find((a) => a.id === "physical")!.p).toBeLessThan(physical());
  });

  it("never mutates the catalogue it is given, and returns the same edit for the same overrides", () => {
    const before = JSON.stringify(blocks);
    const links = [{ blockId: "HW-05", vectorId: "V-PHYS-5", strength: "strong" as const }];
    const a = applyLinkOverrides(blocks, links);
    expect(JSON.stringify(blocks)).toBe(before);
    expect(applyLinkOverrides(blocks, links)).toBe(a);
    expect(applyLinkOverrides(blocks, [])).toBe(blocks);
    expect(applyLinkOverrides(blocks, undefined)).toBe(blocks);
  });

  it("an override states the link outright: the government condition and the type override carry as said", () => {
    const [per03] = applyLinkOverrides(blocks, [{ blockId: "PER-03", vectorId: "V-HUM-1", strength: "strong" }]).filter((b) => b.id === "PER-03");
    const link = per03.counters.find((c) => c.vector_id === "V-HUM-1")!;
    expect(link.strength).toBe("strong");
    expect(link.strong_needs_government).toBeUndefined();
    // HW-05's link on V-PHYS-5 is scored as probabilistic; that carries unless a type is given.
    const keep = applyLinkOverrides(blocks, [{ blockId: "HW-05", vectorId: "V-PHYS-5", strength: "strong" }]).find((b) => b.id === "HW-05")!;
    expect(keep.counters.find((c) => c.vector_id === "V-PHYS-5")!.type_override).toBe("probabilistic");
    const hard = applyLinkOverrides(blocks, [{ blockId: "HW-05", vectorId: "V-PHYS-5", strength: "strong", type: "hard_stop" }]).find((b) => b.id === "HW-05")!;
    expect(hard.counters.find((c) => c.vector_id === "V-PHYS-5")!.type_override).toBe("hard_stop");
  });

  it("a typo fails loudly instead of leaving the engine as shipped", () => {
    expect(() => scorePosture(input({ linkOverrides: [{ blockId: "HW-99", vectorId: "V-PHYS-5", strength: "strong" }] }))).toThrow(/HW-99/);
    expect(() => scorePosture(input({ linkOverrides: [{ blockId: "HW-05", vectorId: "V-PHYS-55", strength: "strong" }] }))).toThrow(/V-PHYS-55/);
  });
});

describe("the four gap presets (a talk tool)", () => {
  const sl = (o?: EngineOverrides) =>
    scorePosture({
      blocks,
      model,
      blockStates: allAt(blocks, "mature"),
      year: 2030,
      sliders: { ...APP_SLIDERS, budget_millions: 1e6 },
      adversaryOc: 5,
      modelServedExternally: true,
      overrides: o,
    });
  const shipped = sl();
  const gaps = Object.keys(GAP_HOSTS) as GapId[];
  const all = (state: "closed" | "research" | "open") => gapLinkOverrides(Object.fromEntries(gaps.map((g) => [g, state])));

  it("name links that exist in the shipped map", () => {
    for (const g of gaps) {
      for (const h of GAP_HOSTS[g]) {
        const block = blocks.find((b) => b.id === h.blockId);
        expect(block, h.blockId).toBeDefined();
        expect(block!.counters.some((c) => c.vector_id === h.vectorId), `${h.blockId} → ${h.vectorId}`).toBe(true);
      }
    }
  });

  it("reproduce the shipped map in today's states: V-NET-1X, V-X-5 and V-ML-5 closed, the other two at research", () => {
    // V-X-5's host is SRV-02 since A6 (Nov 2026), and V-ML-5's is SRV-03 (Dec
    // 2026), both shipped strong by the user's decision, so the shipped map has
    // those gaps closed.
    const today = gapLinkOverrides({ "V-NET-1X": "closed", "V-PHYS-5": "research", "V-X-5": "closed", "V-ML-5": "closed", "V-SELF": "research", "V-SELF-7": "research" });
    const r = sl({ linkOverrides: today });
    expect(r.tiers).toEqual(shipped.tiers);
    expect(r.sl).toEqual(shipped.sl);
    expect(r.rogueAi).toEqual(shipped.rogueAi);
  });

  it("closing them never hurts and opening them hurts; on the public API the gaps that bind are distillation's and the served exit's", () => {
    // Until Dec 2026 closing them all raised the level. The shipped map now
    // has the three gaps that move the SL closed (V-NET-1X, and V-X-5 and
    // V-ML-5 by the user's decisions on SRV-02 and SRV-03), and the open ones
    // don't touch the SL's path: closing them all moves only the rogue-AI meter.
    const closed = sl({ linkOverrides: all("closed") });
    const open = sl({ linkOverrides: all("open") });
    expect(closed.sl.value).toBeGreaterThanOrEqual(shipped.sl.value);
    expect(open.sl.value).toBeLessThan(shipped.sl.value);
    expect(closed.tiers[4].p).toBeLessThanOrEqual(shipped.tiers[4].p);
    expect(open.tiers[4].p).toBeGreaterThan(shipped.tiers[4].p);
    expect(closed.rogueAi.p).toBeLessThan(shipped.rogueAi.p);
    // Which gaps help now that distillation binds: opening distillation's
    // (no distillation-resistant serving) or the served exit's costs levels;
    // the air-gap bridging gap costs a little.
    const opened = (g: GapId) => sl({ linkOverrides: gapLinkOverrides({ [g]: "open" }) }).sl.value;
    expect(opened("V-ML-5")).toBeLessThan(shipped.sl.value - 1);
    expect(opened("V-X-5")).toBeLessThan(shipped.sl.value - 0.2);
    expect(opened("V-NET-1X")).toBeLessThan(shipped.sl.value);
  });

  it("on the public API distillation is what holds the default world's full catalogue below SL5 (was: the served model's API exit, below SL4)", () => {
    // The finding the talk turns on, as of the 29 Nov batch: in the default
    // world, served, the full catalogue is SL4 and OC5's easiest way in is
    // distillation. Without distillation-resistant serving it is SL2; without
    // the hardened public serving (SRV-02, the served exit) it is SL3. Until
    // Dec 2026 (D28) it was SL3, held by the served exit, and closing that
    // gap lifted it to SL4.
    expect(shipped.sl.level).toBe(4);
    expect(shipped.sl.limitedBy?.approach).toBe("capability_copy");
    expect(sl({ linkOverrides: gapLinkOverrides({ "V-ML-5": "open" }) }).sl.level).toBe(2);
    expect(sl({ linkOverrides: gapLinkOverrides({ "V-X-5": "open" }) }).sl.level).toBe(3);
  });

  it("an unknown gap throws", () => {
    expect(() => gapLinkOverrides({ "V-NOPE": "closed" } as never)).toThrow(/V-NOPE/);
  });
});

describe("the operator-manipulation and distillation presets (the deck's poll rows)", () => {
  const STATES = ["closed", "research", "open"] as const;
  const at = (gap: GapId, state: GapState | undefined, year: number, served = true) =>
    scorePosture({
      blocks,
      model,
      blockStates: allAt(blocks, "mature"),
      year,
      sliders: { ...APP_SLIDERS, budget_millions: 1e6 },
      adversaryOc: 4,
      modelServedExternally: served,
      overrides: state ? { linkOverrides: gapLinkOverrides({ [gap]: state }) } : undefined,
    });

  it("names V-SELF-7, manipulating its operators, hosted by AI-10", () => {
    expect(OPERATOR_MANIPULATION_GAP).toBe("V-SELF-7");
    expect(GAP_HOSTS[OPERATOR_MANIPULATION_GAP]).toEqual([{ vectorId: "V-SELF-7", blockId: "AI-10" }]);
    expect(model.vectors.find((v) => v.id === "V-SELF-7")!.name).toBe("Manipulating its operators");
    expect(blocks.find((b) => b.id === "AI-10")!.counters.find((c) => c.vector_id === "V-SELF-7")!.strength).toBe("partial");
  });

  it("each gap's meter is the one its steps are on: the own model's steps move the rogue-AI meter", () => {
    const own = ownModelVectorIds(model.approaches);
    for (const g of Object.keys(GAP_HOSTS) as GapId[]) {
      const onOwn = GAP_HOSTS[g].map((h) => own.has(h.vectorId));
      expect(new Set(onOwn).size, g).toBe(1);
      expect(GAP_METER[g], g).toBe(onOwn[0] ? "rogueAi" : "sl");
    }
  });

  it("operator manipulation: closed < research < open on the rogue-AI meter once the step binds (AC5, 2030 on)", () => {
    for (const year of [2030, 2032, TIMELINE_END]) {
      const [closed, research, open] = STATES.map((s) => at(OPERATOR_MANIPULATION_GAP, s, year));
      expect(closed.rogueAi.overall, `${year}`).toBeLessThan(research.rogueAi.overall);
      expect(research.rogueAi.overall, `${year}`).toBeLessThan(open.rogueAi.overall);
      expect(closed.rogueAi.p).toBeLessThan(research.rogueAi.p);
      expect(research.rogueAi.p).toBeLessThan(open.rogueAi.p);
      // "research" is the shipped map.
      expect(research.rogueAi).toEqual(at(OPERATOR_MANIPULATION_GAP, undefined, year).rogueAi);
    }
    // Before AC5, unsanctioned workloads (V-SELF-6) bind and the step does not.
    const early = STATES.map((s) => at(OPERATOR_MANIPULATION_GAP, s, 2026).rogueAi.overall);
    expect(early[0]).toBe(early[2]);
  });

  it("operator manipulation never moves the SL, served or not", () => {
    for (const served of [true, false]) {
      for (const year of [2026, 2030, TIMELINE_END]) {
        const shipped = at(OPERATOR_MANIPULATION_GAP, undefined, year, served);
        for (const s of STATES) {
          const r = at(OPERATOR_MANIPULATION_GAP, s, year, served);
          expect(r.sl, `${s} ${year}`).toEqual(shipped.sl);
          expect(r.tiers).toEqual(shipped.tiers);
        }
      }
    }
  });

  it("V-ML-5 (SRV-03): closed > research > open on the SL while served, and nothing once internal", () => {
    expect(GAP_HOSTS["V-ML-5"]).toEqual([{ vectorId: "V-ML-5", blockId: "SRV-03" }]);
    for (const year of [2026, 2028, 2030, 2032, TIMELINE_END]) {
      const [closed, research, open] = STATES.map((s) => at("V-ML-5", s, year));
      expect(closed.sl.value, `${year}`).toBeGreaterThan(research.sl.value);
      expect(research.sl.value, `${year}`).toBeGreaterThan(open.sl.value);
      expect(closed.sl).toEqual(at("V-ML-5", undefined, year).sl); // "closed" is the shipped map
      const internal = STATES.map((s) => at("V-ML-5", s, year, false).sl);
      expect(internal[0]).toEqual(internal[1]);
      expect(internal[1]).toEqual(internal[2]);
    }
  });
});

describe("lead-time overrides shape the schedules", () => {
  const proactive = script("proactive-program");
  const reactive = script("reactive-ciso");
  const phy01 = blocks.find((b) => b.id === "PHY-01")!;
  const { min, max } = phy01.dimensions.time_to_deploy_months;

  it("replace a block's months to deployed in a hand-set schedule, and nothing else", () => {
    // The Reactive CISO starts PHY-01 in 2028; at the default pace it takes
    // 40.5 months, so it is not deployed in mid-2029.
    expect(computeScriptBlockStates(reactive, 2029.5, blocks)["PHY-01"]).toBe("implementing");
    const fast = computeScriptBlockStates(reactive, 2029.5, blocks, { leadTimeMonths: { "PHY-01": 12 } });
    expect(fast["PHY-01"]).toBe("deployed");
    const slow = computeScriptBlockStates(reactive, 2029.5, blocks);
    for (const id of Object.keys(slow)) if (id !== "PHY-01") expect(fast[id], id).toBe(slow[id]);
  });

  it("and in a planned one, where a shorter build frees its place sooner and the queue moves up", () => {
    // In today's order (`order: "tier"`), where the queue is fixed: every
    // programme starts no later. The threat-first order Proactive runs
    // (D34) re-plans on the shorter build, so its order can change.
    const tiered = { ...proactive, plan: { ...proactive.plan!, order: "tier" as const } };
    const start = (o: { leadTimeMonths?: Record<string, number> }) =>
      new Map(storyDeployments(tiered, blocks, playOptions(tiered, o)).map((d) => [d.blockId, d.startYear]));
    const shipped = start({});
    const quick = start({ leadTimeMonths: { "PHY-01": 6 } });
    expect(quick.get("PHY-01")).toBe(shipped.get("PHY-01"));
    for (const [id, year] of shipped) expect(quick.get(id)!, id).toBeLessThanOrEqual(year);
    expect([...shipped].some(([id, year]) => quick.get(id)! < year)).toBe(true);
    // Either way the build itself takes six months.
    const starts = new Map(storyDeployments(proactive, blocks, playOptions(proactive, { leadTimeMonths: { "PHY-01": 6 } })).map((d) => [d.blockId, d.startYear]));
    expect(computeScriptBlockStates(proactive, starts.get("PHY-01")! + 0.5, blocks, playOptions(proactive, { leadTimeMonths: { "PHY-01": 6 } }))["PHY-01"]).toBe("deployed");
  });

  it("and the decision windows, whose default deadline stays 2030", () => {
    expect(DECISION_DEADLINE_YEAR).toBe(2030);
    expect(schedulableDeployMonths(phy01, { "PHY-01": 12 })).toBe(12);
    expect(schedulableDeployMonths(phy01)).toBe(min + DEFAULT_BUILD_PACE * (max - min));
    const none = Object.fromEntries(blocks.map((b) => [b.id, "not_started"]));
    const deadline = (o?: Record<string, number>, buildPace?: number) =>
      computeDecisionWindows(blocks, none, 2024, { horizonYears: 20, leadTimeMonths: o, buildPace }).find((w) => w.block.id === "PHY-01")!.mustStartBy;
    expect(deadline()).toBeCloseTo(DECISION_DEADLINE_YEAR - (min + 0.75 * (max - min)) / 12, 9);
    expect(deadline(undefined, 1)).toBeCloseTo(DECISION_DEADLINE_YEAR - max / 12, 9);
    // The lead-time override wins over the pace.
    expect(deadline({ "PHY-01": 12 }, 1)).toBeCloseTo(DECISION_DEADLINE_YEAR - 1, 9);
  });

  it("buildPace overrides the world's pace, and leadTimeMonths wins over both", () => {
    // No government partnership, so PHY-01's months are the pace's alone (a
    // partnership shortens them too, B2: "a government partnership shortens
    // construction" below).
    const sliders = { ...APP_SLIDERS, ...proactive.sliderOverrides, build_pace: 0, gov_cooperation: 0 };
    expect(scheduleOptionsFor(sliders).buildPace).toBe(0);
    expect(scheduleOptionsFor(sliders, { buildPace: 1 }).buildPace).toBe(1);
    const at = (o: Parameters<typeof scheduleOptionsFor>[1]) => computeScriptBlockStates(proactive, 2029, blocks, scheduleOptionsFor(sliders, o, { model }))["PHY-01"];
    expect(at({})).toBe("mature"); // 18 months at the fast end, from 2026
    expect(at({ buildPace: 1 })).toBe("implementing"); // 48 months at the slow end
    expect(at({ buildPace: 1, leadTimeMonths: { "PHY-01": 18 } })).toBe("mature");
  });

  it("a government partnership shortens construction in a story's schedule, and leadTimeMonths still wins (B2)", () => {
    const crash = script("crash-program");
    const order = ["not_started", "investing", "implementing", "deployed", "mature"];
    const at = (gov: number, o?: Parameters<typeof scheduleOptionsFor>[1]) =>
      computeScriptBlockStates(crash, 2029, blocks, scheduleOptionsFor({ ...APP_SLIDERS, ...storySliderOverrides(crash, blocks), gov_cooperation: gov }, o, { model }))["PHY-01"];
    expect(order.indexOf(at(0.9))).toBeGreaterThan(order.indexOf(at(0)));
    for (let g = 0; g <= 1.0001; g += 0.1) expect(order.indexOf(at(g + 0.1))).toBeGreaterThanOrEqual(order.indexOf(at(g)));
    expect(at(1, { leadTimeMonths: { "PHY-01": 48 } })).toBe(at(0, { leadTimeMonths: { "PHY-01": 48 } }));
  });

  it("are not read by scorePosture, which scores the states a schedule produced", () => {
    const input: PostureInput = {
      blocks,
      model,
      blockStates: computeScriptBlockStates(proactive, 2029, blocks, playOptions(proactive)),
      year: 2029,
      sliders: { ...APP_SLIDERS, ...proactive.sliderOverrides },
      adversaryOc: 4,
      modelServedExternally: true,
    };
    expect(scorePosture({ ...input, overrides: { leadTimeMonths: { "PHY-01": 1 }, buildPace: 0, waveCapacity: 99 } })).toEqual(scorePosture(input));
  });
});

describe("waveCapacityScale: management capacity as a multiple of each story's own", () => {
  const planned = SCRIPTS.filter((s) => s.plan);
  const world = { sliders: APP_SLIDERS };
  const capacityOf = (id: string, o: Parameters<typeof scheduleOptionsFor>[1]) => {
    const s = script(id);
    return storySchedule(s, blocks, playOptions(s, o))!.capacity;
  };

  it("ships Proactive at 12, Crash at 24 and Budget-Constrained at 12", () => {
    expect(Object.fromEntries(planned.map((s) => [s.id, s.plan!.waveCapacity]))).toEqual({
      "proactive-program": 12,
      "crash-program": 24,
      "budget-constrained": 12,
    });
  });

  it("multiplies each story's own capacity, rounded, at least 1", () => {
    expect(capacityOf("proactive-program", { waveCapacityScale: 0.5 })).toBe(6);
    expect(capacityOf("crash-program", { waveCapacityScale: 0.5 })).toBe(12);
    expect(capacityOf("proactive-program", { waveCapacityScale: 20 / 12 })).toBe(20);
    expect(capacityOf("crash-program", { waveCapacityScale: 20 / 12 })).toBe(40);
    expect(capacityOf("proactive-program", { waveCapacityScale: 0.7 })).toBe(8); // 8.4
    expect(capacityOf("crash-program", { waveCapacityScale: 0.7 })).toBe(17); // 16.8
    expect(capacityOf("proactive-program", { waveCapacityScale: 0.01 })).toBe(1);
    expect(capacityOf("crash-program", { waveCapacityScale: 0 })).toBe(1);
    expect(planCapacity({ waveCapacity: 12 })).toBe(12);
    expect(() => planCapacity({ waveCapacity: 12 }, { waveCapacityScale: -1 })).toThrow(/waveCapacityScale/);
  });

  it("loses to an absolute waveCapacity when both are given", () => {
    expect(capacityOf("crash-program", { waveCapacity: 8, waveCapacityScale: 2 })).toBe(8);
    expect(capacityOf("proactive-program", { waveCapacity: 8, waveCapacityScale: 2 })).toBe(8);
  });

  it("at 1 changes nothing, and at 2 is Proactive at 24", () => {
    for (const s of planned) {
      const shipped = storySlOutcome({ blocks, model, storyId: s.id, world });
      expect(storySlOutcome({ blocks, model, storyId: s.id, world, overrides: { waveCapacityScale: 1 } }), s.id).toEqual(shipped);
    }
    const doubled = storySlOutcome({ blocks, model, storyId: "proactive-program", world, overrides: { waveCapacityScale: 2 } });
    const at24 = storySlOutcome({ blocks, model, storyId: "proactive-program", world, overrides: { waveCapacity: 24 } });
    expect(doubled).toEqual(at24);
    // The Crash Program at half its capacity schedules as at 12.
    const halved = storySlOutcome({ blocks, model, storyId: "crash-program", world, overrides: { waveCapacityScale: 0.5 } });
    expect(halved).toEqual(storySlOutcome({ blocks, model, storyId: "crash-program", world, overrides: { waveCapacity: 12 } }));
    // A hand-set story has no capacity to scale.
    const reactive = storySlOutcome({ blocks, model, storyId: "reactive-ciso", world });
    expect(storySlOutcome({ blocks, model, storyId: "reactive-ciso", world, overrides: { waveCapacityScale: 3 } })).toEqual(reactive);
  });

  it("is not read by scorePosture", () => {
    const input: PostureInput = {
      blocks,
      model,
      blockStates: allAt(blocks, "deployed"),
      year: 2029,
      sliders: APP_SLIDERS,
      adversaryOc: 4,
      modelServedExternally: true,
    };
    expect(scorePosture({ ...input, overrides: { waveCapacityScale: 3 } })).toEqual(scorePosture(input));
  });
});

describe("the serving trigger, as an override", () => {
  const input: PostureInput = {
    blocks,
    model,
    blockStates: allAt(blocks, "mature"),
    year: 2030,
    sliders: { ...APP_SLIDERS, budget_millions: 1e6 },
    adversaryOc: 4,
    modelServedExternally: true,
  };
  const served = (o?: EngineOverrides, over: Partial<PostureInput> = {}) =>
    scorePosture({ ...input, ...over, overrides: o }).approaches.find((a) => a.id === "served")!.active;

  it("takes a served model off the API in scorePosture from the year it fires", () => {
    expect(served(undefined)).toBe(true);
    expect(served({ servingTrigger: SERVING_NEVER })).toBe(true);
    expect(served({ servingTrigger: { kind: "year", year: 2031 } })).toBe(true);
    expect(served({ servingTrigger: { kind: "year", year: 2030 } })).toBe(false);
    // AI capability is 1 in 2030 on the default timeline, 0.35 in 2026.
    expect(served({ servingTrigger: { kind: "capability", level: 0.9 } })).toBe(false);
    expect(served({ servingTrigger: { kind: "capability", level: 0.9 } }, { year: 2026 })).toBe(true);
    // It never puts an internal model on the API.
    expect(served({ servingTrigger: SERVING_NEVER }, { modelServedExternally: false })).toBe(false);
  });

  it("fires once, at the month the timeline marks", () => {
    expect(servingTriggerYear(SERVING_NEVER, 0.5)).toBeNull();
    expect(servingTriggerYear({ kind: "year", year: 2029 }, 0.5)).toBe(2029);
    // "Very strong" AI (0.75) arrives between 2027 (0.65) and 2028 (0.82) on
    // the default timeline, sooner on a faster one, and 1.01 never does.
    const v = servingTriggerYear({ kind: "capability", level: 0.75 }, 0.5)!;
    expect(v).toBeGreaterThan(2027);
    expect(v).toBeLessThan(2028);
    expect(servingTriggerYear({ kind: "capability", level: 0.75 }, 1)!).toBeLessThan(v);
    expect(servingTriggerYear({ kind: "capability", level: 1.01 }, 0.5)).toBeNull();
    for (const t of [{ kind: "year", year: 2029 }, { kind: "capability", level: 0.75 }] as const) {
      const at = servingTriggerYear(t, 0.5)!;
      expect(servedInYear(at - 1 / 12, { modelServedExternally: true, servingTrigger: t, aiTimeline: 0.5 })).toBe(true);
      expect(servedInYear(at, { modelServedExternally: true, servingTrigger: t, aiTimeline: 0.5 })).toBe(false);
    }
  });

  it("scores the year it fires as the model not served", () => {
    const off = scorePosture({ ...input, overrides: { servingTrigger: { kind: "year", year: 2028 } } });
    expect(off).toEqual(scorePosture({ ...input, modelServedExternally: false }));
  });
});

describe("storySlOutcome: a story's level by half-year, for the deck", () => {
  const world = { sliders: APP_SLIDERS };

  it("samples every half-year from the story's start (2026) to 2035, scored as playback scores the story", () => {
    expect(RACE_YEARS[0]).toBe(TIMELINE_START);
    expect(RACE_YEARS[RACE_YEARS.length - 1]).toBe(TIMELINE_END);
    expect(RACE_YEARS).toHaveLength((TIMELINE_END - TIMELINE_START) * 2 + 1);
    const s = script("proactive-program");
    const out = storySlOutcome({ blocks, model, storyId: s.id, world });
    expect(out.samples.map((x) => x.year)).toEqual(RACE_YEARS.filter((y) => y >= 2026));
    expect(storyYears(s)[0]).toBe(2026);
    const sliders = { ...APP_SLIDERS, ...s.sliderOverrides };
    const schedule = scheduleOptionsFor(sliders, undefined, { model });
    for (const sample of out.samples) {
      const direct = scorePosture({
        blocks,
        model,
        blockStates: computeScriptBlockStates(s, sample.year, blocks, schedule),
        advanceOrder: scriptAdvanceOrder(s, blocks, schedule),
        year: sample.year,
        sliders,
        adversaryOc: 4,
        modelServedExternally: true,
      }).sl;
      expect(sample.value, `${sample.year}`).toBe(direct.value);
      expect(sample.level).toBe(direct.level);
      expect(sample.marginal).toBe(direct.marginal);
    }
  });

  it("carries the rogue-AI meter in every sample, from the same scoring pass, and the story's peak SL", () => {
    const s = script("crash-program");
    const sliders = { ...APP_SLIDERS, ...storySliderOverrides(s, blocks) };
    const schedule = scheduleOptionsFor(sliders, undefined, { model });
    const out = storySlOutcome({ blocks, model, storyId: s.id, world });
    for (const sample of out.samples) {
      const direct = scorePosture({
        blocks,
        model,
        blockStates: computeScriptBlockStates(s, sample.year, blocks, schedule),
        advanceOrder: scriptAdvanceOrder(s, blocks, schedule),
        year: sample.year,
        sliders,
        adversaryOc: 4,
        modelServedExternally: true,
      }).rogueAi;
      expect(sample.rogueAi, `${sample.year}`).toEqual({ p: direct.p, overall: direct.overall, band: direct.band });
      // Overall is the conditional reading times the world's misalignment.
      expect(sample.rogueAi!.overall).toBeCloseTo(sliders.ai_propensity! * sample.rogueAi!.p, 12);
    }
    for (const id of ["reactive-ciso", "proactive-program", "crash-program"]) {
      const o = storySlOutcome({ blocks, model, storyId: id, world });
      const values = o.samples.map((x) => x.value);
      expect(o.peakSl, id).toBe(Math.max(...values));
      expect(o.samples.find((x) => x.year === o.peakYear)!.value).toBe(o.peakSl);
      expect(o.samples.filter((x) => x.year < o.peakYear).every((x) => x.value < o.peakSl)).toBe(true);
      // The fields the deck already reads are still there.
      expect(Object.keys(o).sort()).toEqual(["firstReached", "heldFrom", "peakSl", "peakYear", "samples", "storyId"]);
      for (const x of o.samples) expect(Object.keys(x).sort()).toEqual(["level", "marginal", "progress", "rogueAi", "tierP", "value", "year"]);
    }
    // For a fixed schedule the meter's overall reading moves with the world's
    // misalignment; the SL and the meter's own p do not. (A threat-ordered
    // plan weighs the own model by its overall reading, D34, so misalignment
    // re-plans the Crash Program; the hand-set Reactive CISO shows the meter
    // alone.)
    const reactive = storySlOutcome({ blocks, model, storyId: "reactive-ciso", world });
    const sure = storySlOutcome({ blocks, model, storyId: "reactive-ciso", world: { sliders: { ...APP_SLIDERS, ai_propensity: 1 } } });
    for (let i = 0; i < reactive.samples.length; i++) {
      expect(sure.samples[i].value).toBe(reactive.samples[i].value);
      expect(sure.samples[i].rogueAi!.p).toBe(reactive.samples[i].rogueAi!.p);
      expect(sure.samples[i].rogueAi!.overall).toBeCloseTo(reactive.samples[i].rogueAi!.p, 12);
    }
    const crashSure = storySchedule(s, blocks, scheduleOptionsFor({ ...sliders, ai_propensity: 1 }, undefined, { model }))!;
    expect(JSON.stringify(crashSure.deployments)).not.toBe(JSON.stringify(storySchedule(s, blocks, schedule)!.deployments));
  });

  it("gives the first half-year each level is held for good, and the first it is reached", () => {
    for (const s of SCRIPTS.filter((x) => x.type === "scripted")) {
      const out = storySlOutcome({ blocks, model, storyId: s.id, world });
      for (const level of [3, 4, 5] as const) {
        const from = out.heldFrom[level];
        const i = from === null ? out.samples.length : out.samples.findIndex((x) => x.year === from);
        expect(out.samples.slice(i).every((x) => x.level >= level), `${s.id} SL${level}`).toBe(true);
        if (i > 0 && i < out.samples.length) expect(out.samples[i - 1].level).toBeLessThan(level);
        if (from === null) expect(out.samples[out.samples.length - 1].level).toBeLessThan(level);
        const first = out.firstReached[level];
        if (first === null) expect(out.samples.every((x) => x.level < level)).toBe(true);
        else {
          expect(out.samples.find((x) => x.year === first)!.level).toBeGreaterThanOrEqual(level);
          expect(out.samples.filter((x) => x.year < first).every((x) => x.level < level)).toBe(true);
          if (from !== null) expect(first).toBeLessThanOrEqual(from);
        }
      }
    }
    // The two programmes: the Crash Program holds SL3 first and holds SL4;
    // Proactive, on its $4B, holds SL3 and never SL4 (until Dec 2026 it held
    // SL4 too, later than the Crash Program: the 29 Nov batch grew the
    // catalogue and its budget now leaves eighteen controls out). With the
    // top model on the public API neither reaches SL5 by 2035.
    const pro = storySlOutcome({ blocks, model, storyId: "proactive-program", world }).heldFrom;
    const crash = storySlOutcome({ blocks, model, storyId: "crash-program", world }).heldFrom;
    expect(crash[3]!).toBeLessThan(pro[3]!);
    expect(crash[4]).not.toBeNull();
    expect(pro[4]).toBeNull();
    expect(pro[5]).toBeNull();
    expect(crash[5]).toBeNull();
  });

  it("carries the overrides into the schedule and the score", () => {
    // On SL3, the level Proactive holds (it held SL4 until Dec 2026).
    const base = storySlOutcome({ blocks, model, storyId: "proactive-program", world });
    const fastEnd = storySlOutcome({ blocks, model, storyId: "proactive-program", world, overrides: { buildPace: 0 } });
    expect(fastEnd.heldFrom[3]!).toBeLessThan(base.heldFrom[3]!);
    // Fewer programmes at once cost it ground. (More at once no longer bring
    // its SL3 forward: SL3 waits on distillation-resistant serving, research,
    // which takes no place in the capacity.) In today's order 6 at once never
    // held SL3 by 2035 (Dec 2026, D33). Since the threat-first order (D34)
    // the six places go to what the threat needs first, and it still holds
    // SL3 when SRV-03 lands, so the cost shows on the way there: a lower
    // value in most half-years, and never a higher level. The rule looks one
    // wave ahead only, so more capacity can be briefly worse in principle
    // (D34): with the projection's first version (started = deployed) the
    // plan at 12 dipped back to SL1 in early 2028 where the plan at 6 held
    // SL2.
    const fewerAtOnce = storySlOutcome({ blocks, model, storyId: "proactive-program", world, overrides: { waveCapacity: 6 } });
    expect(fewerAtOnce.heldFrom[3] ?? Infinity).toBeGreaterThanOrEqual(base.heldFrom[3]!);
    const lower = fewerAtOnce.samples.filter((x, i) => x.value < base.samples[i].value).length;
    expect(lower).toBeGreaterThan(fewerAtOnce.samples.length / 2);
    expect(fewerAtOnce.samples.every((x, i) => x.level <= base.samples[i].level)).toBe(true);
    const strong = storySlOutcome({ blocks, model, storyId: "proactive-program", world, overrides: { strongMultiplier: 0.1 } });
    expect(strong.samples[strong.samples.length - 1].value).toBeGreaterThan(base.samples[base.samples.length - 1].value);
  });

  it("runs every year under the world's serving trigger, which the override replaces", () => {
    const off2028 = { kind: "year", year: 2028 } as const;
    for (const id of ["proactive-program", "crash-program", "reactive-ciso"]) {
      const s = script(id);
      const never = storySlOutcome({ blocks, model, storyId: id, world }).samples;
      const leaves = storySlOutcome({ blocks, model, storyId: id, world: { ...world, servingTrigger: off2028 } }).samples;
      // From 2028 it is scored as internal. A threat-ordered plan (D34) is
      // also planned in that world: up to 2028 it is the never-world's plan
      // (it does not see the trigger coming), from 2028 its own. So from 2028
      // it is that schedule scored with the model internal.
      const schedule = s.plan ? storySchedule(s, blocks, playOptions(s, undefined, {}, off2028))!.deployments : s.deployments!;
      const handSet: TimeLapseScript = { ...s, plan: undefined, deployments: schedule, sliderOverrides: storySliderOverrides(s, blocks) };
      const internal = storySlSeries(handSet, { blocks, model, world: { ...world, modelServedExternally: false } });
      for (let i = 0; i < never.length; i++) {
        const expected = never[i].year < 2028 ? never[i] : internal[i];
        expect(leaves[i], `${id} ${never[i].year}`).toEqual(expected);
      }
      const replaced = storySlOutcome({
        blocks,
        model,
        storyId: id,
        world: { ...world, servingTrigger: { kind: "year", year: 2028 } },
        overrides: { servingTrigger: SERVING_NEVER },
      }).samples;
      expect(replaced).toEqual(never);
    }
  });

  it("lets a world force a slider over the story's own", () => {
    const own = storySlOutcome({ blocks, model, storyId: "crash-program", world }).samples.at(-1)!.value;
    const noGov = storySlOutcome({ blocks, model, storyId: "crash-program", world: { ...world, forced: { gov_cooperation: 0 } } }).samples.at(-1)!.value;
    expect(noGov).toBeLessThan(own);
    // Without `forced` the story's own setting wins over the world's.
    const worldGov0 = storySlOutcome({ blocks, model, storyId: "crash-program", world: { sliders: { ...APP_SLIDERS, gov_cooperation: 0 } } }).samples.at(-1)!.value;
    expect(worldGov0).toBe(own);
  });

  it("is the series the race view draws", () => {
    const s = script("reactive-ciso");
    const series = storySlSeries(s, { blocks, model, world: { sliders: APP_SLIDERS, modelServedExternally: false, adversaryOc: 3 } });
    expect(series.map((x) => x.year)).toEqual(storyYears(s));
  });

  it("refuses an unknown story or the reader's own posture", () => {
    expect(() => storySlOutcome({ blocks, model, storyId: "nope", world })).toThrow(/nope/);
    expect(() => storySlOutcome({ blocks, model, storyId: "current-state", world })).toThrow(/current-state/);
  });

  it("heldFromYear reads the tail of a series", () => {
    const at = (levels: number[]): SlSample[] => levels.map((level, i) => ({ year: 2024 + i / 2, level, progress: 0, value: level, marginal: false }));
    expect(heldFromYear(at([2, 4, 3, 4, 4]), 4)).toBe(2025.5);
    expect(heldFromYear(at([2, 4, 3, 4, 3]), 4)).toBeNull();
    expect(heldFromYear(at([5, 5]), 4)).toBe(2024);
  });
});

describe("structuralExitP: a structural placeholder step's base p as a what-if (Q15)", () => {
  const STRUCTURAL = model.vectors.filter((v) => v.source === "structural");
  const input = (blockStates: Record<string, BlockState>, year: number, served = true, overrides?: EngineOverrides): PostureInput => ({
    blocks,
    model,
    blockStates,
    year,
    sliders: { ...APP_SLIDERS, budget_millions: 1e6 },
    adversaryOc: 4,
    modelServedExternally: served,
    overrides,
  });
  const postures: [string, Record<string, BlockState>, number][] = [
    ["baseline 2026", baselineStates(blocks, 2026), 2026],
    ["mixed 2030", mixed(), 2030],
    ["all mature 2030", allAt(blocks, "mature"), 2030],
  ];

  it("ships every structural step at 1.0, so 1.0 is the engine as shipped", () => {
    expect(STRUCTURAL.map((v) => v.id).sort()).toEqual(["V-X-1", "V-X-2", "V-X-3", "V-X-4", "V-X-5", "V-X-6", "V-X-7", "V-X-8"]);
    for (const v of STRUCTURAL) expect(Object.values(v.structural_p!), v.id).toEqual([1, 1, 1, 1, 1]);
    const allOnes = Object.fromEntries(STRUCTURAL.map((v) => [v.id, 1]));
    for (const [label, states, year] of postures) {
      const shipped = scorePosture(input(states, year));
      expect(scorePosture(input(states, year, true, { structuralExitP: { "V-X-1": 1, "V-X-3": 1, "V-X-4": 1 } })), label).toEqual(shipped);
      expect(scorePosture(input(states, year, true, { structuralExitP: allOnes })), label).toEqual(shipped);
      expect(scorePosture(input(states, year, true, { structuralExitP: {} })), label).toEqual(shipped);
    }
  });

  it("a lower p lowers campaign success, monotonically, at every tier", () => {
    const ladder = [1, 0.9, 0.7, 0.5, 0.3, 0.1, 0];
    const sets: [string, (p: number) => EngineOverrides["structuralExitP"]][] = [
      ["V-X-1", (p) => ({ "V-X-1": p })],
      ["V-X-3", (p) => ({ "V-X-3": p })],
      ["V-X-4", (p) => ({ "V-X-4": p })],
      ["all three", (p) => ({ "V-X-1": p, "V-X-3": p, "V-X-4": p })],
    ];
    for (const [label, states, year] of postures) {
      for (const [which, ps] of sets) {
        const runs = ladder.map((p) => scorePosture(input(states, year, false, { structuralExitP: ps(p) })));
        for (let i = 1; i < runs.length; i++) {
          for (let t = 0; t < 5; t++) {
            expect(runs[i].tiers[t].p, `${label} / ${which} / OC${t + 1} at p ${ladder[i]}`).toBeLessThanOrEqual(runs[i - 1].tiers[t].p + 1e-12);
          }
        }
      }
      // All three at 0 strictly lowers some tier: the insider's ways out are shut.
      const shipped = scorePosture(input(states, year, false));
      const shut = scorePosture(input(states, year, false, { structuralExitP: { "V-X-1": 0, "V-X-3": 0, "V-X-4": 0 } }));
      expect(shut.tiers.some((t, i) => t.p < shipped.tiers[i].p - 1e-9), label).toBe(true);
    }
  });

  it("acts through the insider approach, and counters still apply on top", () => {
    const states = baselineStates(blocks, 2026);
    const insider = (o?: EngineOverrides) => scorePosture(input(states, 2026, false, o)).approaches.find((a) => a.id === "insider")!;
    const shipped = insider();
    const half = insider({ structuralExitP: { "V-X-1": 0.5, "V-X-3": 0.5, "V-X-4": 0.5 } });
    expect(half.p).toBeLessThan(shipped.p);
    // A step's p is its new base times the same counter stack as before.
    for (const step of half.path) {
      if (!["V-X-1", "V-X-3", "V-X-4"].includes(step.vectorId)) continue;
      expect(step.baseP).toBe(0.5);
      const before = shipped.path.find((s) => s.vectorId === step.vectorId);
      if (before) expect(step.p).toBeCloseTo(0.5 * before.p, 12);
    }
  });

  it("never edits the model it is given, and a typo or a non-structural vector throws", () => {
    const before = JSON.stringify(model.vectors);
    const states = baselineStates(blocks, 2026);
    scorePosture(input(states, 2026, true, { structuralExitP: { "V-X-1": 0.4 } }));
    expect(JSON.stringify(model.vectors)).toBe(before);
    const bad = (o: Record<string, number>) => () => scorePosture(input(states, 2026, true, { structuralExitP: o as EngineOverrides["structuralExitP"] }));
    expect(bad({ "V-X-99": 0.5 })).toThrow(/V-X-99/);
    expect(bad({ "V-HUM-1": 0.5 })).toThrow(/V-HUM-1/);
    expect(bad({ "V-X-1": 1.5 })).toThrow(/outside/);
    expect(bad({ "V-X-1": Number.NaN })).toThrow(/outside/);
  });
});

describe("vectorAiShift: a vector's AI shift as a what-if", () => {
  // The user (Nov 2026, Q3): distillation ships at half a tier (V-ML-5
  // ai_shift 0.5); the talk can show 1.0.
  const at = (overrides?: EngineOverrides, year = 2030) =>
    scorePosture({
      blocks,
      model,
      blockStates: allAt(blocks, "mature"),
      year,
      sliders: { ...APP_SLIDERS, budget_millions: 1e6 },
      adversaryOc: 3,
      modelServedExternally: true,
      overrides,
    });
  const copy = (r: ReturnType<typeof at>) => r.approaches.find((a) => a.id === "capability_copy")!;

  it("ships V-ML-5 at 0.5, and the override sets it", () => {
    expect(model.vectors.find((v) => v.id === "V-ML-5")!.ai_shift).toBe(0.5);
    const shipped = at();
    expect(at({ vectorAiShift: { "V-ML-5": 0.5 } }).tiers).toEqual(shipped.tiers);
    const full = at({ vectorAiShift: { "V-ML-5": 1 } });
    expect(copy(full).p).toBeGreaterThan(copy(shipped).p);
    expect(copy(full).path[0].tier).toBeGreaterThan(copy(shipped).path[0].tier);
    // Before AI arrives the shift changes nothing.
    expect(at({ vectorAiShift: { "V-ML-5": 1 } }, 2024).tiers).toEqual(at(undefined, 2024).tiers);
  });

  it("never edits the model it is given, and throws on an unknown vector", () => {
    const before = JSON.stringify(model.vectors);
    at({ vectorAiShift: { "V-ML-5": 1 } });
    expect(JSON.stringify(model.vectors)).toBe(before);
    expect(() => at({ vectorAiShift: { "V-NOPE": 1 } })).toThrow(/V-NOPE/);
  });
});
