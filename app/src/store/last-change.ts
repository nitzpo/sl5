import { create } from "zustand";
import type { Sliders } from "../engine/types";
import type { ServingTrigger } from "../engine/serving";
import { DEFAULT_SLIDERS, useSimulationStore } from "./simulation";
import { cachedScore, postureInput, type SimulationSnapshot } from "./derived";
import { usePlaybackStore } from "../timelapse/playback-store";
import { describeChange, type ChangeCause, type ChangeReport } from "../model/change";
import { EVERYDAY_SETTINGS } from "../model/settings";
import { BAR_PRESET_WORDS, aiWord, misalignmentWord, paceWord, presetFor, sliderWord } from "../model/words";
import { coverageLevel } from "../model/scoring-mode";
import { formatYear } from "../utils/format";

/**
 * The rail's "Last change" line: after every change the reader makes (a
 * block, a setting, the adversary, the year, a saved posture, a story step
 * while paused), what moved, in words — or, when nothing on screen moved,
 * why. It stays until the next change.
 *
 * It watches the simulation store rather than each control, so a change made
 * anywhere (the map, the block drawer, Parameters, the header, a link) is
 * reported the same way. Dragging a slider is one change: steps of the same
 * control within `COALESCE_MS` keep the score from before the first step.
 */

export interface LastChange extends ChangeReport {
  /** Increments on every report, so the same words re-animate. */
  seq: number;
}

interface ChangeStore {
  change: LastChange | null;
  set: (report: ChangeReport) => void;
  clear: () => void;
}

export const useChangeStore = create<ChangeStore>((set) => ({
  change: null,
  set: (report) => set((s) => ({ change: { ...report, seq: (s.change?.seq ?? 0) + 1 } })),
  clear: () => set({ change: null }),
}));

/** Steps of one control closer together than this are one change. */
export const COALESCE_MS = 1500;

type Sim = ReturnType<typeof useSimulationStore.getState>;

/** A setting's name and its value, in the words the panels use. The value is
 * not always a number: a setting can be a choice (a word as it is). */
export function settingWords(key: keyof Sliders, raw: unknown): { label: string; word: string } {
  if (typeof raw !== "number") return { label: String(key), word: String(raw) };
  const value = raw;
  const everyday = EVERYDAY_SETTINGS.find((s) => s.key === key);
  if (everyday) return { label: everyday.label, word: everyday.word(value) };
  switch (key) {
    case "sl_bar":
      return { label: "How strict “stops” is", word: BAR_PRESET_WORDS[presetFor(value)].label };
    case "ai_propensity":
      return { label: "How likely your model is misaligned", word: misalignmentWord(value) };
    case "build_pace":
      return { label: "Build pace", word: paceWord(value) };
    case "risk_tolerance":
      return { label: "Planning cost basis", word: sliderWord(value, "Conservative", "Optimistic") };
    default:
      return { label: String(key), word: String(value) };
  }
}

function triggerWords(t: ServingTrigger): string {
  if (t.kind === "never") return "The top model never leaves the public API.";
  if (t.kind === "year") return `The top model leaves the public API in ${t.year}.`;
  return `The top model leaves the public API once AI is ${aiWord(t.level).toLowerCase()}.`;
}

/** What the reader did between two store states, or null when nothing that
 * is scored changed (the scoring method, a name, a drawer). */
export function causeOf(prev: Sim, next: Sim): ChangeCause | null {
  const ids = new Set([...Object.keys(prev.blockStates), ...Object.keys(next.blockStates)]);
  const blocks = [...ids].filter((id) => (prev.blockStates[id] ?? "not_started") !== (next.blockStates[id] ?? "not_started"));
  const keys = (Object.keys({ ...prev.sliders, ...next.sliders }) as (keyof Sliders)[]).filter((k) => prev.sliders[k] !== next.sliders[k]);
  const tier = prev.adversaryOc !== next.adversaryOc;
  const year = prev.year !== next.year;
  const served = prev.modelServedExternally !== next.modelServedExternally;
  const trigger = prev.servingTrigger !== next.servingTrigger;
  const n = blocks.length + keys.length + +tier + +year + +served + +trigger;
  if (n === 0) return null;
  if (n === 1) {
    if (blocks.length === 1) {
      const id = blocks[0];
      return { kind: "block", blockId: id, from: prev.blockStates[id] ?? "not_started", to: next.blockStates[id] ?? "not_started" };
    }
    if (keys.length === 1) {
      const k = keys[0];
      const from = settingWords(k, prev.sliders[k] ?? 0);
      const to = settingWords(k, next.sliders[k] ?? 0);
      return { kind: "slider", key: k, label: to.label, from: from.word, to: to.word };
    }
    if (tier) return { kind: "tier", from: prev.adversaryOc, to: next.adversaryOc };
    if (year) return { kind: "year", from: formatYear(prev.year), to: formatYear(next.year) };
    if (served) return { kind: "serving", text: next.modelServedExternally ? "Served on a public API." : "Not served on a public API." };
    return { kind: "serving", text: triggerWords(next.servingTrigger) };
  }
  let text = "Several changes at once.";
  if (next.scenarioName && next.scenarioName !== prev.scenarioName) text = `Loaded “${next.scenarioName}”.`;
  else if (next.viewingShared && !prev.viewingShared) text = "Opened a shared posture.";
  else if (prev.viewingShared && !next.viewingShared) text = "Back to your own posture.";
  else if (next.sliders === DEFAULT_SLIDERS && !next.scenarioName) text = "Back to today's typical lab.";
  return { kind: "posture", text };
}

