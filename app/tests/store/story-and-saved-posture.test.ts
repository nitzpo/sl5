// @vitest-environment jsdom
//
// A story replaces the live posture and world for as long as it plays. Every
// action that saves or replaces the posture — the shared-link banner's "Keep
// this as mine" and "Back to mine", loading, saving or resetting a posture, a
// pasted link — must act on what the reader had, never on a story frame, and
// stopping must put back exactly what was there, including whether it was a
// shared link (which decides whether the next click is auto-saved as theirs).
//
// And a story's captions state fixed outcomes, so it plays in a pinned world:
// a reader on the strict bar with the model not served still sees each caption
// agree with the rail.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { useSimulationStore, DEFAULT_SLIDERS } from "../../src/store/simulation";
import { deriveScore } from "../../src/store/derived";
import { STORAGE_KEY, loadScenarios, type PersistedState } from "../../src/store/persistence";
import { playbackScheduleOptions, usePlaybackStore } from "../../src/timelapse/playback-store";
import { scheduleMonths, storyDeployments } from "../../src/timelapse/plan";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { TIMELINE_START } from "../../src/utils/timeline";
import { baselineStates } from "../../src/engine/baseline";
import { SL_BAR_PRESETS } from "../../src/engine/threat-sl";
import { SERVING_NEVER } from "../../src/engine/serving";
import { loadBlocks, loadModel } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const proactive = SCRIPTS.find((s) => s.id === "proactive-program")!;

const sim = () => useSimulationStore.getState();
const playback = () => usePlaybackStore.getState();
const saved = (): PersistedState => JSON.parse(localStorage.getItem(STORAGE_KEY)!);

/** The reader's own posture: NET-01 deployed, 2027. Returns it as saved. */
function setUpMine(): PersistedState {
  sim().setBlockState("NET-01", "deployed");
  sim().setYear(2027);
  return saved();
}

/** A shared posture unlike the reader's: no air gap, a mature perimeter, 2029. */
function sharedFrom(mine: PersistedState): PersistedState {
  return { ...mine, blockStates: { ...mine.blockStates, "NET-01": "not_started", "PHY-01": "mature" }, year: 2029 };
}

/** Start the Proactive story and park it two years in (it starts in 2026, so
 * 2028), paused. */
function playStory() {
  playback().startScript(proactive);
  playback().pause();
  playback().setPlaybackT(2);
  expect(sim().playbackActive).toBe(true);
  expect(sim().year).toBe(2028);
}

beforeEach(() => {
  localStorage.clear();
  playback().stop();
  // A fresh start: loadData only sets the blocks, so the world is reset here.
  useSimulationStore.setState({
    dataLoaded: false,
    viewingShared: false,
    scenarioName: null,
    playbackActive: false,
    year: 2026,
    adversaryOc: 4,
    sliders: DEFAULT_SLIDERS,
    modelServedExternally: true,
    servingTrigger: SERVING_NEVER,
  });
  sim().loadData(blocks, model, []);
});
afterEach(() => playback().stop());

