// "SL5 possible from": the earliest year SL5 holds if everything starts now,
// computed by the engine (the Crash Program in the reader's world), never
// written down. These check it is that computation and says it plainly.
import { describe, it, expect } from "vitest";
import { storySlOutcome } from "../../src/model/race";
import { SL5_POSSIBLE_STORY, sl5LabelPlacement, sl5PossibleFrom, sl5PossibleWords } from "../../src/model/sl5-possible";
import { GLOSSARY, GLOSSARY_ORDER } from "../../src/model/glossary";
import { opensPastIntro } from "../../src/store/intro-seen";
import { parseUrlState } from "../../src/store/url-params";
import { presentScale } from "../../src/components/layout/use-present-mode";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { APP_SLIDERS, loadBlocks, loadModel } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();

describe("SL5 possible from", () => {
  it("runs the Crash Program, the story that buys the whole catalogue", () => {
    const crash = SCRIPTS.find((s) => s.id === SL5_POSSIBLE_STORY)!;
    expect(crash.plan?.buys).toBe("catalogue");
  });

  for (const [name, world] of [
    ["served (the default)", { sliders: APP_SLIDERS }],
    ["not served", { sliders: APP_SLIDERS, modelServedExternally: false }],
    ["lenient bar", { sliders: { ...APP_SLIDERS, sl_bar: 0.33 } }],
  ] as const) {
    it(`is the Crash Program's first held SL5 year, ${name}`, () => {
      const got = sl5PossibleFrom({ blocks, model, world });
      const outcome = storySlOutcome({ blocks, model, storyId: SL5_POSSIBLE_STORY, world });
      expect(got.year).toBe(outcome.heldFrom[5]);
      expect(got.samples).toEqual(outcome.samples);
      if (got.year !== null) {
        // Held from then to the end of the axis, and not just before.
        for (const s of got.samples.filter((s) => s.year >= got.year!)) expect(s.level, `${s.year}`).toBe(5);
        const before = got.samples.filter((s) => s.year < got.year!);
        if (before.length) expect(before[before.length - 1].level).toBeLessThan(5);
      } else {
        expect(got.samples[got.samples.length - 1].level).toBeLessThan(5);
      }
    });
  }

  it("is never later with the model off the API than on it", () => {
    const served = sl5PossibleFrom({ blocks, model, world: { sliders: APP_SLIDERS } }).year ?? Infinity;
    const off = sl5PossibleFrom({ blocks, model, world: { sliders: APP_SLIDERS, modelServedExternally: false } }).year ?? Infinity;
    expect(off).toBeLessThanOrEqual(served);
  });

  it("says it in plain words, and says so when SL5 never holds", () => {
    expect(sl5PossibleWords(2031)).toBe("SL5 possible from 2031 if everything starts now, with government help");
    expect(sl5PossibleWords(2031.5)).toBe("SL5 possible from Jul 2031 if everything starts now, with government help");
    expect(sl5PossibleWords(null)).toBe("SL5 not possible by 2035, even if everything starts now, with government help");
  });

  it("puts its label after the mark, else before it, else flush right, never past the plot", () => {
    const words = sl5PossibleWords(2029.5);
    expect(sl5LabelPlacement(712, 236, 1163, words)).toEqual({ x: 721, anchor: "start" }); // a wide window
    expect(sl5LabelPlacement(1100, 236, 1163, words)).toEqual({ x: 1091, anchor: "end" }); // near the end
    expect(sl5LabelPlacement(608, 236, 963, words)).toEqual({ x: 963, anchor: "end" }); // a 1000px window: neither side fits
    expect(sl5LabelPlacement(null, 236, 963, sl5PossibleWords(null))).toEqual({ x: 963, anchor: "end" });
  });
});

describe("the glossary", () => {
  it("defines the terms the simulator uses, in a line or two and no percentages", () => {
    for (const id of ["sl", "oc", "attackVector", "stage", "approach", "attackPath", "scenario", "contested", "defenseType", "researchControl"] as const) {
      expect(GLOSSARY_ORDER).toContain(id);
    }
    expect(new Set(GLOSSARY_ORDER).size).toBe(Object.keys(GLOSSARY).length);
    for (const id of GLOSSARY_ORDER) {
      const { definition } = GLOSSARY[id];
      expect(definition, id).not.toMatch(/%/);
      expect(definition.length, id).toBeLessThan(260);
    }
    expect(GLOSSARY.defenseType.definition).toMatch(/Hard stop.*Probabilistic.*Hybrid/);
  });
});

describe("arrivals", () => {
  it("skips the first-run box for a shared posture and for present mode, not otherwise", () => {
    expect(opensPastIntro({ hash: "#state=abc", search: "" })).toBe(true);
    expect(opensPastIntro({ hash: "", search: "?present=1" })).toBe(true);
    expect(opensPastIntro({ hash: "", search: "?present=0" })).toBe(false);
    expect(opensPastIntro({ hash: "", search: "?story=proactive-program" })).toBe(false);
    expect(opensPastIntro({ hash: "", search: "" })).toBe(false);
  });

  it("reads ?present=1 and strips it with the others", () => {
    expect(parseUrlState("?present=1&story=crash-program")).toEqual({ state: { present: true, story: "crash-program" }, rest: "" });
    expect(parseUrlState("?present=0").state).toEqual({ present: false });
  });
});

describe("present mode's scale", () => {
  it("is 1.35 on a 1920px projector, 1 on a laptop, and in between above 1420px", () => {
    expect(presentScale(1920)).toBeCloseTo(1.35, 2);
    expect(presentScale(2560)).toBe(1.35);
    expect(presentScale(1280)).toBe(1);
    expect(presentScale(1000)).toBe(1);
    expect(presentScale(1600)).toBeGreaterThan(1);
    expect(presentScale(1600)).toBeLessThan(1.35);
  });
});
