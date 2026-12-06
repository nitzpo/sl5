// The introduction's demos ask the engine questions through engine-views.ts.
// These run those helpers on the shipped data and pin the claims the slides
// make in prose: every defense stops at SL4 in today's world, held there on the
// public API by distillation, and SL5 needs a favourable world (the model kept
// off the public API); without the research-required defenses today's world
// drops to SL2; weak counters don't add up to a strong one; the threat front
// moves with the AI pace; doing nothing is a decline.

import { describe, it, expect } from "vitest";
import { SL_BAR_PRESETS } from "../../src/engine/threat-sl";
import {
  bandChips,
  countersOf,
  liftedTier,
  liftInWords,
  scoreScene,
  shortVectorName,
  SLIDERS_FAVOURABLE,
  stackOnVector,
  stopsInWords,
  threatFrontYear,
  unpreparedBand,
  type Strictness,
  type World,
} from "../../src/intro/engine-views";
import { loadThreatDataFromDisk } from "./load-data";

const data = loadThreatDataFromDisk();

describe("words", () => {
  it("names the tiers a level stops", () => {
    expect(stopsInWords(0)).toBe("nobody yet");
    expect(stopsInWords(1)).toBe("OC1");
    expect(stopsInWords(2)).toBe("OC1 and OC2");
    expect(stopsInWords(4)).toBe("OC1 to OC4");
  });

  it("drops RAND's parenthetical gloss from a vector name, never to nothing", () => {
    expect(shortVectorName("Expanding illegitimate access (e.g., escalating privileges)")).toBe(
      "Expanding illegitimate access"
    );
    expect(shortVectorName("(only a gloss)")).toBe("(only a gloss)");
  });

  it("reports band moves as chips, from the defender's side", () => {
    expect(bandChips(["contested", "usually succeeds"], ["usually fails", "usually succeeds"])).toEqual([
      "−1 band",
      null,
    ]);
    expect(bandChips(["usually fails"], ["usually succeeds"])).toEqual(["+2 band"]);
  });
});

describe("AI lifts the attacker", () => {
  it("lifts code and credential vectors a full tier by 2030, and military force not at all", () => {
    expect(liftedTier(3, 1, 2030)).toBe(4);
    expect(liftInWords(3, liftedTier(3, 1, 2030))).toBe("works like OC4");
    expect(liftedTier(3, 0, 2030)).toBe(3);
    expect(liftInWords(3, 3)).toBe("unchanged");
    expect(liftedTier(3, 1, 2024)).toBe(3);
  });

  it("puts the threat front at 2030 on the expected pace, earlier when faster, later when slower", () => {
    const expected = threatFrontYear(0.5)!;
    expect(expected).toBe(2030);
    expect(threatFrontYear(1)!).toBeLessThan(expected);
    expect(threatFrontYear(0)!).toBeGreaterThan(expected);
  });
});

