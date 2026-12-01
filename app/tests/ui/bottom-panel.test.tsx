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
import { EVERYDAY_SETTINGS, SLIDER_STEPS, budgetSetting, nudgeValue, sliderToValue, valueToSlider } from "../../src/model/settings";
import { BUDGET_RANGE, DEFAULT_SLIDERS, budgetMaxMillions } from "../../src/engine/defaults";
import { budgetTop } from "../../src/store/levers";
import { blockCostBasis } from "../../src/engine/budget";
import { storySliderOverrides } from "../../src/timelapse/plan";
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
    const sliders = useSimulationStore.getState().sliders;
    for (const s of EVERYDAY_SETTINGS) {
      const slider = within(panel).getByLabelText(s.label) as HTMLInputElement;
      expect(slider.getAttribute("aria-valuetext"), s.key).toBe(s.word(sliders[s.key] ?? s.min));
      expect(panel.textContent).toContain(s.low);
      // The budget's top end is worked out from the catalogue (budgetMaxMillions).
      expect(panel.textContent).toContain(s.key === "budget_millions" ? money(budgetTop(blocks)) : s.high);
      // What each setting does is printed under it, not only on hover.
      expect(panel.textContent, s.key).toContain(s.hint);
    }
    expect(within(panel).getByRole("radiogroup", { name: "Served on a public API" })).toBeTruthy();
    expect(within(panel).getByRole("radiogroup", { name: "When does the top model leave the public API?" })).toBeTruthy();
    // The bar, the scoring method, the build pace and misalignment are not here.
    expect(panel.textContent).not.toMatch(/How strict|Build pace|misaligned|score your security level/i);
  });

  it("lets the budget reach the whole catalogue and every story's budget, on a log scale with a stop at zero", () => {
    useUiStore.setState({ panel: "parameters" });
    const { getByTestId } = render(<Screen />);
    const top = budgetTop(blocks);
    const budget = budgetSetting(top);
    const slider = within(getByTestId("parameters-panel")).getByLabelText(budget.label) as HTMLInputElement;
    // Its ends: $0 (Do Nothing spends nothing), then $50M, up to the computed top.
    expect(budget.min).toBe(BUDGET_RANGE.minMillions);
    expect(sliderToValue(budget, Number(slider.min))).toBe(0);
    expect(sliderToValue(budget, 1)).toBe(BUDGET_RANGE.stepMillions);
    expect(sliderToValue(budget, Number(slider.max))).toBe(top);
    const wholeConservative = blocks.reduce((s, b) => s + blockCostBasis(b, 0), 0);
    expect(top).toBeGreaterThanOrEqual(wholeConservative);
    expect(top - wholeConservative).toBeLessThan(BUDGET_RANGE.roundMillions);
    // A story's budget is read the way playback reads it: the Crash Program's
    // is its whole plan's cost, computed from the catalogue.
    for (const s of SCRIPTS)
      expect(top, s.id).toBeGreaterThanOrEqual((s.type === "scripted" ? storySliderOverrides(s, blocks).budget_millions : undefined) ?? 0);
    expect(top % BUDGET_RANGE.roundMillions).toBe(0);
    expect(budgetMaxMillions([], [4200])).toBe(4500);
    expect(budgetMaxMillions([])).toBe(DEFAULT_SLIDERS.budget_millions);
    // Log scale: $50M, $200M and $1B are each a real stretch of the track,
    // and every value lands on a round sum, in $50M steps or coarser.
    const at = (v: number) => valueToSlider(budget, v) / SLIDER_STEPS;
    expect(at(200) - at(50)).toBeGreaterThan(0.15);
    expect(at(1000) - at(200)).toBeGreaterThan(0.15);
    for (const v of [0, 50, 200, 1000, 4000, top]) expect(sliderToValue(budget, valueToSlider(budget, v))).toBe(v);
    for (let p = 0; p <= SLIDER_STEPS; p += 7) expect(sliderToValue(budget, p) % BUDGET_RANGE.stepMillions, String(p)).toBe(0);
    // Moving it writes the money, not the position.
    fireEvent.change(slider, { target: { value: String(valueToSlider(budget, 1000)) } });
    expect(useSimulationStore.getState().sliders.budget_millions).toBe(1000);
    expect(slider.getAttribute("aria-valuetext")).toBe("$1B");
    // The arrow keys move one round sum at a time (a position is finer than the rounding).
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(useSimulationStore.getState().sliders.budget_millions).toBe(1100);
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(useSimulationStore.getState().sliders.budget_millions).toBe(950);
    act(() => useSimulationStore.getState().setSlider("budget_millions", 50));
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(useSimulationStore.getState().sliders.budget_millions).toBe(0);
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(useSimulationStore.getState().sliders.budget_millions).toBe(50);
    expect(nudgeValue(budget, top, 1)).toBe(top);
    expect(nudgeValue(budget, 3000, 1)).toBe(3500);
    expect(nudgeValue(budget, 3000, -1)).toBe(2900);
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
