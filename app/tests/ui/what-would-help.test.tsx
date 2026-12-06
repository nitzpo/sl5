// @vitest-environment jsdom
//
// The feedback loop on screen: the rail's Last change line after a click, its
// "What's next" under the first tier that still gets through, and the bottom
// panel's "What would help" tab, whose hovered lever is the timeline's "with
// this lever" line.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act, within, renderHook } from "@testing-library/react";
import { useSimulationStore, DEFAULT_SLIDERS } from "../../src/store/simulation";
import { useUiStore } from "../../src/store/ui";
import { deriveScore, postureInput } from "../../src/store/derived";
import { stopChangeTracking, useChangeStore } from "../../src/store/last-change";
import { budgetTop, useLeverGhost } from "../../src/store/levers";
import { VerdictRail } from "../../src/components/rail/VerdictRail";
import { BottomDock } from "../../src/components/dock/BottomDock";
import { whatsNext } from "../../src/model/whats-next";
import { blockName } from "../../src/model/names";
import { RACE_YEARS } from "../../src/model/race";
import { usePlaybackStore } from "../../src/timelapse/playback-store";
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
  stopChangeTracking();
  useSimulationStore.setState({ dataLoaded: false, playbackActive: false, year: 2026, adversaryOc: 4, sliders: DEFAULT_SLIDERS, scoringMode: "paths" });
  useSimulationStore.getState().loadData(blocks, model, loadWorldState().oc_definitions);
  useSimulationStore.getState().resetToBaseline();
  useUiStore.setState({ panel: null, detailId: null, paramsOpen: false, highlightIds: [], moreOpen: false, ghostLever: null });
});
afterEach(() => {
  cleanup();
  stopChangeTracking();
});

describe("the rail's feedback loop", () => {
  it("invites a first click, then says what it did", () => {
    const { getByTestId } = render(<VerdictRail />);
    expect(getByTestId("last-change-empty").textContent).toBe("Fund a block on the map, or move a setting: this line says what changed.");
    act(() => useSimulationStore.getState().setBlockState("DEC-01", "deployed"));
    expect(getByTestId("last-change-what").textContent).toMatch(/^Deception & decoys → deployed \(\$\d+M\)\.$/);
    expect(getByTestId("last-change-result").textContent).toMatch(/closer to SL3|Up from SL2/);
    expect(useChangeStore.getState().change!.seq).toBe(1);
  });

  it("says why when a click changes nothing", () => {
    const { getByTestId } = render(<VerdictRail />);
    act(() => useSimulationStore.getState().stepBlockState("NET-05", 1));
    expect(getByTestId("last-change-why").textContent).toMatch(/^No change for OC3, the next tier: its easiest way in \(Insider\) doesn't go through Data diodes\./);
  });

  it("puts what's next under the first tier that still gets through, and marks the blocks on the map", () => {
    const { getByTestId } = render(<VerdictRail />);
    const score = deriveScore(useSimulationStore.getState());
    const next = whatsNext(postureInput(useSimulationStore.getState()))!;
    const note = getByTestId("whats-next");
    // Right after that tier's row in the ladder.
    const rows = Array.from(getByTestId("tier-ladder").querySelectorAll(":scope > li"));
    expect(within(rows[score.sl.level] as HTMLElement).getByTestId("whats-next")).toBe(note);
    expect(note.textContent).toContain(`To stop OC${score.sl.level + 1}:`);
    for (const c of next.picks) expect(note.textContent).toContain(blockName(c.block.id));
    expect(note.textContent).toMatch(/about \$\d+–\d+M together/);
    expect(getByTestId("whats-next-picks").textContent).toMatch(/^Helps most: .+, about \$\d+–\d+M together\. Show on map$/);
    fireEvent.click(getByTestId("whats-next-show"));
    expect(useUiStore.getState().highlightIds.sort()).toEqual([...new Set(next.picks.flatMap((c) => c.blockIds))].sort());
  });

  it("keeps the money in view under the level", () => {
    const { getByTestId } = render(<VerdictRail />);
    expect(getByTestId("budget-spent").textContent).toBe("Spent $0 of $1B");
    expect(getByTestId("budget-note").textContent).toBe("New security money, 2026–2030, on top of today's posture.");
    // How it is priced is on hover, not on the rail.
    expect(getByTestId("budget-line").getAttribute("title")).toContain("the middle of its cost range");
    act(() => {
      useSimulationStore.getState().setSlider("budget_millions", 50);
      useSimulationStore.getState().setBlockState("PHY-01", "deployed");
    });
    expect(getByTestId("budget-warning").textContent).toMatch(/Over budget: 1 block is past the budget line/);
  });
});

describe("what would help", () => {
  it("is the bottom panel's third tab: every lever, in words, with a way to try it", () => {
    const { getByRole, getByTestId } = render(<BottomDock />);
    fireEvent.click(getByRole("tab", { name: "What would help" }));
    expect(useUiStore.getState().panel).toBe("help");
    const panel = getByTestId("what-would-help");
    for (const label of ["Government cooperation", "Vendor cooperation", "Organisational change", "New security money, 2026–2030", "Serving"]) {
      expect(panel.textContent).toContain(label);
    }
    expect(panel.textContent).not.toMatch(/%/);
    const gov = panel.querySelector('[data-lever="gov_cooperation"]') as HTMLElement;
    expect(gov.textContent).toContain("Leaning none → Full partnership");
    expect(gov.textContent).toMatch(/Strong only with a government partner: /);
    fireEvent.click(within(gov).getByRole("button", { name: "Set it to Full partnership" }));
    expect(useSimulationStore.getState().sliders.gov_cooperation).toBe(1);
    const budget = panel.querySelector('[data-lever="budget_millions"]') as HTMLElement;
    fireEvent.click(within(budget).getByRole("button", { name: /^Set it to/ }));
    expect(useSimulationStore.getState().sliders.budget_millions).toBe(budgetTop(blocks));
  });

  it("hovering a lever sets the timeline's 'with this lever' line", () => {
    const { getByRole, getByTestId } = render(<BottomDock />);
    fireEvent.click(getByRole("tab", { name: "What would help" }));
    const ghost = renderHook(() => useLeverGhost());
    expect(ghost.result.current).toBeNull();
    const vendor = getByTestId("what-would-help").querySelector('[data-lever="vendor_cooperation"]') as HTMLElement;
    fireEvent.mouseEnter(vendor);
    expect(useUiStore.getState().ghostLever).toBe("vendor_cooperation");
    ghost.rerender();
    const g = ghost.result.current!;
    expect(g.id).toBe("vendor_cooperation");
    expect(g.label).toBe("Vendor cooperation");
    expect(g.samples.map((s) => s.year)).toEqual(RACE_YEARS);
    fireEvent.mouseLeave(vendor);
    expect(useUiStore.getState().ghostLever).toBeNull();
  });
});