/** One key per control, for coalescing a drag into one change. */
function causeKey(c: ChangeCause): string | null {
  if (c.kind === "slider") return `slider:${c.key}`;
  if (c.kind === "year" || c.kind === "tier") return c.kind;
  return null;
}

function snapshotOf(s: Sim): SimulationSnapshot {
  return {
    blocks: s.blocks,
    threatModel: s.threatModel,
    blockStates: s.blockStates,
    advanceOrder: s.advanceOrder,
    year: s.year,
    sliders: s.sliders,
    adversaryOc: s.adversaryOc,
    modelServedExternally: s.modelServedExternally,
    servingTrigger: s.servingTrigger,
  };
}

/** The change in progress: what it started from, for coalescing. */
let run: { key: string | null; before: SimulationSnapshot; cause: ChangeCause; at: number } | null = null;

/** Report the change from `prev` to `next` (exported for tests). */
export function reportChange(prev: Sim, next: Sim, now = Date.now()): void {
  const cause0 = causeOf(prev, next);
  if (!cause0) return;
  const key = causeKey(cause0);
  let before = snapshotOf(prev);
  let cause = cause0;
  if (key && run && run.key === key && now - run.at < COALESCE_MS) {
    before = run.before;
    if (cause.kind === "slider" && run.cause.kind === "slider") cause = { ...cause, from: run.cause.from };
    if (cause.kind === "year" && run.cause.kind === "year") cause = { ...cause, from: run.cause.from };
    if (cause.kind === "tier" && run.cause.kind === "tier") cause = { ...cause, from: run.cause.from };
    run = { ...run, cause, at: now };
  } else {
    run = { key, before, cause, at: now };
  }
  const beforeScore = cachedScore(postureInput(before));
  const afterScore = cachedScore(postureInput(snapshotOf(next)));
  const report = describeChange({
    cause,
    before: beforeScore,
    after: afterScore,
    adversaryOc: next.adversaryOc,
    blocks: next.blocks,
    sliders: { before: before.sliders, after: next.sliders },
    year: next.year,
    coverage: { before: coverageLevel(beforeScore), after: coverageLevel(afterScore) },
  });
  useChangeStore.getState().set(report);
}

/** A story step reports against the frame before it. */
function reportStoryStep(prev: Sim, next: Sim): void {
  run = null;
  const beforeScore = cachedScore(postureInput(snapshotOf(prev)));
  const afterScore = cachedScore(postureInput(snapshotOf(next)));
  const report = describeChange({
    cause: { kind: "story", year: formatYear(next.year) },
    before: beforeScore,
    after: afterScore,
    adversaryOc: next.adversaryOc,
    blocks: next.blocks,
    sliders: { before: prev.sliders, after: next.sliders },
    year: next.year,
    coverage: { before: coverageLevel(beforeScore), after: coverageLevel(afterScore) },
  });
  useChangeStore.getState().set(report);
}

/**
 * Watch the simulation store. While a story plays the caption narrates and
 * the line is cleared; a step or a jump while it is paused is reported; the
 * story's start and stop clear it (the posture is replaced, not changed).
 */
function onSimulationChange(next: Sim, prev: Sim): void {
  if (!next.dataLoaded || !prev.dataLoaded || next.blocks !== prev.blocks) {
    run = null;
    return;
  }
  if (next.playbackActive !== prev.playbackActive) {
    run = null;
    useChangeStore.getState().clear();
    return;
  }
  if (next.playbackActive) {
    if (usePlaybackStore.getState().state === "paused" && (prev.year !== next.year || prev.blockStates !== next.blockStates)) {
      reportStoryStep(prev, next);
    }
    return;
  }
  reportChange(prev, next);
}

let unsubscribe: (() => void) | null = null;

/** Start reporting changes (idempotent). The rail calls it on mount. */
export function startChangeTracking(): void {
  if (unsubscribe) return;
  unsubscribe = useSimulationStore.subscribe(onSimulationChange);
}

/** For tests: stop, and forget the change in progress. */
export function stopChangeTracking(): void {
  unsubscribe?.();
  unsubscribe = null;
  run = null;
  useChangeStore.getState().clear();
}
