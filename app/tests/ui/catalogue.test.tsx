// @vitest-environment jsdom
//
// Cheap component checks on the v2 main screen: the rail speaks in band words,
// no percentage reaches the reader (in coverage scoring mode, only the shares of
// controls built may), the matrix shows every block, and a research-required
// block says so.

import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { useSimulationStore } from "../../src/store/simulation";
import { RAIL_MORE_KEY, useUiStore } from "../../src/store/ui";
import { deriveScore, postureInput } from "../../src/store/derived";
import { recommendInvestments } from "../../src/utils/ciso-recommendations";
import { STORAGE_KEY, SCENARIOS_KEY } from "../../src/store/persistence";
import { StageMatrix } from "../../src/components/catalogue/StageMatrix";
import { ClusterMap } from "../../src/components/catalogue/ClusterMap";
import { VerdictRail } from "../../src/components/rail/VerdictRail";
import { Header } from "../../src/components/layout/Header";
import { ViewBar } from "../../src/components/layout/ViewBar";
import { ApproachLanes } from "../../src/components/approaches/ApproachLanes";
import { RaceView } from "../../src/components/race/RaceView";
import { BlockDrawer } from "../../src/components/detail/BlockDrawer";
import { ParametersDrawer } from "../../src/components/params/ParametersDrawer";
import { BottomDock } from "../../src/components/dock/BottomDock";
import { Legend } from "../../src/components/catalogue/Legend";
import { STAGE_STEP, blockColumn, chokeCount, pathAnchors, shownApproach } from "../../src/model/catalogue-layout";
import { STATE_WORDS, approachName } from "../../src/model/names";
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
  useUiStore.setState({ detailId: null, paramsOpen: false, focusApproach: null, highlightIds: [], moreOpen: true });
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

  it("names the controls that also counter rogue AI, read from their links, in the label and the drawer", () => {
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
      const drawer = render(<BlockDrawer />);
      expect(drawer.getByTestId("drawer-rogue-ai").textContent, id).toMatch(text);
      drawer.unmount();
    }
    useUiStore.setState({ detailId: "PHY-01" });
    const plain = render(<BlockDrawer />);
    expect(plain.queryByTestId("drawer-rogue-ai")).toBeNull();
  });

  it("clicking a tile advances its block, right-click steps it back", () => {
    const { container } = render(<StageMatrix />);
    const id = "PER-04";
    const before = useSimulationStore.getState().blockStates[id] ?? "not_started";
    const tile = container.querySelector(`[data-block-id="${id}"] button`)!;
    fireEvent.click(tile);
    expect(useSimulationStore.getState().blockStates[id]).not.toBe(before);
    fireEvent.contextMenu(tile);
    expect(useSimulationStore.getState().blockStates[id]).toBe(before);
  });
});

describe("the attack path in By stage", () => {
  it("numbers the blocks the engine picks for each step, for the header's tier, and the rail names the same path", () => {
    for (const oc of [2, 3, 4]) {
      act(() => useSimulationStore.getState().setAdversaryOc(oc));
      const score = deriveScore(useSimulationStore.getState());
      const shown = shownApproach(score, null)!;
      expect(shown, `OC${oc}`).toBeTruthy();
      const vById = new Map(model.vectors.map((v) => [v.id, v]));
      const anchors = pathAnchors(shown, score.catalogue, score.effectiveStates, (b) => blockColumn(b, vById));
      const { container, getByTestId, unmount } = render(
        <div>
          <div data-testid="matrix">
            <StageMatrix />
          </div>
          <VerdictRail />
        </div>
      );
      // Marks, not lines: no path overlay is drawn on the matrix.
      expect(getByTestId("matrix").querySelectorAll("svg.absolute")).toHaveLength(0);
      const marked = Array.from(container.querySelectorAll<HTMLElement>("[data-path-step]")).map((el) => ({
        id: el.closest<HTMLElement>("[data-block-id]")!.dataset.blockId,
        step: Number(el.dataset.pathStep),
        kind: el.dataset.pathKind,
      }));
      const expected = anchors
        .filter((a) => a.anchorId)
        .map((a) => ({ id: a.anchorId!, step: STAGE_STEP[a.stage], kind: a.kind ?? undefined }));
      expect(marked.length, `OC${oc}`).toBeGreaterThan(0);
      expect(marked.sort((a, b) => a.step - b.step)).toEqual(expected.sort((a, b) => a.step - b.step));
      // A gap says so in the tile's label.
      for (const a of anchors.filter((x) => x.kind === "gap" && x.anchorId)) {
        const label = container.querySelector(`[data-block-id="${a.anchorId}"] button`)!.getAttribute("aria-label")!;
        expect(label).toContain(`step ${STAGE_STEP[a.stage]} of the easiest attack path, a gap`);
      }
      // The rail describes the same approach, for the same tier.
      const rail = getByTestId("gets-through").textContent!;
      expect(rail).toMatch(score.tiers[oc - 1].band === "usually fails" ? `OC${oc} usually fails. Its easiest way in would be` : `OC${oc}'s easiest way in is`);
      expect(rail).toContain(approachName(shown.id, shown.name));
      unmount();
    }
  });
});