describe("a story never saves its frame as the reader's posture", () => {
  it("“Keep this as mine” during a story keeps the shared posture, not the story", () => {
    const mine = setUpMine();
    const shared = sharedFrom(mine);
    sim().openShared(shared);
    playStory();

    sim().saveShared();

    expect(playback().state).toBe("idle");
    expect(sim().viewingShared).toBe(false);
    expect(saved().year).toBe(2029);
    expect(saved().blockStates).toEqual(shared.blockStates);
    expect(sim().blockStates).toEqual(shared.blockStates);
  });

  it("“Back to mine” during a story, then ✕ and a click: the save is mine plus that click", () => {
    const mine = setUpMine();
    sim().openShared(sharedFrom(mine));
    playStory();

    sim().restoreMine();
    playback().stop(); // the transport's ✕, if it were still there
    expect(sim().viewingShared).toBe(false);
    expect(sim().blockStates).toEqual(mine.blockStates);
    expect(sim().year).toBe(2027);

    sim().stepBlockState("PER-04", 1);
    expect(saved().year).toBe(2027);
    expect(saved().blockStates).toEqual({ ...mine.blockStates, "PER-04": sim().blockStates["PER-04"] });
    expect(saved().blockStates["PHY-01"]).toBe(mine.blockStates["PHY-01"]);
  });

  it("stopping a story over a shared posture puts it back as shared, so the next click isn't saved as mine", () => {
    const mine = setUpMine();
    const shared = sharedFrom(mine);
    sim().openShared(shared);
    playStory();

    playback().stop();
    expect(sim().viewingShared).toBe(true);
    expect(sim().blockStates).toEqual(shared.blockStates);
    expect(sim().year).toBe(2029);

    sim().stepBlockState("PER-04", 1);
    expect(saved()).toEqual(mine);
  });

  it("a link pasted during a story opens as shared and leaves the save alone", () => {
    const mine = setUpMine();
    playStory();

    sim().openShared(sharedFrom(mine), "Their plan");

    expect(playback().state).toBe("idle");
    expect(sim().viewingShared).toBe(true);
    expect(sim().scenarioName).toBe("Their plan");
    expect(sim().year).toBe(2029);
    sim().stepBlockState("PER-04", 1);
    expect(saved()).toEqual(mine);
  });

  it("loading a saved posture during a story ends it and loads that posture, not a frame", () => {
    setUpMine();
    sim().setBlockState("PHY-03", "mature");
    sim().saveScenario("Perimeter");
    const perimeter = loadScenarios()[0].state;
    sim().setBlockState("PHY-03", "not_started");
    playStory();

    sim().loadScenario(0);

    expect(playback().state).toBe("idle");
    expect(sim().scenarioName).toBe("Perimeter");
    expect(saved().blockStates).toEqual(perimeter.blockStates);
    expect(saved().year).toBe(2027);
  });

  it("saving a named posture during a story saves the reader's posture", () => {
    const mine = setUpMine();
    playStory();

    sim().saveScenario("Mid-story");

    expect(playback().state).toBe("idle");
    const named = loadScenarios().find((s) => s.name === "Mid-story")!;
    expect(named.state.blockStates).toEqual(mine.blockStates);
    expect(named.state.year).toBe(2027);
    expect(saved()).toEqual(mine);
  });

  it("a reset during a story resets to the baseline, and the story can't bring the old posture back", () => {
    setUpMine();
    playStory();

    sim().resetToBaseline();

    expect(playback().state).toBe("idle");
    expect(sim().playbackActive).toBe(false);
    expect(saved().blockStates).toEqual(baselineStates(blocks));
    expect(saved().year).toBe(2026);
    expect(saved().sliders).toEqual(DEFAULT_SLIDERS);
    playback().stop();
    expect(sim().blockStates).toEqual(baselineStates(blocks));
  });

  it("switching to “Your Current Config” mid-story runs the reader's posture, not the last story's", () => {
    const mine = setUpMine();
    playStory();
    playback().startScript(SCRIPTS.find((s) => s.type === "passthrough")!);
    expect(sim().blockStates).toEqual(mine.blockStates);
    expect(sim().sliders).toEqual(mine.sliders);
  });
});

/** The way in a caption names after "through", by approach id. */
const WAY_IN: Record<string, string> = {
  "the served model": "served",
  "remote intrusion": "remote",
  "physical intrusion": "physical",
  "an insider": "insider",
  "the supply chain": "supply_chain",
  distillation: "capability_copy",
};

/** "$3.5B" → 3500 ± 50 (half the last digit shown); "$198M" → 198 ± 0.5. */
function dollars(amount: string, unit: string): { millions: number; within: number } {
  const scale = unit === "B" ? 1000 : 1;
  const decimals = amount.split(".")[1]?.length ?? 0;
  return { millions: Number(amount) * scale, within: (0.5 * scale) / 10 ** decimals };
}

type Rail = { score: ReturnType<typeof deriveScore>; budgetMillions: number };

