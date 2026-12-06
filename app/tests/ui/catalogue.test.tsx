// @vitest-environment jsdom
//
// Cheap component checks on the v2 main screen: the rail speaks in band words,
// no percentage reaches the reader (in coverage scoring mode, only the shares of
// controls built may), the matrix shows every block, and a research-required
// block says so.

import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act, within } from "@testing-library/react";
import { useSimulationStore } from "../../src/store/simulation";
import { HOVER_LINGER_MS, RAIL_MORE_KEY, useUiStore } from "../../src/store/ui";
import { deriveScore, postureInput } from "../../src/store/derived";
import { recommendInvestments } from "../../src/utils/ciso-recommendations";
import { STORAGE_KEY, SCENARIOS_KEY } from "../../src/store/persistence";
import { StageMatrix } from "../../src/components/catalogue/StageMatrix";
import { ClusterMap } from "../../src/components/catalogue/ClusterMap";
import { MapStatus } from "../../src/components/catalogue/MapStatus";
import { VerdictRail } from "../../src/components/rail/VerdictRail";
import { Header } from "../../src/components/layout/Header";
import { ViewBar } from "../../src/components/layout/ViewBar";
import { ApproachLanes } from "../../src/components/approaches/ApproachLanes";
import { RaceView } from "../../src/components/race/RaceView";
import { BlockPanel } from "../../src/components/detail/BlockPanel";
import { ParametersDrawer } from "../../src/components/params/ParametersDrawer";
import { BottomDock } from "../../src/components/dock/BottomDock";
import { Legend } from "../../src/components/catalogue/Legend";
import { blockColumn, chokeCount, shownApproach, stepMarks } from "../../src/model/catalogue-layout";
import { STATE_WORDS, approachName, blockName } from "../../src/model/names";
import { BAND_WORDS, levelSentence } from "../../src/model/words";
import { ownModelVectorIds, rogueAiRole } from "../../src/model/rogue-ai";
import { usePlaybackStore } from "../../src/timelapse/playback-store";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { loadBlocks, loadModel, loadWorldState } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const today = blocks.map((b) => b.id).sort();

beforeAll(() => {
  // jsdom has no layout: the matrix measures tiles for its path overlay.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  localStorage.clear();
  useSimulationStore.setState({ dataLoaded: false, playbackActive: false, year: 2026, scoringMode: "paths" });
  useSimulationStore.getState().loadData(blocks, model, loadWorldState().oc_definitions);
  // The meters, the served note and the ranking sit under the rail's "More"
  // fold; most tests read them with it open (the fold has its own test).
  useUiStore.setState({ detailId: null, paramsOpen: false, focusApproach: null, highlightIds: [], moreOpen: true, showPath: false, tab: "catalogue", catalogueView: "clusters", hoverId: null, focusedId: null });
});
afterEach(() => cleanup());

const shownIds = (root: ParentNode) =>
  Array.from(root.querySelectorAll<HTMLElement>("[data-block-id]"))
    .map((el) => el.dataset.blockId!)
    .sort();

describe("the stage matrix", () => {
  it("renders every block in today's catalogue, once", () => {
    const { container } = render(<StageMatrix />);
    expect(shownIds(container)).toEqual(today);
  });

  it("names a research-required block as such to assistive tech, and nothing else", () => {
    const { container } = render(<StageMatrix />);
    for (const b of blocks) {
      const label = container.querySelector(`[data-block-id="${b.id}"] button`)!.getAttribute("aria-label") ?? "";
      expect(label.includes("research required"), b.id).toBe(!!b.research_required);
    }
  });

  it("names the controls that also counter rogue AI, read from their links, in the label and the details panel", () => {
    const own = ownModelVectorIds(model.approaches);
    const { container } = render(<StageMatrix />);
    for (const b of blocks) {
      const label = container.querySelector(`[data-block-id="${b.id}"] button`)!.getAttribute("aria-label") ?? "";
      const role = rogueAiRole(b, own);
      expect(label.includes("also counters rogue AI"), b.id).toBe(role === "also");
      expect(label.includes("counters rogue AI only"), b.id).toBe(role === "only");
    }
    cleanup();
    for (const [id, text] of [
      ["AI-02", /Counters rogue AI only/],
      ["KEY-01", /Also counters rogue AI/],
    ] as const) {
      useUiStore.setState({ detailId: id });
      const panel = render(<BlockPanel />);
      expect(panel.getByTestId("panel-rogue-ai").textContent, id).toMatch(text);
      panel.unmount();
    }
    useUiStore.setState({ detailId: "PHY-01" });
    const plain = render(<BlockPanel />);
    expect(plain.queryByTestId("panel-rogue-ai")).toBeNull();
  });

  it("clicking a tile opens its details and spends nothing; right-click funds one step", () => {
    const { container } = render(<StageMatrix />);
    const id = "PER-04";
    const before = useSimulationStore.getState().blockStates[id] ?? "not_started";
    const tile = container.querySelector(`[data-block-id="${id}"] button`)!;
    fireEvent.click(tile);
    expect(useSimulationStore.getState().blockStates[id] ?? "not_started").toBe(before);
    expect(useUiStore.getState().detailId).toBe(id);
    fireEvent.contextMenu(tile);
    expect(useSimulationStore.getState().blockStates[id]).not.toBe(before);
  });
});