describe("the clusters", () => {
  it("render the same blocks", () => {
    const { container } = render(<ClusterMap />);
    expect(shownIds(container)).toEqual(today);
  });
});

describe("blocks past the budget line", () => {
  it("are drawn as built today, dashed, and say why, on the map and By stage", () => {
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
      expect(hex.querySelector("title")!.textContent, id).toContain("past the budget line");
      // ...with the dashed "waiting" ring.
      expect(hex.querySelector('path[stroke-dasharray="3 3"]'), id).not.toBeNull();
    }
    map.unmount();
    const matrix = render(<StageMatrix />);
    for (const id of unfunded.slice(0, 5)) {
      const button = matrix.container.querySelector(`[data-block-id="${id}"] button`)!;
      expect(button.getAttribute("aria-label"), id).toContain("past the budget line");
      expect(button.querySelector(".border-dashed"), id).not.toBeNull();
    }
  });
});

describe("choke points", () => {
  it("are said in words on hover, in the label and in the drawer, not drawn", () => {
    const score = deriveScore(useSimulationStore.getState());
    const chokes = blocks.filter((b) => chokeCount(score, b.id) >= 3);
    expect(chokes.length).toBeGreaterThan(0);
    const { container } = render(<StageMatrix />);
    for (const b of chokes) {
      const n = chokeCount(score, b.id);
      const button = container.querySelector(`[data-block-id="${b.id}"] button`)!;
      expect(button.getAttribute("aria-label"), b.id).toContain(`Counters an attack on the easiest path of ${n} ways in`);
      expect(button.getAttribute("title"), b.id).toContain(`Counters an attack on the easiest path of ${n} ways in`);
    }
    // No numbered badge on any tile.
    expect(container.querySelectorAll(".border-signal.text-signal-ink")).toHaveLength(0);
    cleanup();
    useUiStore.setState({ detailId: chokes[0].id });
    const drawer = render(<BlockDrawer />);
    expect(drawer.getByTestId("drawer-choke").textContent).toBe(`Counters an attack on the easiest path of ${chokeCount(score, chokes[0].id)} ways in.`);
  });
});

describe("the legend", () => {
  it("is one short line, with a Key for the rest", () => {
    useUiStore.setState({ keyOpen: false });
    const { getByRole, getByLabelText, queryByTestId, getByTestId } = render(<Legend paths />);
    const legend = getByLabelText("Legend");
    expect(legend.textContent).toMatch(/not started → built.*start now/);
    // Choke points are said in words (hover, drawer), not drawn or keyed.
    expect(legend.textContent).not.toMatch(/choke/i);
    expect(queryByTestId("legend-key")).toBeNull();
    fireEvent.click(getByRole("button", { name: "Key" }));
    const key = getByTestId("legend-key");
    for (const w of ["hard stop", "probabilistic", "hybrid", "not funded", "easiest attack path"]) expect(key.textContent).toContain(w);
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
 * Research prose quoted from the data (`data-prose`, in the block drawer) is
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
        <ApproachLanes />
        <RaceView />
        <VerdictRail />
        <BottomDock />
        <BlockDrawer />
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
    // The advanced settings drawer replaces the block drawer.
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
    // Every block's drawer, research-required blocks included.
    for (const b of blocks) {
      act(() => useUiStore.getState().openDetail(b.id));
      rerender(<BlockDrawer />);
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
