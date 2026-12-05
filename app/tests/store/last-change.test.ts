// @vitest-environment jsdom
//
// The rail's Last change line (the UX review's first finding: most clicks
// changed nothing on screen and nothing said why). After every change the
// reader makes, it says what moved in words, or, when nothing moved, why,
// from the engine's own data. The chip a click leaves on the map uses the same
// words.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { useSimulationStore, DEFAULT_SLIDERS } from "../../src/store/simulation";
import { cachedScore, deriveScore, postureInput } from "../../src/store/derived";
import { COALESCE_MS, causeOf, reportChange, startChangeTracking, stopChangeTracking, useChangeStore } from "../../src/store/last-change";
import { changeChip } from "../../src/components/catalogue/block-actions";
import { chipText, diffScores, levelLine, progressWords, whyBlockNoChange } from "../../src/model/change";
import { usePlaybackStore } from "../../src/timelapse/playback-store";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates } from "../../src/timelapse/compute-script-state";
import { scheduleOptionsFor } from "../../src/timelapse/plan";
import { baselineStates } from "../../src/engine/baseline";
import { scorePosture } from "../../src/engine/posture";
import type { BlockState } from "../../src/engine/types";
import { loadBlocks, loadModel, loadWorldState } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const byId = new Map(blocks.map((b) => [b.id, b]));
const sim = () => useSimulationStore.getState();
const change = () => useChangeStore.getState().change;
const allText = () => {
  const c = change()!;
  return [c.what, c.level, ...c.bands, c.way ?? "", c.why ?? "", c.chip, c.coverage].join("\n");
};

beforeEach(() => {
  localStorage.clear();
  usePlaybackStore.getState().stop();
  stopChangeTracking();
  useSimulationStore.setState({ dataLoaded: false, playbackActive: false, year: 2026, adversaryOc: 4, sliders: DEFAULT_SLIDERS, scoringMode: "paths" });
  sim().loadData(blocks, model, loadWorldState().oc_definitions);
  sim().resetToBaseline();
  startChangeTracking();
  useChangeStore.getState().clear();
});
afterEach(() => {
  usePlaybackStore.getState().stop();
  stopChangeTracking();
});

/** Blocks the first tier that still gets through doesn't use, at the app's start. */
function offPathBlock(): string {
  const score = deriveScore(sim());
  const path = new Set(score.sl.limitedBy!.path.map((s) => s.vectorId));
  const states = sim().blockStates;
  for (const b of blocks) {
    if ((states[b.id] ?? "not_started") !== "not_started") continue;
    if ((b.dependencies?.requires ?? []).length > 0) continue;
    if ((b.counters ?? []).some((c) => path.has(c.vector_id))) continue;
    const after = scorePosture({ ...postureInput(sim()), blockStates: { ...states, [b.id]: "investing" }, advanceOrder: [...sim().advanceOrder, b.id] });
    if (after.budgetExceededIds.has(b.id)) continue;
    if (!diffScores(score, after, 4).moved) return b.id;
  }
  throw new Error("no off-path block at the start");
}

describe("the words", () => {
  it("says how the bar moved, plainly", () => {
    expect(progressWords(0.001, 3)).toBe("no closer to SL3");
    expect(progressWords(0.04, 3)).toBe("a little closer to SL3");
    expect(progressWords(0.2, 3)).toBe("closer to SL3");
    expect(progressWords(0.5, 3)).toBe("much closer to SL3");
    expect(progressWords(-0.04, 3)).toBe("a little further from SL3");
    expect(levelLine({ levelFrom: 2, levelTo: 3, valueFrom: 2.9, valueTo: 3.1 })).toBe("Up from SL2 to SL3.");
    expect(levelLine({ levelFrom: 2, levelTo: 1, valueFrom: 2.01, valueTo: 1.98 })).toBe("Down from SL2 to SL1.");
    expect(levelLine({ levelFrom: 2, levelTo: 2, valueFrom: 2.3, valueTo: 2.36 })).toBe("Still SL2, a little closer to SL3.");
  });
});