describe("the easiest attack path", () => {
  const vById = new Map(model.vectors.map((v) => [v.id, v]));
  const marksFor = (oc: number) => {
    act(() => useSimulationStore.getState().setAdversaryOc(oc));
    const score = deriveScore(useSimulationStore.getState());
    const shown = shownApproach(score, null)!;
    return { score, shown, marks: stepMarks(shown, score.catalogue, score.effectiveStates, (b) => blockColumn(b, vById)) };
  };

  it("is off by default, on the map and By stage", () => {
    const { container } = render(
      <div>
        <ClusterMap />
        <StageMatrix />
      </div>
    );
    expect(container.querySelectorAll("[data-ring], [data-path-role], [data-path-line]")).toHaveLength(0);
    expect(container.querySelector("[data-path-shown]")).toBeNull();
  });

  it("marks each step on the map, with no numbers: a ring on the block that would stop it, and a line from outside to the weights and out", () => {
    for (const oc of [3, 4]) {
      const { shown, marks } = marksFor(oc);
      act(() => useUiStore.getState().setShowPath(true));
      const { container, unmount } = render(<ClusterMap />);
      expect(container.querySelector("[data-path-shown]")!.getAttribute("data-path-shown")).toBe(shown.id);
      expect(container.querySelectorAll("[data-path-line] path").length, `OC${oc}`).toBeGreaterThan(2);
      for (const m of marks.filter((x) => x.markId)) {
        const ring = container.querySelector(`[data-path-marks] [data-ring]`);
        expect(ring, `OC${oc}`).not.toBeNull();
        const label = container.querySelector(`[data-block-id="${m.markId}"]`)!.getAttribute("aria-label")!;
        expect(label, m.markId!).toMatch(/easiest attack path/);
      }
      const kinds = Array.from(container.querySelectorAll("[data-path-marks] [data-ring]")).map((r) => r.getAttribute("data-ring"));
      for (const m of marks.filter((x) => x.markId)) expect(kinds, `OC${oc}`).toContain(m.kind);
      // No step numbers anywhere.
      expect(container.querySelectorAll("[data-path-step]")).toHaveLength(0);
      unmount();
      act(() => useUiStore.getState().setShowPath(false));
    }
  });

  it("is the same highlight By stage, for the header's tier, and the rail names the same path", () => {
    for (const oc of [2, 3, 4]) {
      const { score, shown, marks } = marksFor(oc);
      act(() => useUiStore.getState().setShowPath(true));
      const { container, getByTestId, unmount } = render(
        <div>
          <div data-testid="matrix">
            <StageMatrix />
          </div>
          <VerdictRail />
        </div>
      );
      // Marks, not lines, and no numbers.
      expect(getByTestId("matrix").querySelectorAll("[data-path-line], [data-path-step]")).toHaveLength(0);
      const roles = new Map(
        Array.from(container.querySelectorAll<HTMLElement>("[data-path-role]")).map((el) => [el.dataset.blockId!, el.dataset.pathRole!])
      );
      for (const m of marks.filter((x) => x.markId)) expect(["held", "open", "weak"], `${m.markId}`).toContain(roles.get(m.markId!));
      for (const m of marks) for (const id of m.slowing) expect(roles.has(id), id).toBe(true);
      // Blocks off the path fade.
      const off = Array.from(container.querySelectorAll<HTMLElement>("[data-block-id]")).filter((el) => !el.dataset.pathRole);
      expect(off.length).toBeGreaterThan(0);
      for (const el of off) expect(el.style.opacity).toBe("0.35");
      const rail = getByTestId("gets-through").textContent!;
      expect(rail).toMatch(score.tiers[oc - 1].band === "usually fails" ? `OC${oc} usually fails. Its easiest way in would be` : `OC${oc}'s easiest way in is`);
      expect(rail).toContain(approachName(shown.id, shown.name));
      unmount();
      act(() => useUiStore.getState().setShowPath(false));
    }
  });

  it("is toggled from the view bar, which says which path it is", () => {
    act(() => useSimulationStore.getState().setAdversaryOc(4));
    const { getByTestId, queryByTestId } = render(<ViewBar />);
    const toggle = getByTestId("path-toggle");
    expect(toggle.textContent).toContain("Show the easiest attack path");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(queryByTestId("path-caption")).toBeNull();
    fireEvent.click(toggle);
    expect(useUiStore.getState().showPath).toBe(true);
    expect(getByTestId("path-caption").textContent).toMatch(/OC4's easiest path: /);
    fireEvent.click(toggle);
    expect(useUiStore.getState().showPath).toBe(false);
  });

  it("is shown on the map from the rail's link, which then says where it is drawn", () => {
    act(() => {
      useSimulationStore.getState().setAdversaryOc(4);
      useUiStore.getState().setCatalogueView("matrix");
    });
    const { getByTestId, queryByTestId, getByText } = render(<VerdictRail />);
    const link = getByTestId("show-path-on-map");
    expect(link.textContent).toBe("show it on the map");
    fireEvent.click(link);
    const ui = useUiStore.getState();
    expect(ui.showPath).toBe(true);
    expect(ui.tab).toBe("catalogue");
    expect(ui.catalogueView).toBe("clusters");
    expect(queryByTestId("show-path-on-map")).toBeNull();
    expect(getByText("drawn on the map")).toBeTruthy();
    act(() => useUiStore.getState().setShowPath(false));
  });
});

describe("a block's details panel", () => {
  function MapAndPanel() {
    return (
      <div>
        <ClusterMap />
        <BlockPanel />
      </div>
    );
  }

  it("opens on click (spending nothing) with what it is, cost, lead time, state, counters, requires and enhances", () => {
    const { container, getByTestId } = render(<MapAndPanel />);
    const id = "NET-01";
    const before = { ...useSimulationStore.getState().blockStates };
    fireEvent.click(container.querySelector(`[data-block-id="${id}"]`)!);
    expect(useSimulationStore.getState().blockStates).toEqual(before);
    expect(useUiStore.getState().detailId).toBe(id);
    const panel = getByTestId("block-panel");
    expect(panel.getAttribute("aria-label")).toBe("Details: Air gap");
    expect(getByTestId("panel-what").textContent).toBe("Complete network isolation from external networks.");
    for (const w of ["Cost", "$50–150M upfront", "Lead time", "12–24 mo", "State", "Counters", "Remote intrusion", "Requires", "Enhances", "Weight enclave"])
      expect(panel.textContent, w).toContain(w);
    for (const b of ["Fund one step", "Step back", "Close"]) expect(within(panel).getByRole("button", { name: b })).toBeTruthy();
    // Nothing floats over the map: no card, no tip.
    expect(container.querySelector('[role="dialog"], [role="tooltip"]')).toBeNull();
  });

  it("holds the rest of the old drawer in folds, folded at first, that stay open from block to block", () => {
    useUiStore.setState({ detailId: "NET-01" });
    const { getByTestId, getByRole } = render(<BlockPanel />);
    const panel = getByTestId("block-panel");
    const folds = Array.from(panel.querySelectorAll("[data-fold]")).map((f) => f.getAttribute("data-fold"));
    expect(folds).toEqual(["what", "state", "cost", "needs", "enhances", "counters", "work", "today", "questions"].filter((f) => folds.includes(f)));
    for (const f of ["what", "state", "cost", "counters", "work", "today"]) expect(folds, f).toContain(f);
    // Folded: the heading says so and the body is hidden (still in the page).
    const today = getByRole("button", { name: /Where labs are today/ });
    expect(today.getAttribute("aria-expanded")).toBe("false");
    const body = document.getElementById(today.getAttribute("aria-controls")!)!;
    expect(body.hidden).toBe(true);
    expect(body.textContent).toMatch(/Deployed by: /);
    fireEvent.click(today);
    expect(today.getAttribute("aria-expanded")).toBe("true");
    expect(body.hidden).toBe(false);
    // Another block keeps the fold open.
    act(() => useUiStore.getState().openDetail("PER-04"));
    expect(getByRole("button", { name: /Where labs are today/ }).getAttribute("aria-expanded")).toBe("true");
    expect(getByTestId("block-panel").getAttribute("aria-label")).toBe("Details: Deep vetting");
  });

  it("funds one step and steps back from its buttons; a link switches it; Escape and Close close it, focus back on the block", () => {
    const { container, getByTestId, queryByTestId } = render(<MapAndPanel />);
    const id = "PER-04";
    const before = useSimulationStore.getState().blockStates[id] ?? "not_started";
    const hex = container.querySelector<SVGGElement>(`[data-block-id="${id}"]`)!;
    fireEvent.keyDown(hex, { key: "Enter" });
    const panel = getByTestId("block-panel");
    expect(document.activeElement).toBe(panel);
    fireEvent.click(within(panel).getByRole("button", { name: "Fund one step" }));
    expect(useSimulationStore.getState().blockStates[id]).not.toBe(before);
    fireEvent.click(within(getByTestId("block-panel")).getByRole("button", { name: "Step back" }));
    expect(useSimulationStore.getState().blockStates[id] ?? "not_started").toBe(before);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(queryByTestId("block-panel")).toBeNull();
    expect(document.activeElement).toBe(hex);
    // Another block switches it; Close closes it.
    fireEvent.click(hex);
    fireEvent.click(container.querySelector(`[data-block-id="NET-01"]`)!);
    expect(useUiStore.getState().detailId).toBe("NET-01");
    fireEvent.click(within(getByTestId("block-panel")).getByRole("button", { name: "Weight enclave" }));
    expect(getByTestId("block-panel").getAttribute("aria-label")).toMatch(/^Details: /);
    expect(useUiStore.getState().detailId).not.toBe("NET-01");
    const shown = useUiStore.getState().detailId!;
    fireEvent.click(within(getByTestId("block-panel")).getByRole("button", { name: "Close" }));
    expect(queryByTestId("block-panel")).toBeNull();
    expect(document.activeElement).toBe(container.querySelector(`[data-block-id="${shown}"]`));
  });

  it("rings the selected block and draws its requires and enhances lines", () => {
    const { container } = render(<ClusterMap />);
    const rings = () => container.querySelectorAll('[data-block-id="NET-01"] > path[stroke="var(--ink)"]:not([stroke-dasharray])').length;
    const plain = rings();
    expect(container.querySelectorAll("[data-relation]")).toHaveLength(0);
    act(() => useUiStore.getState().openDetail("NET-01"));
    expect(rings()).toBe(plain + 1);
    expect(container.querySelectorAll("[data-relation]").length).toBeGreaterThan(0);
  });

  it("right-click funds one step, as in v1, and there is no ⋯ on any block", () => {
    const { container } = render(
      <div>
        <ClusterMap />
        <StageMatrix />
      </div>
    );
    expect(container.textContent).not.toContain("⋯");
    const id = "PHY-03";
    const before = useSimulationStore.getState().blockStates[id] ?? "not_started";
    fireEvent.contextMenu(container.querySelector(`svg [data-block-id="${id}"]`)!);
    expect(useSimulationStore.getState().blockStates[id]).not.toBe(before);
  });

  it("warns before a step would land past the budget", () => {
    act(() => useSimulationStore.getState().setSlider("budget_millions", 1));
    useUiStore.setState({ detailId: "PHY-01" });
    const { getByTestId } = render(<BlockPanel />);
    expect(getByTestId("panel-past-budget").textContent).toMatch(/Past your budget/);
  });
});

describe("the status line under the map", () => {
  const line = (root: ParentNode) => root.querySelector('[data-testid="map-status"]')!.textContent ?? "";

  it("names the block under the pointer: name, what it is, cost and state; with none, how to use one", async () => {
    const { container } = render(
      <div>
        <ClusterMap />
        <MapStatus />
      </div>
    );
    expect(line(container)).toMatch(/^Point at a block to see it here\. Click it for its details beside the map; right-click funds one step\.$/);
    const hex = container.querySelector(`[data-block-id="NET-01"]`)!;
    fireEvent.pointerEnter(hex);
    const said = line(container);
    for (const w of ["Air gap", "Complete network isolation from external networks.", "$50–150M", STATE_WORDS[useSimulationStore.getState().blockStates["NET-01"] ?? "not_started"]])
      expect(said, w).toContain(w);
    // Nothing floats over the map.
    expect(container.querySelector('[role="tooltip"], [role="dialog"]')).toBeNull();
    fireEvent.pointerLeave(hex);
    await act(() => new Promise((r) => setTimeout(r, HOVER_LINGER_MS + 30)));
    expect(line(container)).toMatch(/^Point at a block/);
  });

  it("names the block with the keyboard focus too, on the map and By stage", () => {
    const { container } = render(
      <div>
        <ClusterMap />
        <StageMatrix />
        <MapStatus />
      </div>
    );
    act(() => container.querySelector<SVGGElement>(`svg [data-block-id="PER-04"]`)!.focus());
    expect(line(container)).toMatch(/^Deep vetting/);
    act(() => container.querySelector<HTMLElement>(`[data-matrix-body] [data-block-id="NET-01"] button`)!.focus());
    expect(line(container)).toMatch(/^Air gap/);
    act(() => (document.activeElement as HTMLElement).blur());
    expect(line(container)).toMatch(/^Point at a block/);
    fireEvent.pointerEnter(container.querySelector(`[data-matrix-body] [data-block-id="PHY-01"]`)!);
    expect(line(container).startsWith(blockName("PHY-01", blocks.find((b) => b.id === "PHY-01")!.name))).toBe(true);
  });
});

describe("the clusters", () => {
  it("render the same blocks", () => {
    const { container } = render(<ClusterMap />);
    expect(shownIds(container)).toEqual(today);
  });
});

describe("blocks past the budget line", () => {
  it("are drawn as built today, the rest hatched, and say why, on the map and By stage", () => {
    act(() => {
      for (const b of blocks) useSimulationStore.getState().setBlockState(b.id, "deployed");
      useSimulationStore.getState().setSlider("budget_millions", 50);
    });
    const score = deriveScore(useSimulationStore.getState());
    const unfunded = [...score.budgetExceededIds];
    expect(unfunded.length).toBeGreaterThan(5);
    const map = render(<ClusterMap />);
    for (const id of unfunded.slice(0, 5)) {
      const hex = map.container.querySelector(`[data-block-id="${id}"]`)!;
      const label = hex.getAttribute("aria-label")!;
      // Drawn and named as it actually is, not as set...
      expect(label, id).toContain(STATE_WORDS[score.effectiveStates[id]].toLowerCase());
      expect(label, id).toContain("You set it to deployed, but it is past the budget line, so it is not built beyond today.");
      // ...with the part set but not built hatched, and no native title.
      expect(hex.querySelector("[data-planned]"), id).not.toBeNull();
      expect(hex.querySelector("title"), id).toBeNull();
    }
    map.unmount();
    const matrix = render(<StageMatrix />);
    for (const id of unfunded.slice(0, 5)) {
      const button = matrix.container.querySelector(`[data-block-id="${id}"] button`)!;
      expect(button.getAttribute("aria-label"), id).toContain("past the budget line");
      expect(button.querySelector("[data-planned]"), id).not.toBeNull();
    }
  });
});

describe("choke points", () => {
  it("are said in words, in the label and in the details panel, not drawn", () => {
    const score = deriveScore(useSimulationStore.getState());
    const chokes = blocks.filter((b) => chokeCount(score, b.id) >= 3);
    expect(chokes.length).toBeGreaterThan(0);
    const { container } = render(<StageMatrix />);
    for (const b of chokes) {
      const n = chokeCount(score, b.id);
      const button = container.querySelector(`[data-block-id="${b.id}"] button`)!;
      expect(button.getAttribute("aria-label"), b.id).toContain(`Counters an attack on the easiest path of ${n} ways in`);
    }
    // No numbered badge on any tile.
    expect(container.querySelectorAll(".border-signal.text-signal-ink")).toHaveLength(0);
    cleanup();
    useUiStore.setState({ detailId: chokes[0].id });
    const panel = render(<BlockPanel />);
    expect(panel.getByTestId("panel-choke").textContent).toBe(`Counters an attack on the easiest path of ${chokeCount(score, chokes[0].id)} ways in.`);
  });
});

describe("the legend", () => {
  it("matches what the map draws on one line, with a Key that defines each mark in a line", () => {
    useUiStore.setState({ keyOpen: false });
    const { getByRole, getByLabelText, queryByTestId, getByTestId } = render(<Legend />);
    const legend = getByLabelText("Legend");
    // Colour is the type; fill is how far built, all five states; the hourglass.
    expect(getByTestId("legend-types").textContent).toBe("hard stopprobabilistichybrid");
    expect(getByTestId("legend-states").querySelectorAll("svg")).toHaveLength(5);
    expect(legend.textContent).toMatch(/not started → mature/);
    expect(getByTestId("legend-start-now").querySelector("svg path")).not.toBeNull();
    // Hatching is on the line only while a block is set but not built.
    expect(queryByTestId("legend-planned")).toBeNull();
    // Choke points are said in words (label, details panel), not drawn or keyed.
    expect(legend.textContent).not.toMatch(/choke/i);
    expect(queryByTestId("legend-key")).toBeNull();
    fireEvent.click(getByRole("button", { name: "Key" }));
    const key = getByTestId("legend-key");
    for (const w of ["Hard stop", "Probabilistic", "Hybrid", "Not started", "Investing", "Implementing", "Deployed", "Mature", "Hatched", "Start now", "Requires", "Enhances", "would stop a step if built"])
      expect(key.textContent, w).toContain(w);
  });

  it("shows the hatch once a block is past the budget", () => {
    act(() => {
      useSimulationStore.getState().setSlider("budget_millions", 1);
      useSimulationStore.getState().setBlockState("PHY-01", "deployed");
    });
    const { getByTestId } = render(<Legend />);
    expect(getByTestId("legend-planned").textContent).toBe("set, not built");
  });
});

describe("the views", () => {
  it("read Map | By stage | More views, with Approaches and Race behind More views", () => {
    const { getByRole, queryByRole } = render(<ViewBar />);
    expect(getByRole("radio", { name: "Map" }).getAttribute("aria-checked")).toBe("true");
    expect(getByRole("radio", { name: "By stage" })).toBeTruthy();
    expect(queryByRole("tab", { name: "Approaches" })).toBeNull();
    fireEvent.click(getByRole("button", { name: /More views/ }));
    fireEvent.click(getByRole("menuitem", { name: /Approaches/ }));
    expect(useUiStore.getState().tab).toBe("approaches");
    expect(getByRole("button", { name: /More views: Approaches/ })).toBeTruthy();
    fireEvent.click(getByRole("radio", { name: "Map" }));
    expect(useUiStore.getState().tab).toBe("catalogue");
  });

  it("Approaches says which measure each word is: the lane alone, the rail's tier all together", () => {
    act(() => useSimulationStore.getState().setAdversaryOc(4));
    const { getByTestId, container } = render(<ApproachLanes />);
    const score = deriveScore(useSimulationStore.getState());
    const note = getByTestId("approaches-measure").textContent!;
    expect(note).toContain("that approach alone");
    expect(note).toContain(score.tiers[3].band);
    expect(container.textContent).toContain("This way alone");
  });
});

describe("the verdict rail", () => {
  it("states each tier in band words, and the own model on its own meter outside the SL", () => {
    const { getByTestId } = render(<VerdictRail />);
    const ladder = getByTestId("tier-ladder");
    const rows = Array.from(ladder.querySelectorAll("li"));
    expect(rows).toHaveLength(5); // OC1–OC5: human attackers only (D32)
    const score = deriveScore(useSimulationStore.getState());
    score.tiers.forEach((t, i) => expect(rows[i].textContent).toContain(t.band));
    for (const row of rows) expect(BAND_WORDS.some((w) => row.textContent!.includes(w))).toBe(true);
    expect(ladder.textContent).not.toMatch(/own model/i);
    // The rogue-AI meter: the band if misaligned, and overall this year.
    const meter = getByTestId("rogue-ai-meter");
    expect(meter.textContent).toContain("Rogue AI");
    expect(meter.textContent).toContain(score.rogueAi.band);
    expect(getByTestId("rogue-ai-overall").textContent).toContain(score.rogueAi.overallDetail);
  });

  it("notes what SL5 needs while the model is served publicly, and not otherwise", () => {
    useSimulationStore.setState({ modelServedExternally: true });
    const served = render(<VerdictRail />);
    expect(served.getByTestId("served-note").textContent).toMatch(/Served on a public API: SL5 here needs research/);
    served.unmount();
    useSimulationStore.setState({ modelServedExternally: false });
    const kept = render(<VerdictRail />);
    expect(kept.queryByTestId("served-note")).toBeNull();
    kept.unmount();
    useSimulationStore.setState({ modelServedExternally: true });
  });

  it("keeps three answers on screen and folds the rest under More, remembered in this browser", () => {
    act(() => useUiStore.getState().setMoreOpen(false));
    const { getByTestId, queryByTestId, getByRole } = render(<VerdictRail />);
    // Always: your level in a sentence, who gets through, what still gets through.
    expect(getByTestId("sl-level")).toBeTruthy();
    expect(getByTestId("sl-sentence").textContent).toMatch(/^You (usually|don't yet)/);
    expect(getByTestId("tier-ladder")).toBeTruthy();
    expect(getByTestId("verdict-rail").textContent).toContain("What still gets through");
    // Always too: the money under the level, and the last change.
    expect(getByTestId("budget-spent").textContent).toMatch(/^Spent \$\d+M? of \$\d+(\.\d)?[MB]$/);
    expect(getByTestId("budget-note").textContent).toContain("New security money, 2026–2030, on top of today's posture");
    expect(getByTestId("last-change")).toBeTruthy();
    // Folded: the ranking, completeness, the meters, the served note.
    for (const id of ["next-defense", "rogue-ai-meter", "served-note"]) expect(queryByTestId(id), id).toBeNull();
    expect(getByTestId("verdict-rail").textContent).not.toContain("Program completeness");
    const more = getByRole("button", { name: /More/ });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(getByTestId("rogue-ai-meter")).toBeTruthy();
    expect(getByTestId("verdict-rail").textContent).toContain("Outside the SL");
    // The scoring method lives in Advanced settings, not on the rail.
    for (const id of ["rail-mode", "other-method"]) expect(queryByTestId(id), id).toBeNull();
    expect(localStorage.getItem(RAIL_MORE_KEY)).toBe("1");
  });

  it("shows the level as one bar from this level to the next, labelled at both ends", () => {
    const { getByTestId } = render(<VerdictRail />);
    const { sl } = deriveScore(useSimulationStore.getState());
    const bar = getByTestId("level-bar");
    expect(bar.textContent).toBe(`SL${sl.level}SL${sl.level + 1}`);
    expect(getByTestId("level-bar-fill").style.width).toBe(`${(sl.value - sl.level) * 100}%`);
    // The five squares are gone.
    expect(getByTestId("sl-block").querySelectorAll("rect")).toHaveLength(0);
  });

  it("drops the scenario sentence no story can play", () => {
    const { getByTestId } = render(<VerdictRail />);
    expect(getByTestId("verdict-rail").textContent).not.toContain("Told as a scenario");
  });

  it("warns outside the fold when the posture is over budget", () => {
    act(() => useUiStore.getState().setMoreOpen(false));
    const ids = blocks.map((b) => b.id);
    act(() => {
      for (const id of ids) useSimulationStore.getState().setBlockState(id, "deployed");
      useSimulationStore.getState().setSlider("budget_millions", 50);
    });
    const { getByTestId } = render(<VerdictRail />);
    expect(getByTestId("budget-warning").textContent).toMatch(/Over budget: \d+ blocks are past the budget line/);
  });

  it("states the level in one plain sentence", () => {
    expect(levelSentence(2, false, 4)).toBe("You usually stop attackers up to OC2; your OC4 adversary needs SL4.");
    expect(levelSentence(3, true, 3)).toBe("You usually stop attackers up to OC3, only just; that covers your OC3 adversary.");
    expect(levelSentence(0, false, 4)).toBe("You don't yet usually stop even OC1 attackers; your OC4 adversary needs SL4.");
    expect(levelSentence(1, false, 1)).toBe("You usually stop OC1 attackers; that covers your OC1 adversary.");
    expect(levelSentence(5, false, 5)).toBe("You usually stop every attacker tier, OC5 included.");
  });

  it("shows the level as a level, with the decimal only in its tooltip", () => {
    const { getByTestId } = render(<VerdictRail />);
    const sl = getByTestId("sl-level");
    const { sl: result } = deriveScore(useSimulationStore.getState());
    expect(sl.textContent).toBe(`SL${result.level}`);
    expect(sl.getAttribute("title")).toContain(result.value.toFixed(2));
  });
});

describe("next defense to fund", () => {
  it("never lists a block the programme already funds", () => {
    // A prerequisite-free block the lab doesn't run yet, advanced one step: it
    // is in the funding queue, so finishing it costs nothing new. The review
    // found the list recommending such blocks, marked "already funded".
    const { blockStates } = useSimulationStore.getState();
    const before = recommendInvestments(postureInput(useSimulationStore.getState()));
    const id = before.candidates.find(
      (c) => c.prerequisites.length === 0 && (blockStates[c.block.id] ?? "not_started") === "not_started"
    )!.block.id;
    act(() => useSimulationStore.getState().setBlockState(id, "implementing"));
    // The ranking itself still knows the free finish (the greedy story plan uses it)…
    const all = recommendInvestments(postureInput(useSimulationStore.getState()));
    expect(all.candidates.some((c) => c.block.id === id)).toBe(true);
    // …but new money only drops it, before the limit.
    const fresh = recommendInvestments(postureInput(useSimulationStore.getState()), { newOnly: true, limit: 3 });
    expect(fresh.candidates).toHaveLength(3);
    for (const c of fresh.candidates) expect(c.costs.every((x) => x.alreadyFunded), c.block.id).toBe(false);
    const { getByTestId } = render(<VerdictRail />);
    const rows = Array.from(getByTestId("next-defense").querySelectorAll("li"));
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.querySelector(".font-plex")?.textContent).not.toBe(id);
      expect(row.textContent).not.toContain("already funded");
      expect(row.textContent).toMatch(/\$/);
    }
  });
});

/** All reader-facing text: content, plus hover and screen-reader attributes.
 * Research prose quoted from the data (`data-prose`, in the details panel) is
 * allowed to cite measured figures; the model's own numbers never are. With
 * `exemptCoverageShares`, the coverage-mode shares of controls built
 * (`data-coverage-share`) are left out too: shares of controls, not
 * probabilities, and the only percentages the UI may print. */
function readerText(root: HTMLElement, { exemptCoverageShares = false } = {}): string {
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(exemptCoverageShares ? "[data-prose], [data-coverage-share]" : "[data-prose]").forEach((el) => el.remove());
  const attrs = Array.from(clone.querySelectorAll("*")).flatMap((el) =>
    ["title", "aria-label", "aria-valuetext"].map((a) => el.getAttribute(a) ?? "")
  );
  return [clone.textContent ?? "", ...attrs].join("\n");
}

describe("no percentages", () => {
  function Screen() {
    return (
      <div>
        <Header onShowHelp={() => {}} />
        <ViewBar />
        <StageMatrix />
        <ClusterMap />
        <MapStatus />
        <ApproachLanes />
        <RaceView />
        <VerdictRail />
        <BottomDock />
        <BlockPanel />
        <ParametersDrawer />
      </div>
    );
  }

  it("appear nowhere in the main UI, its drawers or its hover text, in attack-path mode", () => {
    expect(useSimulationStore.getState().scoringMode).toBe("paths");
    useUiStore.setState({ detailId: "NET-01" });
    const { container, rerender } = render(<Screen />);
    expect(container.querySelector("[data-coverage-share]")).toBeNull();
    expect(readerText(container)).not.toMatch(/%/);
    // The advanced settings drawer replaces the details panel.
    act(() => useUiStore.getState().setParamsOpen(true));
    rerender(<Screen />);
    expect(readerText(container)).not.toMatch(/%/);
    // The bottom panel, on either tab, with and without a story.
    for (const panel of ["parameters", "timeline"] as const) {
      act(() => useUiStore.getState().setPanel(panel));
      rerender(<Screen />);
      expect(readerText(container), panel).not.toMatch(/%/);
    }
    act(() => usePlaybackStore.getState().startScript(SCRIPTS.find((s) => s.type === "scripted")!));
    act(() => usePlaybackStore.getState().setPlaybackT(3));
    rerender(<Screen />);
    expect(readerText(container), "story").not.toMatch(/%/);
    act(() => usePlaybackStore.getState().stop());
    // Every block's details, folds included, research-required blocks too.
    for (const b of blocks) {
      act(() => useUiStore.getState().openDetail(b.id));
      rerender(<BlockPanel />);
      expect(readerText(container), b.id).not.toMatch(/%/);
    }
  }, 30_000); // renders the whole screen several times; slow on CI runners

  it("in coverage mode, appear only in the shares of controls built", () => {
    act(() => useSimulationStore.getState().setScoringMode("coverage"));
    useUiStore.setState({ detailId: "NET-01" });
    const { container, rerender, getByTestId } = render(<Screen />);
    // The rail's coverage list and the matrix's category headers carry them...
    expect(getByTestId("coverage-list").textContent).toMatch(/\d+% coverage/);
    const shares = Array.from(container.querySelectorAll("[data-coverage-share]"));
    expect(shares.length).toBeGreaterThan(1);
    for (const el of shares) expect(el.textContent).toMatch(/% coverage/);
    // ...and nothing else does: no tier, meter or tooltip turns into a percentage.
    expect(readerText(container, { exemptCoverageShares: true })).not.toMatch(/%/);
    act(() => useUiStore.getState().setParamsOpen(true));
    rerender(<Screen />);
    expect(readerText(container, { exemptCoverageShares: true })).not.toMatch(/%/);
  });
});

describe("storage keys", () => {
  it("v2 saves under its own keys and never writes v1's", () => {
    act(() => useSimulationStore.getState().setYear(2027));
    act(() => useSimulationStore.getState().saveScenario("mine"));
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(localStorage.getItem(SCENARIOS_KEY)).not.toBeNull();
    expect(STORAGE_KEY).toBe("sl5v2-state");
    expect(SCENARIOS_KEY).toBe("sl5v2-scenarios");
    for (const old of ["sl5-state", "sl5-scenarios", "sl5_intro_seen"]) expect(localStorage.getItem(old)).toBeNull();
  });

  it("a story never overwrites the reader's saved posture", () => {
    act(() => useSimulationStore.getState().setYear(2028));
    const mine = localStorage.getItem(STORAGE_KEY);
    expect(mine).not.toBeNull();
    act(() => usePlaybackStore.getState().startScript(SCRIPTS.find((s) => s.type === "scripted")!));
    act(() => usePlaybackStore.getState().setPlaybackT(3));
    expect(localStorage.getItem(STORAGE_KEY)).toBe(mine);
    act(() => usePlaybackStore.getState().stop());
    expect(localStorage.getItem(STORAGE_KEY)).toBe(mine);
    expect(useSimulationStore.getState().year).toBe(2028);
  });
});