/** The outcomes a caption states, checked against the rail: the level, "only
 * just", each tier's band and the way in it names, the money spent and the
 * budget, and that the block it highlights is in when its words say it lands. */
function claimsIn(message: string, highlight?: { type: string; id: string }) {
  const claims: { what: string; check: (r: Rail) => boolean }[] = [];
  const sl = message.match(/\bSL(\d)\b/);
  if (sl) claims.push({ what: `SL${sl[1]}`, check: ({ score }) => score.sl.level === Number(sl[1]) });
  for (const m of message.matchAll(/OC(\d) (?:now )?usually fails/g))
    claims.push({ what: m[0], check: ({ score }) => score.tiers[Number(m[1]) - 1].band === "usually fails" });
  for (const m of message.matchAll(/OC(\d) is (?:still |now )?contested/g))
    claims.push({ what: m[0], check: ({ score }) => score.tiers[Number(m[1]) - 1].band === "contested" });
  for (const m of message.matchAll(/Even OC(\d) gets through/g))
    claims.push({ what: m[0], check: ({ score }) => !score.tiers[Number(m[1]) - 1].held });
  // The way in, tied to the nearest OC before it in the same sentence.
  const ways = Object.keys(WAY_IN).join("|");
  for (const m of message.matchAll(new RegExp(`OC(\\d)(?:(?!OC\\d)[^.;])*?\\bthrough (${ways})\\b`, "g")))
    claims.push({ what: `OC${m[1]} … through ${m[2]}`, check: ({ score }) => score.tiers[Number(m[1]) - 1].easiestApproach === WAY_IN[m[2]] });
  if (/only just/.test(message)) claims.push({ what: "only just", check: ({ score }) => score.sl.marginal });
  for (const m of message.matchAll(/\$(\d+(?:\.\d+)?)(B|M) spent/g)) {
    const { millions, within } = dollars(m[1], m[2]);
    claims.push({ what: m[0], check: ({ score }) => Math.abs(score.spentMillions - millions) <= within });
  }
  for (const m of message.matchAll(/\$(\d+(?:\.\d+)?)(B|M) (?:budget|cap)/g)) {
    const { millions, within } = dollars(m[1], m[2]);
    claims.push({ what: m[0], check: ({ budgetMillions }) => Math.abs(budgetMillions - millions) <= within });
  }
  if (highlight?.type === "block" && /\b(?:lands|land together|is up|is in|are in|finally in)\b/.test(message))
    claims.push({ what: `${highlight.id} is in`, check: ({ score }) => ["deployed", "mature"].includes(score.effectiveStates[highlight.id]) });
  return claims;
}

describe("a story plays in its own world", () => {
  it("its captions match the rail for a reader on the strict bar with the model not served", () => {
    sim().setSlider("sl_bar", SL_BAR_PRESETS.strict);
    sim().setModelServed(false);
    const mine = saved();
    let checked = 0;
    for (const script of SCRIPTS.filter((s) => s.type === "scripted")) {
      playback().startScript(script);
      playback().pause();
      expect(sim().sliders.sl_bar, script.id).toBe(DEFAULT_SLIDERS.sl_bar);
      expect(sim().sliders.ai_timeline, script.id).toBe(DEFAULT_SLIDERS.ai_timeline);
      expect(sim().sliders.ai_propensity, script.id).toBe(DEFAULT_SLIDERS.ai_propensity);
      expect(sim().modelServedExternally, script.id).toBe(true);
      for (const a of script.annotations ?? []) {
        playback().setPlaybackT(a.atYear - (script.startYear ?? TIMELINE_START));
        expect(playback().currentAnnotation).toBe(a.message);
        const score = deriveScore(sim());
        const rail: Rail = { score, budgetMillions: sim().sliders.budget_millions };
        for (const claim of claimsIn(a.message, a.highlight)) {
          expect(
            claim.check(rail),
            `${script.id} ${a.atYear}: “${claim.what}” (rail: SL${score.sl.level}${score.sl.marginal ? " only just" : ""}, ${score.tiers
              .map((t) => `${t.band} ${t.easiestApproach}`)
              .join(" / ")}, spent ${score.spentMillions.toFixed(0)} of ${rail.budgetMillions.toFixed(0)})`
          ).toBe(true);
          checked++;
        }
      }
      playback().stop();
      // And stopping gives the reader their own world back.
      expect(sim().sliders.sl_bar).toBe(SL_BAR_PRESETS.strict);
      expect(sim().modelServedExternally).toBe(false);
    }
    expect(checked).toBeGreaterThanOrEqual(60);
    expect(saved()).toEqual(mine);
  });
});

