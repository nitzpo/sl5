// @vitest-environment jsdom
//
// The bottom panel (v1's, back): Timeline and Parameters tabs under the
// catalogue. The header's Parameters opens it; the everyday settings live in
// it and the rest in Advanced settings; a story opens the Timeline by itself.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act, within } from "@testing-library/react";
import { useSimulationStore } from "../../src/store/simulation";
import { useUiStore } from "../../src/store/ui";
import { Header } from "../../src/components/layout/Header";
import { BottomDock } from "../../src/components/dock/BottomDock";
import { ParametersDrawer } from "../../src/components/params/ParametersDrawer";
import { EVERYDAY_SETTINGS } from "../../src/model/settings";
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
      expect(panel.textContent).toContain(s.high);
    }
    expect(within(panel).getByRole("radiogroup", { name: "Served on a public API" })).toBeTruthy();
    expect(within(panel).getByRole("radiogroup", { name: "When does the top model leave the public API?" })).toBeTruthy();
    // The bar, the scoring method, the build pace and misalignment are not here.
    expect(panel.textContent).not.toMatch(/How strict|Build pace|misaligned|score your security level/i);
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

  it("toggles from its tabs, and a story opens the timeline by itself", () => {
    const { getByRole } = render(<Screen />);
    const timeline = getByRole("tab", { name: "Timeline" });
    fireEvent.click(timeline);
    expect(useUiStore.getState().panel).toBe("timeline");
    expect(timeline.getAttribute("aria-selected")).toBe("true");
    fireEvent.click(timeline);
    expect(useUiStore.getState().panel).toBeNull();
    act(() => useUiStore.getState().setPanel("parameters"));
    act(() => usePlaybackStore.getState().startScript(SCRIPTS.find((s) => s.type === "scripted")!));
    expect(useUiStore.getState().panel).toBe("timeline");
    expect(getByRole("tab", { name: "Timeline" }).getAttribute("aria-selected")).toBe("true");
  });
});
