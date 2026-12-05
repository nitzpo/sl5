// @vitest-environment jsdom
//
// The header that reads right at 1000px, the summary bar that stands in for
// the rail below 1200px, the rail's "?" definitions, the timeline strip's
// "SL5 possible" marker, About, and present mode's keys.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act, screen, within } from "@testing-library/react";
import { useSimulationStore } from "../../src/store/simulation";
import { useUiStore } from "../../src/store/ui";
import { deriveScore } from "../../src/store/derived";
import { Header } from "../../src/components/layout/Header";
import { RailSummary } from "../../src/components/layout/RailSummary";
import { VerdictRail } from "../../src/components/rail/VerdictRail";
import { TimelineStrip } from "../../src/components/timelapse/TimelineStrip";
import { AboutOverlay } from "../../src/components/overlays/AboutOverlay";
import { handlePresentKey } from "../../src/components/layout/use-present-mode";
import { GLOSSARY, GLOSSARY_ORDER } from "../../src/model/glossary";
import { sl5PossibleFrom, sl5PossibleWords } from "../../src/model/sl5-possible";
import { usePlaybackStore } from "../../src/timelapse/playback-store";
import { stopChangeTracking } from "../../src/store/last-change";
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
  useSimulationStore.setState({ dataLoaded: false, playbackActive: false, year: 2026, scoringMode: "paths", adversaryOc: 4 });
  useSimulationStore.getState().loadData(blocks, model, loadWorldState().oc_definitions);
  useUiStore.setState({ panel: null, paramsOpen: false, detailId: null, present: false, railOpen: false, moreOpen: false });
});
afterEach(() => {
  usePlaybackStore.getState().stop();
  cleanup();
});

describe("the header", () => {
  it("names the simulator, labels the adversary with its tier name, and selects it in ink", () => {
    render(<Header onShowHelp={() => {}} />);
    const header = screen.getByTestId("app-header");
    expect(header.textContent).toContain("Explorable");
    const label = screen.getByTestId("adversary-label");
    expect(label.textContent).toContain("Adversary");
    expect(label.textContent).toContain("Nation-state");
    const oc4 = screen.getByRole("radio", { name: /^OC4/ });
    expect(oc4.getAttribute("aria-checked")).toBe("true");
    // Red is for the attacker getting through, not for a selection.
    expect(oc4.className).not.toMatch(/signal/);
    expect(oc4.className).toMatch(/bg-select/);
    // The stories menu is "Stories", not "Scenarios".
    expect(screen.getByRole("button", { name: /^Stories/ })).toBeTruthy();
    expect(header.textContent).not.toMatch(/Scenarios/);
  });

  it("has a Present button, and in present mode a way out instead of Share and the rest", () => {
    render(<Header onShowHelp={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Present" }));
    expect(useUiStore.getState().present).toBe(true);
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Exit present mode" }));
    expect(useUiStore.getState().present).toBe(false);
  });
});

describe("the summary bar (below 1200px)", () => {
  it("says the level, the ladder in one line from the defender's side, and the budget", () => {
    render(<RailSummary />);
    const score = deriveScore(useSimulationStore.getState());
    expect(screen.getByTestId("summary-level").textContent).toBe(`SL${score.sl.level}`);
    const ladder = screen.getByTestId("summary-ladder").textContent!;
    for (const t of score.tiers) expect(ladder).toContain(`OC${t.tier}`);
    const stopped = score.tiers.filter((t) => t.band === "usually fails");
    if (stopped.length) expect(ladder).toContain(`You stop ${stopped.map((t) => `OC${t.tier}`).join(", ")}`);
    // New security money on top of today's posture: nothing spent at the start.
    expect(screen.getByTestId("summary-budget").textContent).toMatch(/\$\d+M? of \$1B/);
    expect(screen.getByTestId("rail-summary").textContent).not.toMatch(/%/);
  });

  it("says the last change in one line under them, with the money as the rail says it", () => {
    stopChangeTracking();
    render(<RailSummary />);
    expect(screen.getByTestId("summary-budget").textContent).toMatch(/^Spent \$0 of \$1B/);
    expect(screen.getByTestId("summary-change").textContent).toBe("Last change: none yet. Fund a block on the map, or move a setting.");
    act(() => useSimulationStore.getState().stepBlockState("DEC-01", 1));
    expect(screen.getByTestId("summary-change-what").textContent).toMatch(/^Deception & decoys → investing \(\$\d+M\)\.$/);
    expect(screen.getByTestId("summary-change-result").textContent).toMatch(/SL\d/);
    stopChangeTracking();
  });

  it("opens and folds the full rail", () => {
    render(<RailSummary />);
    fireEvent.click(screen.getByRole("button", { name: /Show the rail/ }));
    expect(useUiStore.getState().railOpen).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Hide the rail/ }));
    expect(useUiStore.getState().railOpen).toBe(false);
  });
});