describe("the security level demo", () => {
  const worlds: World[] = ["as-today", "favourable"];
  const bars = Object.keys(SL_BAR_PRESETS) as Strictness[];

  it("starts today's typical lab at SL2 in 2026, as the simulator does", () => {
    expect(scoreScene(data, { posture: "typical-lab" }).sl.level).toBe(2);
  });

  it("every defense reaches SL4 in today's world, limited by distillation, and SL5 only in the favourable one, at the standard bar", () => {
    expect(scoreScene(data, { posture: "every-defense", world: "as-today" }).sl.level).toBe(4);
    expect(scoreScene(data, { posture: "every-defense", world: "as-today" }).sl.limitedBy?.approach).toBe("capability_copy");
    expect(scoreScene(data, { posture: "every-defense", world: "favourable" }).sl.level).toBe(5);
    expect(bars.length).toBe(3);
  });

  it("...and without the research-required defenses, SL2 today and still SL5 in the favourable world (off the public API)", () => {
    // Since SRV-03 (Dec 2026): distillation-resistant serving is research, so
    // without it distillation takes today's world (served) down to SL2. Off
    // the public API the research barely matters. (Until then: below SL5 today
    // and on the edge of it in the favourable world, B1 gap review.)
    expect(scoreScene(data, { posture: "every-defense", world: "as-today", research: false }).sl.level).toBe(2);
    expect(scoreScene(data, { posture: "every-defense", world: "favourable", research: false }).sl.level).toBe(5);
  });

  it("a stricter bar never raises the level", () => {
    for (const world of worlds) {
      const lv = (strictness: Strictness) => scoreScene(data, { posture: "every-defense", world, strictness }).sl.level;
      expect(lv("strict")).toBeLessThanOrEqual(lv("standard"));
      expect(lv("standard")).toBeLessThanOrEqual(lv("lenient"));
    }
  });

  it("doing nothing is a decline: today's typical lab loses a level by 2030", () => {
    const at = (year: number) => scoreScene(data, { posture: "typical-lab", year }).sl.level;
    expect(at(2030)).toBeLessThan(at(2026));
  });

  it("a misaligned own model is held by every defense in 2026, and no longer by 2030, as it climbs", () => {
    // The rogue-AI meter assumes a misaligned model tries (D32). The rogue
    // internal deployment (V-SELF-6) is the step no control stacks low enough.
    const own = (year: number) => scoreScene(data, { posture: "every-defense", year }).rogueAi;
    expect(own(2026).band).toBe("usually fails");
    expect(own(2030).band).not.toBe("usually fails");
    expect(own(2030).p).toBeGreaterThan(own(2026).p);
    // Outside the level: the SL is the same whatever the misalignment setting.
    expect(scoreScene(data, { posture: "every-defense", year: 2030 }).sl.level).toBeGreaterThanOrEqual(3);
  });
});

describe("the stacking demo", () => {
  const VECTOR = "V-HUM-1";
  const counters = countersOf(data, VECTOR);
  const partials = counters.filter((c) => c.strength === "partial").map((c) => c.block.id);
  const strong = counters.filter((c) => c.strength === "strong").map((c) => c.block.id);
  // As the slide draws it: an OC4 agency in 2026, full cooperation.
  const stack = (ids: string[]) => stackOnVector(data, VECTOR, 4, ids, 2026, SLIDERS_FAVOURABLE);

  it("has several partial counters and one strong one, all in today's catalogue", () => {
    expect(partials.length).toBeGreaterThanOrEqual(4);
    expect(strong.length).toBe(1);
  });

  it("each extra partial helps less, and past the ladder adds nothing", () => {
    let prev = stack([]).withCounters.p;
    let prevCut = Infinity;
    const on: string[] = [];
    for (const id of partials) {
      on.push(id);
      const p = stack(on).withCounters.p;
      const cut = prev - p;
      expect(cut).toBeGreaterThanOrEqual(-1e-12);
      expect(cut).toBeLessThanOrEqual(prevCut + 1e-12);
      prev = p;
      prevCut = cut;
    }
    // Five partials: the last ones take no rung at all.
    const applied = stack(partials).withCounters.applied;
    expect(applied.filter((a) => a.rung === null).length).toBeGreaterThan(0);
  });

  it("all the partials do less than the one strong counter, and leave it getting through", () => {
    const allPartials = stack(partials);
    const strongAlone = stack(strong);
    expect(strongAlone.withCounters.p).toBeLessThan(allPartials.withCounters.p);
    expect(allPartials.band).not.toBe("usually fails");
    expect(strongAlone.band).not.toBe("usually succeeds");
  });
});

describe("attack vectors against an unprepared lab", () => {
  it("never get harder as the attacker's tier rises", () => {
    const rank = { "usually fails": 0, contested: 1, "usually succeeds": 2 };
    for (const v of data.model.vectors.filter((x) => x.source === "rand")) {
      for (let t = 1; t < 5; t++) expect(rank[unpreparedBand(v, t + 1)]).toBeGreaterThanOrEqual(rank[unpreparedBand(v, t)]);
    }
  });
});