describe("the last change line", () => {
  it("starts empty, then reports a block click that helps: the money, the level and its bar", () => {
    expect(change()).toBeNull();
    const before = deriveScore(sim());
    sim().stepBlockState("DEC-01", 1); // the ranking's top pick at the start
    const c = change()!;
    const after = deriveScore(sim());
    expect(c.cause).toMatchObject({ kind: "block", blockId: "DEC-01", from: "not_started", to: "investing" });
    expect(c.what).toMatch(/^Deception & decoys → investing \(\$\d+M\)\.$/);
    expect(c.level).toBe(levelLine({ levelFrom: before.sl.level, levelTo: after.sl.level, valueFrom: before.sl.value, valueTo: after.sl.value }));
    // Deployed, it moves the bar for sure.
    sim().setBlockState("DEC-01", "deployed");
    const d = change()!;
    expect(d.moved).toBe(true);
    expect(d.why).toBeNull();
    expect(d.what).toContain("no new money");
    expect(d.level).toMatch(/^(Still SL\d, (a little |much )?closer to SL\d|Up from SL\d to SL\d)\.$/);
    expect(d.direction).toBe(1);
  });

  it("when nothing moved, says why: the next tier's easiest way in doesn't go through the block", () => {
    const id = offPathBlock();
    const before = deriveScore(sim());
    const lim = before.sl.limitedBy!;
    // The tier it names is the next tier, the one the level bar measures toward.
    expect(lim.tier).toBe(before.sl.level + 1);
    sim().stepBlockState(id, 1);
    const c = change()!;
    expect(c.moved).toBe(false);
    expect(c.chip).toBe("No change");
    expect(c.why).toMatch(new RegExp(`^No change for OC${lim.tier}, the next tier: its easiest way in \\(.+\\) doesn't go through .+\\.$`));
  });

  it("…or that the block is past the budget line", () => {
    sim().setSlider("budget_millions", 0);
    useChangeStore.getState().clear();
    const id = blocks.find((b) => (sim().blockStates[b.id] ?? "not_started") === "not_started" && b.dimensions.cost.upfront_millions.min > 0)!.id;
    sim().stepBlockState(id, 1);
    const c = change()!;
    expect(c.moved).toBe(false);
    expect(c.what).toContain("past your budget");
    expect(c.why).toMatch(/is past your budget, so it isn't built/);
  });

  it("…or that it waits on a block it needs", () => {
    sim().setSlider("budget_millions", 10000);
    const score = deriveScore(sim());
    const b = blocks.find(
      (x) =>
        (x.dependencies?.requires ?? []).length > 0 &&
        (sim().blockStates[x.id] ?? "not_started") === "not_started" &&
        x.dependencies.requires.every((r) => !["deployed", "mature"].includes(score.effectiveStates[r] ?? "not_started"))
    )!;
    // Straight to deployed: capped at implementing while its prerequisite is missing.
    const before = deriveScore(sim());
    sim().setBlockState(b.id, "deployed");
    const after = deriveScore(sim());
    expect(after.dependencyUnmetIds.has(b.id)).toBe(true);
    const why = whyBlockNoChange(byId.get(b.id), "deployed", 1, before, after);
    expect(why).toMatch(/^No change yet: .+ waits on .+, which (isn't|aren't) far enough along\.$/);
  });

  it("a setting that moves nothing: says so, from the engine", () => {
    sim().setSlider("budget_millions", 400);
    const c = change()!;
    expect(c.what).toBe("New security money, 2026–2030: $1B → $400M.");
    expect(c.moved).toBe(false);
    expect(c.why).toBe("No change: nothing you've planned was past the budget line. More money helps once you fund more.");
  });

  it("dragging a slider is one change, reported from where the drag started", () => {
    const t0 = 1_000_000;
    let prev = sim();
    const step = (v: number, t: number) => {
      useSimulationStore.setState({ sliders: { ...sim().sliders, gov_cooperation: v } });
      reportChange(prev, sim(), t);
      prev = sim();
    };
    stopChangeTracking(); // drive it by hand, with a clock
    step(0.4, t0);
    step(0.7, t0 + 200);
    step(1, t0 + 400);
    expect(change()!.what).toBe("Government cooperation: Leaning none → Full.");
    step(0.5, t0 + 400 + COALESCE_MS + 1);
    expect(change()!.what).toBe("Government cooperation: Full → Middling.");
  });

  it("a new adversary says where it stands, not that the level moved", () => {
    sim().setAdversaryOc(3);
    const c = change()!;
    const s = deriveScore(sim());
    expect(c.what).toBe("Adversary: OC4 → OC3.");
    expect(c.level).toContain(`Still SL${s.sl.level}. OC3 ${s.tiers[2].band} against you`);
    expect(c.way).toMatch(/^Its easiest way in: .+\.$/);
  });

  it("several changes at once read as one: a reset", () => {
    sim().setBlockState("DEC-01", "mature");
    sim().setSlider("gov_cooperation", 1);
    sim().resetToBaseline();
    expect(change()!.what).toBe("Back to today's typical lab.");
  });

  it("a story clears it while it plays, and reports a step while it is paused", () => {
    sim().stepBlockState("DEC-01", 1);
    expect(change()).not.toBeNull();
    usePlaybackStore.getState().startScript(SCRIPTS[0]);
    expect(change()).toBeNull();
    usePlaybackStore.getState().pause();
    usePlaybackStore.getState().setPlaybackT(4); // 2030
    expect(change()!.what).toBe("Story at 2030.");
    expect(change()!.level).toMatch(/^(Up from|Down from|Still) SL\d/);
    usePlaybackStore.getState().stop();
    expect(change()).toBeNull();
  });

  it("a story starts on its own first frame, so its first step is told from there, never from an empty field", () => {
    const script = SCRIPTS[0];
    usePlaybackStore.getState().startScript(script);
    // Before any tick: the story's posture at its start, as the ticks compute it.
    const states = computeScriptBlockStates(script, script.startYear!, blocks, scheduleOptionsFor(sim().sliders));
    for (const b of blocks) expect(sim().blockStates[b.id] ?? "not_started", b.id).toBe(states[b.id] ?? "not_started");
    expect(deriveScore(sim()).sl.level).toBeGreaterThan(0);
    usePlaybackStore.getState().pause();
    usePlaybackStore.getState().setPlaybackT(0.5);
    expect(change()!.level).not.toMatch(/SL0/);
  });

  it("the cause of a change ignores what isn't scored", () => {
    const a = sim();
    useSimulationStore.setState({ scoringMode: "coverage" });
    expect(causeOf(a, sim())).toBeNull();
  });

  it("no percentages, in any of it", () => {
    sim().stepBlockState("DEC-01", 1);
    expect(allText()).not.toMatch(/%/);
    sim().setSlider("ai_timeline", 1);
    expect(allText()).not.toMatch(/%/);
    expect(change()!.bands.length).toBeGreaterThan(0);
  });
});

describe("the chip at a clicked block", () => {
  it("says what the rail says, in plain words", () => {
    const before = cachedScore(postureInput(sim()));
    sim().setBlockState("DEC-01", "deployed");
    const after = cachedScore(postureInput(sim()));
    const chip = changeChip(before, after, 4);
    expect(chip).toBe(change()!.chip);
    expect(chip).toBe(chipText(diffScores(before, after, 4)));
    expect(chip).not.toMatch(/band|[−+]\d/);
    expect(chip).toMatch(/^(Now SL\d \(was SL\d\)|OC\d now .+|Rogue AI now .+|(A little |Much )?[Cc]loser to SL\d|No change)$/);
  });

  it("says when a band word moves, from the defender's side", () => {
    // Everything mature lifts several tiers' words at once.
    const before = deriveScore(sim());
    const all: Record<string, BlockState> = { ...baselineStates(blocks) };
    for (const b of blocks) all[b.id] = "mature";
    const after = scorePosture({ ...postureInput(sim()), blockStates: all, sliders: { ...sim().sliders, budget_millions: 1e6 } });
    const d = diffScores(before, after, 4);
    expect(d.direction).toBe(1);
    expect(chipText(d)).toMatch(/^Now SL\d \(was SL2\)$/);
  });
});