describe("the rail's words", () => {
  it("opens a one-line definition in place with a “?”, no hover needed", () => {
    render(<VerdictRail />);
    expect(screen.queryByTestId("term-definitions")).toBeNull();
    const toggle = screen.getByRole("button", { name: /What is: OC tier/ });
    fireEvent.click(toggle);
    const defs = screen.getByTestId("term-definitions");
    expect(defs.textContent).toContain(GLOSSARY.oc.definition);
    expect(defs.textContent).toContain(GLOSSARY.contested.definition);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(screen.queryByTestId("term-definitions")).toBeNull();
    // Your level and the path have theirs too.
    expect(screen.getByRole("button", { name: /What is: SL \(security level\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /What is: Approach, Attack path, Stage/ })).toBeTruthy();
  });

  it("in present mode keeps the level and who gets through, and drops the rest", () => {
    render(<VerdictRail present />);
    expect(screen.getByTestId("sl-block")).toBeTruthy();
    expect(screen.getByTestId("tier-ladder")).toBeTruthy();
    expect(screen.queryByTestId("rail-more")).toBeNull();
    expect(screen.queryByTestId("gets-through")).toBeNull();
  });
});

describe("the timeline strip", () => {
  it("marks the earliest SL5 if everything starts now, from the engine", async () => {
    render(<TimelineStrip />);
    // The world lines are computed a beat after the first paint.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    const s = useSimulationStore.getState();
    const want = sl5PossibleFrom({ blocks, model, world: { sliders: s.sliders, modelServedExternally: s.modelServedExternally, servingTrigger: s.servingTrigger } });
    expect(screen.getByTestId("strip-sl5").textContent).toContain(sl5PossibleWords(want.year));
    // The stories as faint lines, one each.
    expect(screen.getAllByTestId("strip-story-line")).toHaveLength(SCRIPTS.filter((x) => x.type === "scripted").length);
    expect(screen.getByTestId("timeline-strip").textContent).not.toMatch(/%/);
  });

  it("folds to one line on a short window: your level in words, or the story's words, and a way to the full chart", async () => {
    const { unmount } = render(<TimelineStrip folded />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    const strip = screen.getByTestId("timeline-strip");
    expect(strip.hasAttribute("data-folded")).toBe(true);
    expect(strip.textContent).toMatch(/^Your level held as it is: SL\d now, SL\d in 2030, SL\d in 2035/);
    expect(strip.querySelector("svg")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Show the timeline/ }));
    expect(useUiStore.getState().panel).toBe("timeline");
    unmount();
    const script = SCRIPTS.find((x) => x.id === "proactive-program")!;
    act(() => usePlaybackStore.getState().startScript(script));
    act(() => usePlaybackStore.getState().pause());
    act(() => usePlaybackStore.getState().setPlaybackT(2029.5 - 2026));
    render(<TimelineStrip folded />);
    expect(screen.getByTestId("strip-words").textContent).toBe(usePlaybackStore.getState().currentAnnotation);
  });

  it("shows only the playing story, with its words on top", () => {
    const script = SCRIPTS.find((x) => x.id === "proactive-program")!;
    act(() => usePlaybackStore.getState().startScript(script));
    act(() => usePlaybackStore.getState().pause());
    act(() => usePlaybackStore.getState().setPlaybackT(2029.5 - 2026));
    render(<TimelineStrip />);
    expect(screen.getByTestId("timeline-caption").textContent).toBe(usePlaybackStore.getState().currentAnnotation);
    expect(screen.queryByTestId("strip-story-line")).toBeNull();
    expect(screen.queryByTestId("strip-sl5")).toBeNull();
  });

  it("ends a story with its takeaway, Replay and Back to my posture", () => {
    const script = SCRIPTS.find((x) => x.id === "proactive-program")!;
    act(() => usePlaybackStore.getState().startScript(script));
    act(() => usePlaybackStore.getState().pause());
    act(() => usePlaybackStore.getState().setPlaybackT(2035 - 2026));
    render(<TimelineStrip />);
    const end = screen.getByTestId("story-takeaway");
    expect(end.textContent).toMatch(/^2035: SL\d/);
    fireEvent.click(within(end).getByRole("button", { name: "Back to my posture" }));
    expect(usePlaybackStore.getState().state).toBe("idle");
  });
});

