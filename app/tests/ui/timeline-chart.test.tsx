// @vitest-environment jsdom
//
// The timeline chart: the attacker's chance on a word-band scale (no
// percentages), its series read from the same scoring pass as the rail, and
// a story's beats on its axis.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { useSimulationStore } from "../../src/store/simulation";
import { useUiStore } from "../../src/store/ui";
import { deriveScore } from "../../src/store/derived";
import { bandPosition, sampleAt } from "../../src/model/timeline";
import { bandWord, SUCCEEDS_ABOVE } from "../../src/engine/threat-sl";
import { storySlSeries } from "../../src/model/race";
import { storyEvents } from "../../src/timelapse/events";
import { TimelinePanel } from "../../src/components/dock/TimelinePanel";
import { usePlaybackStore } from "../../src/timelapse/playback-store";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { APP_SLIDERS, loadBlocks, loadModel, loadWorldState } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  localStorage.clear();
  usePlaybackStore.getState().stop();
  useSimulationStore.setState({ dataLoaded: false, playbackActive: false, year: 2026, scoringMode: "paths" });
  useSimulationStore.getState().loadData(blocks, model, loadWorldState().oc_definitions);
  useUiStore.setState({ panel: "timeline" });
});
afterEach(() => {
  usePlaybackStore.getState().stop();
  cleanup();
});

describe("the band scale", () => {
  it("puts each band word in its own third, in order, and is monotonic", () => {
    for (const bar of [0.1, 0.2, 0.33]) {
      let prev = -1;
      for (let p = 0; p <= 1.0001; p += 0.01) {
        const pos = bandPosition(p, bar);
        expect(pos).toBeGreaterThanOrEqual(prev);
        prev = pos;
        const band = bandWord(p, bar);
        const third = band === "usually fails" ? 0 : band === "contested" ? 1 : 2;
        expect(pos, `${bar} ${p}`).toBeGreaterThanOrEqual(third);
        expect(pos, `${bar} ${p}`).toBeLessThanOrEqual(third + 1);
      }
      expect(bandPosition(0, bar)).toBe(0);
      expect(bandPosition(bar, bar)).toBe(1);
      expect(bandPosition(SUCCEEDS_ABOVE, bar)).toBe(2);
      expect(bandPosition(1, bar)).toBe(3);
    }
  });

  it("interpolates between half-year samples", () => {
    const s = [
      { year: 2026, level: 1, progress: 0, value: 1, marginal: false, tierP: [0, 0, 0, 0.2, 0.4] },
      { year: 2026.5, level: 2, progress: 0, value: 2, marginal: false, tierP: [0, 0, 0, 0.4, 0.6] },
    ];
    expect(sampleAt(s, 2026.25).value).toBeCloseTo(1.5, 12);
    expect(sampleAt(s, 2026.25).tierP![3]).toBeCloseTo(0.3, 12);
    expect(sampleAt(s, 2030).value).toBe(2);
  });
});

describe("the series", () => {
  it("carries every tier's chance from the same pass as the level", () => {
    const script = SCRIPTS.find((s) => s.id === "proactive-program")!;
    const series = storySlSeries(script, { blocks, model, world: { sliders: APP_SLIDERS } });
    for (const s of series) {
      expect(s.tierP).toHaveLength(5);
      // The level is the highest tier held below the bar.
      const held = s.tierP!.findIndex((p) => !(p < APP_SLIDERS.sl_bar));
      expect(s.level).toBe(held === -1 ? 5 : held);
    }
  });
});

describe("the timeline tab", () => {
  it("shows your posture without a story, in words, with no percentages", () => {
    const { getByTestId } = render(<TimelinePanel />);
    const chart = getByTestId("timeline-chart");
    expect(chart.textContent).toContain("Your level");
    expect(chart.textContent).toContain("usually fails");
    expect(chart.textContent).toContain("contested");
    expect(chart.textContent).toContain("usually succeeds");
    expect(chart.textContent).toContain(`OC${useSimulationStore.getState().adversaryOc}'s chance`);
    expect(chart.textContent).not.toMatch(/%/);
    // The panel's line says what the chart is, in full (it used to be cut).
    expect(getByTestId("timeline-panel").textContent).toMatch(/Your posture, held as it is, while AI lifts the attackers/);
  });

  it("heads the chart with the story's caption and marks its beats on the axis", () => {
    const script = SCRIPTS.find((s) => s.id === "proactive-program")!;
    act(() => usePlaybackStore.getState().startScript(script));
    act(() => usePlaybackStore.getState().pause());
    act(() => usePlaybackStore.getState().setPlaybackT(2029.5 - 2026));
    const { getByTestId, getAllByTestId } = render(<TimelinePanel />);
    const caption = usePlaybackStore.getState().currentAnnotation!;
    expect(caption).toBeTruthy();
    expect(getByTestId("timeline-caption").textContent).toBe(caption);
    const events = storyEvents(usePlaybackStore.getState().activeScript!);
    expect(getAllByTestId("story-event")).toHaveLength(events.length);
    // The rail's level at the playhead is the series' level there.
    const series = storySlSeries(script, {
      blocks,
      model,
      world: {
        sliders: useSimulationStore.getState().sliders,
        modelServedExternally: useSimulationStore.getState().modelServedExternally,
        servingTrigger: useSimulationStore.getState().servingTrigger,
      },
    });
    const sample = series.find((s) => s.year === 2029.5)!;
    expect(deriveScore(useSimulationStore.getState()).sl.level).toBe(sample.level);
  });
});
