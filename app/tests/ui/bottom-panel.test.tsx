// @vitest-environment jsdom
//
// The bottom panel (v1's, back): Timeline and Parameters tabs under the
// catalogue, and the timeline always on screen as a strip. The header's
// Parameters opens it; the everyday settings live in it and the rest in
// Advanced settings; "Play a story" sits in its bar, and a story plays on the
// strip without opening the panel.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act, within } from "@testing-library/react";
import { useSimulationStore } from "../../src/store/simulation";
import { useUiStore } from "../../src/store/ui";
import { Header } from "../../src/components/layout/Header";
import { BottomDock } from "../../src/components/dock/BottomDock";
import { ParametersDrawer } from "../../src/components/params/ParametersDrawer";
import { EVERYDAY_SETTINGS, budgetMaxMillions } from "../../src/model/settings";
import { blockCostBasis } from "../../src/engine/budget";
import { money } from "../../src/model/words";
import { usePlaybackStore } from "../../src/timelapse/playback-store";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { loadBlocks, loadModel, loadWorldState } from "../load-data";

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
  useUiStore.setState({ panel: null, paramsOpen: false, detailId: null });
});
afterEach(() => {
  usePlaybackStore.getState().stop();
  cleanup();
});

function Screen() {
  return (
    <div>
      <Header onShowHelp={() => {}} />
      <BottomDock />
      <ParametersDrawer />
    </div>
  );
}

describe("the bottom panel", () => {
  it("opens from the header's Parameters with the everyday settings, worded at both ends", () => {
    const { getByRole, getByTestId } = render(<Screen />);
    fireEvent.click(getByRole("button", { name: "Parameters" }));
    expect(useUiStore.getState().panel).toBe("parameters");
    const panel = getByTestId("parameters-panel");
    for (const s of EVERYDAY_SETTINGS) {
      const slider = within(panel).getByLabelText(s.label) as HTMLInputElement;
      expect(slider.getAttribute("aria-valuetext"), s.key).toBe(s.word(Number(slider.value)));
      expect(panel.textContent).toContain(s.low);
      // The budget's top end is worked out from the catalogue (budgetMaxMillions).
      expect(panel.textContent).toContain(s.key === "budget_millions" ? money(Number(slider.max)) : s.high);
    }
    expect(within(panel).getByRole("radiogroup", { name: "Served on a public API" })).toBeTruthy();
    expect(within(panel).getByRole("radiogroup", { name: "When does the top model leave the public API?" })).toBeTruthy();
    // The bar, the scoring method, the build pace and misalignment are not here.
    expect(panel.textContent).not.toMatch(/How strict|Build pace|misaligned|score your security level/i);
  });

  it("lets the budget reach the whole catalogue and every story's budget", () => {
    useUiStore.setState({ panel: "parameters" });
    const { getByTestId } = render(<Screen />);
    const slider = within(getByTestId("parameters-panel")).getByLabelText("Budget") as HTMLInputElement;
    const max = Number(slider.max);
    const wholeAtMid = blocks.reduce((s, b) => s + blockCostBasis(b, 0.5), 0);
    expect(max).toBeGreaterThanOrEqual(wholeAtMid);
    for (const s of SCRIPTS) expect(max, s.id).toBeGreaterThanOrEqual(s.sliderOverrides?.budget_millions ?? 0);
    expect(max % 500).toBe(0);
    expect(budgetMaxMillions([], [4200])).toBe(4500);
    expect(budgetMaxMillions([])).toBe(3000);
  });

  it("plays every story at 1× to start with, whatever the last one was set to", () => {
    act(() => usePlaybackStore.getState().setSpeed(4));
    act(() => usePlaybackStore.getState().startScript(SCRIPTS.find((s) => s.type === "scripted")!));
    expect(usePlaybackStore.getState().speed).toBe(1);
  });

  it("moves the world: a slider writes the setting", () => {
    useUiStore.setState({ panel: "parameters" });
    const { getByTestId } = render(<Screen />);
    const slider = within(getByTestId("parameters-panel")).getByLabelText("Government cooperation");
    fireEvent.change(slider, { target: { value: "0.9" } });
    expect(useSimulationStore.getState().sliders.gov_cooperation).toBe(0.9);
  });

  it("links to Advanced settings, which hold the rest and not the everyday ones", () => {
    useUiStore.setState({ panel: "parameters" });
    const { getByRole, getByTestId } = render(<Screen />);
    fireEvent.click(getByRole("button", { name: /Advanced settings/ }));
    const drawer = getByTestId("parameters-drawer");
    expect(drawer.textContent).toMatch(/How to score your security level/);
    expect(drawer.textContent).toMatch(/How strict is/);
    expect(drawer.textContent).toMatch(/Build pace/);
    expect(drawer.textContent).toMatch(/How likely is your model misaligned/);
    for (const s of EVERYDAY_SETTINGS) expect(within(drawer).queryByLabelText(s.label), s.key).toBeNull();
  });

  it("toggles from its tabs; a story plays on the strip and leaves the panel alone", () => {
    const { getByRole, getByTestId, queryByTestId } = render(<Screen />);
    // Closed: the strip is the timeline, always on screen.
    expect(getByTestId("timeline-strip")).toBeTruthy();
    const timeline = getByRole("tab", { name: "Timeline" });
    fireEvent.click(timeline);
    expect(useUiStore.getState().panel).toBe("timeline");
    expect(timeline.getAttribute("aria-selected")).toBe("true");
    // Open: the full chart replaces the strip.
    expect(queryByTestId("timeline-strip")).toBeNull();
    expect(getByTestId("timeline-chart")).toBeTruthy();
    fireEvent.click(timeline);
    expect(useUiStore.getState().panel).toBeNull();
    act(() => usePlaybackStore.getState().startScript(SCRIPTS.find((s) => s.type === "scripted")!));
    // The map keeps its height: the story's words are on the strip.
    expect(useUiStore.getState().panel).toBeNull();
    expect(getByTestId("strip-words").textContent).toBe(SCRIPTS.find((s) => s.type === "scripted")!.description);
  });

  it("offers the stories from the bar when none plays", () => {
    const { getByTestId, getByRole, queryByTestId } = render(<Screen />);
    fireEvent.click(getByTestId("play-story"));
    const menu = getByRole("menu", { name: "Stories" });
    for (const s of SCRIPTS) expect(menu.textContent).toContain(s.name);
    fireEvent.click(within(menu).getByRole("menuitem", { name: /Crash Program/ }));
    expect(usePlaybackStore.getState().activeScript?.id).toBe("crash-program");
    // Playing, the bar holds the transport instead.
    expect(queryByTestId("play-story")).toBeNull();
    expect(getByTestId("playback-bar")).toBeTruthy();
  });

  it("opens the full timeline from the strip", () => {
    const { getByRole } = render(<Screen />);
    fireEvent.click(getByRole("button", { name: /Open the full timeline/ }));
    expect(useUiStore.getState().panel).toBe("timeline");
  });
});