describe("About", () => {
  it("lists the glossary and credits the author small, at the bottom", () => {
    render(<AboutOverlay onClose={() => {}} />);
    const glossary = screen.getByTestId("glossary");
    for (const id of GLOSSARY_ORDER) expect(glossary.textContent).toContain(GLOSSARY[id].label);
    const credit = screen.getByTestId("about-credit");
    expect(credit.textContent).toBe("Made by Nitzan Pomerantz");
    expect(credit.className).toMatch(/text-\[12px\]/);
    const dialog = screen.getByRole("dialog");
    expect(dialog.lastElementChild).toBe(credit);
  });
});

describe("present mode's keys", () => {
  const key = (k: string, target: EventTarget | null = document.body) =>
    handlePresentKey({ key: k, target, altKey: false, ctrlKey: false, metaKey: false });

  it("Space starts the Proactive Program, then plays and pauses it", () => {
    useUiStore.getState().setPresent(true);
    act(() => void key(" "));
    expect(usePlaybackStore.getState().activeScript?.id).toBe("proactive-program");
    expect(usePlaybackStore.getState().state).toBe("playing");
    act(() => void key(" "));
    expect(usePlaybackStore.getState().state).toBe("paused");
    act(() => void key(" "));
    expect(usePlaybackStore.getState().state).toBe("playing");
  });

  it("← and → step the story, pausing it; without one they move the year", () => {
    expect(key("ArrowRight")).toBe(true);
    expect(useSimulationStore.getState().year).toBe(2027);
    key("ArrowLeft");
    key("ArrowLeft");
    expect(useSimulationStore.getState().year).toBe(2025);
    act(() => usePlaybackStore.getState().startScript(SCRIPTS.find((x) => x.id === "proactive-program")!));
    act(() => void key("ArrowRight"));
    expect(usePlaybackStore.getState().state).toBe("paused");
    expect(usePlaybackStore.getState().playbackT).toBeGreaterThan(0);
  });

  it("Esc leaves present mode, unless a drawer is open; keys in a text field are the field's", () => {
    useUiStore.getState().setPresent(true);
    useUiStore.setState({ detailId: "NET-01" });
    expect(key("Escape")).toBe(false);
    expect(useUiStore.getState().present).toBe(true);
    useUiStore.setState({ detailId: null });
    expect(key("Escape")).toBe(true);
    expect(useUiStore.getState().present).toBe(false);
    const input = document.createElement("input");
    expect(key(" ", input)).toBe(false);
  });

  it("presenting shows the map with the panels closed", () => {
    useUiStore.setState({ tab: "race", catalogueView: "matrix", panel: "parameters" });
    useUiStore.getState().setPresent(true);
    const ui = useUiStore.getState();
    expect([ui.tab, ui.catalogueView, ui.panel]).toEqual(["catalogue", "clusters", null]);
  });
});