describe("a story pins what AI does after 2030", () => {
  it("plays on the default, as it does the AI pace, and gives the reader's choice back when it stops", () => {
    sim().setSlider("ai_after_2030", "flat");
    playback().startScript(proactive);
    playback().pause();
    expect(sim().sliders.ai_after_2030).toBe(DEFAULT_SLIDERS.ai_after_2030);
    playback().stop();
    expect(sim().sliders.ai_after_2030).toBe("flat");
  });
});

describe("a story runs at the reader's build pace and under their serving trigger", () => {
  it("keeps the reader's pace, so a slower world builds the plan's programmes longer", () => {
    // The facility (PHY-01) takes 34 months at the slow end with Proactive's
    // government help (0.5), and 28 at the default pace. A regression pin:
    // before B2 (the government partnership shortens construction, Nov 2026
    // batch) it took the full 48 months. When the plan starts it depends on
    // the world since the threat-first order (D34), so each run reads its
    // own start.
    const facility = blocks.find((b) => b.id === "PHY-01")!;
    const startAndMonths = () => {
      const opts = playbackScheduleOptions(sim(), sim().sliders);
      return { start: storyDeployments(proactive, blocks, opts).find((d) => d.blockId === "PHY-01")!.startYear, months: scheduleMonths(facility, opts) };
    };
    sim().setSlider("build_pace", 1);
    playback().startScript(proactive);
    playback().pause();
    expect(sim().sliders.build_pace).toBe(1);
    const slow = startAndMonths();
    expect(slow.months).toBeCloseTo(34, 0);
    playback().setPlaybackT(slow.start + 30 / 12 - proactive.startYear!);
    expect(sim().blockStates["PHY-01"]).toBe("implementing");
    playback().stop();
    sim().setSlider("build_pace", 0.75);
    playback().startScript(proactive);
    playback().pause();
    const usual = startAndMonths();
    expect(usual.months).toBeCloseTo(28, 0);
    playback().setPlaybackT(usual.start + 30 / 12 - proactive.startYear!);
    expect(sim().blockStates["PHY-01"]).toBe("deployed");
  });

  it("takes the model off the API from the trigger's year, and stopping keeps the trigger", () => {
    sim().setServingTrigger({ kind: "year", year: 2028 });
    playback().startScript(proactive);
    playback().pause();
    expect(sim().modelServedExternally).toBe(true);
    const served = () => deriveScore(sim()).approaches.find((a) => a.id === "served")!.active;
    playback().setPlaybackT(1.5); // 2027.5
    expect(served()).toBe(true);
    playback().setPlaybackT(2.5); // 2028.5
    expect(served()).toBe(false);
    playback().stop();
    expect(sim().servingTrigger).toEqual({ kind: "year", year: 2028 });
    // The reader's own rail reads the selected year's serving too.
    sim().setYear(2027);
    expect(served()).toBe(true);
    sim().setYear(2029);
    expect(served()).toBe(false);
  });

  it("steps the transport to the months its planned programmes start", () => {
    playback().startScript(proactive);
    playback().pause();
    playback().setPlaybackT(0.5);
    playback().stepForward();
    // From its mid-2026 caption: Proactive's second wave starts in 2027,
    // before its next caption (Oct 2027), so the stop is the wave, which only
    // the plan knows.
    expect(proactive.startYear! + playback().playbackT).toBe(2027);
  });
});
