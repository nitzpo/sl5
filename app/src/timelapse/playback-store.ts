import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import type { PersistedState } from "../store/persistence";
import type { BlockState } from "../engine/types";
import type { TimeLapseScript, PlaybackSpeed, PlaybackState } from "./types";
import { useSimulationStore } from "../store/simulation";
import { computeScriptBlockStates, scriptAdvanceOrder } from "./compute-script-state";
import { adjacentStop } from "./events";
import { resolveStory, scheduleOptionsFor, type ScheduleOptions } from "./plan";
import { STORY_SCORING_MODE, storyWorld } from "./story-world";
import { TIMELINE_START, TIMELINE_END, quantizeYear } from "../utils/timeline";

/** What a story replaces and `stop` puts back. Not just the posture: whether
 * the reader was viewing a shared link decides whether their next click is
 * auto-saved as their own, so it has to come back exactly as it was. */
export interface SavedUserState {
  posture: PersistedState;
  viewingShared: boolean;
  scenarioName: string | null;
}

interface PlaybackStore {
  state: PlaybackState;
  speed: PlaybackSpeed;
  activeScript: TimeLapseScript | null;
  playbackT: number;
  savedUserState: SavedUserState | null;
  currentAnnotation: string | null;

  startScript: (script: TimeLapseScript) => void;
  play: () => void;
  pause: () => void;
  stop: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  stepForward: () => void;
  stepBack: () => void;
  setPlaybackT: (t: number) => void;
  setAnnotation: (msg: string | null) => void;
}

/** The latest annotation whose atYear has been reached at time t, or null.
 * Picks the max atYear ≤ currentYear so it holds even if annotations are
 * not stored in chronological order. */
function annotationAtT(t: number, script: TimeLapseScript): string | null {
  const startYear = script.startYear ?? TIMELINE_START;
  const currentYear = startYear + t;
  let active: string | null = null;
  let maxYear = -Infinity;
  for (const a of script.annotations ?? []) {
    if (currentYear >= a.atYear && a.atYear > maxYear) {
      active = a.message;
      maxYear = a.atYear;
    }
  }
  return active;
}

/** The schedule options for a story playing in the store's world: its
 * sliders, and the model, serving and trigger it is scored with on the rail
 * (a threat-ordered plan reads them). */
export function playbackScheduleOptions(
  sim: Pick<ReturnType<typeof useSimulationStore.getState>, "threatModel" | "modelServedExternally" | "servingTrigger">,
  sliders: ReturnType<typeof useSimulationStore.getState>["sliders"],
  modelServedExternally = sim.modelServedExternally
): ScheduleOptions {
  return scheduleOptionsFor(sliders, undefined, { model: sim.threatModel, modelServedExternally, servingTrigger: sim.servingTrigger });
}

function applyStateAtT(t: number, script: TimeLapseScript) {
  const startYear = script.startYear ?? TIMELINE_START;
  const endYear = script.endYear ?? TIMELINE_END;
  const currentYear = startYear + t;
  // Monthly, not floored to the whole year: the scores this drives used to sit
  // frozen for a year and then leap, while the transport glided. See
  // `utils/timeline.ts` for why months are the right grain.
  const simYear = quantizeYear(Math.min(currentYear, endYear));
  const sim = useSimulationStore.getState();

  if (script.type === "scripted") {
    const newStates = computeScriptBlockStates(script, currentYear, sim.blocks, playbackScheduleOptions(sim, sim.sliders));
    useSimulationStore.setState({ year: simYear, blockStates: newStates });
  } else {
    useSimulationStore.setState({ year: simYear });
  }
}

/** The playing story with its deployments written out in the world it plays
 * in, so the transport can step to the months its programmes start. */
function resolvedActive(script: TimeLapseScript): TimeLapseScript {
  const sim = useSimulationStore.getState();
  return script.type === "scripted" ? resolveStory(script, sim.blocks, playbackScheduleOptions(sim, sim.sliders)) : script;
}

export const usePlaybackStore = create<PlaybackStore>()(
  subscribeWithSelector((set, get) => ({
    state: "idle",
    // Every story starts at 1×: the pace its captions are written to be read at.
    speed: 1,
    activeScript: null,
    playbackT: 0,
    savedUserState: null,
    currentAnnotation: null,

    startScript: (script) => {
      const currentState = get().state;
      const sim = useSimulationStore.getState();
      const snapshot = (): SavedUserState => ({
        posture: {
          blockStates: sim.blockStates,
          advanceOrder: sim.advanceOrder,
          year: sim.year,
          adversaryOc: sim.adversaryOc,
          sliders: sim.sliders,
          modelServedExternally: sim.modelServedExternally,
          servingTrigger: sim.servingTrigger,
          scoringMode: sim.scoringMode,
        },
        viewingShared: sim.viewingShared,
        scenarioName: sim.scenarioName,
      });
      // Switching stories keeps the state saved when the first one started.
      const saved: SavedUserState =
        currentState === "idle" ? snapshot() : get().savedUserState ?? snapshot();
      const mine = saved.posture;

      const startYear = script.startYear ?? TIMELINE_START;
      // Mark playback first: the auto-save subscriber runs synchronously on
      // the writes below, and must not record the story as the reader's own
      // posture.
      useSimulationStore.getState().setPlaybackActive(true);

      if (script.type === "scripted") {
        // The story's world layers on the saved USER world, never on the live
        // sliders: switching stories while one is active would otherwise leak
        // the prior script's overrides (e.g. an unset vendor_cooperation) into
        // the next. What its captions turn on is pinned (`storyWorld`).
        const world = storyWorld(script, mine, sim.blocks);

        // The story's own first frame (today's typical lab, plus anything it
        // starts on day one), not a bare field: until the first tick replaced
        // it, the rail showed an empty posture for a moment, and a step from
        // there was told as "up from SL0".
        // The story is scored with its own serving (`world`), not the
        // reader's, so its plan is too.
        const schedule = playbackScheduleOptions(sim, world.sliders, world.modelServedExternally);
        const newBlockStates: Record<string, BlockState> = computeScriptBlockStates(script, startYear, sim.blocks, schedule);

        // Budget funding follows the story's own deployment order. Blocks a
        // script explicitly starts as not_started take their slot from their
        // deployment, not from the initial-state list. A planned story's order
        // is its plan in the story's world (the reader's build pace).
        const scriptOrder = scriptAdvanceOrder(script, sim.blocks, schedule);

        useSimulationStore.setState({
          year: startYear,
          blockStates: newBlockStates,
          advanceOrder: scriptOrder,
          sliders: world.sliders,
          modelServedExternally: world.modelServedExternally,
          scoringMode: STORY_SCORING_MODE,
        });
      } else {
        // The reader's own posture run forward — theirs as saved, not whatever
        // story was playing before this one.
        useSimulationStore.setState({
          year: startYear,
          blockStates: mine.blockStates,
          advanceOrder: mine.advanceOrder ?? [],
          sliders: mine.sliders,
          modelServedExternally: mine.modelServedExternally,
          scoringMode: STORY_SCORING_MODE,
        });
      }

      set({
        state: "playing",
        speed: 1,
        activeScript: script,
        playbackT: 0,
        savedUserState: saved,
        currentAnnotation: null,
      });
    },

    play: () => set({ state: "playing" }),
    pause: () => set({ state: "paused" }),

    stop: () => {
      const { savedUserState: saved } = get();
      // Restored while playback is still marked active, so the auto-save
      // subscriber doesn't record the write; after it, the next change saves
      // only if the reader wasn't viewing a shared posture.
      if (saved) {
        useSimulationStore.getState().applyPersisted(saved.posture, {
          viewingShared: saved.viewingShared,
          scenarioName: saved.scenarioName,
        });
      }
      useSimulationStore.getState().setPlaybackActive(false);
      set({
        state: "idle",
        activeScript: null,
        playbackT: 0,
        savedUserState: null,
        currentAnnotation: null,
      });
    },

    setSpeed: (speed) => set({ speed }),

    // The transport steps between moments where the story does something — a
    // beat, or a programme breaking ground — not in flat half-years that may
    // land on six months of nothing.
    stepForward: () => {
      const { playbackT, activeScript } = get();
      if (!activeScript) return;
      const startYear = activeScript.startYear ?? TIMELINE_START;
      const endYear = activeScript.endYear ?? TIMELINE_END;
      const max = endYear - startYear;
      const next = adjacentStop(resolvedActive(activeScript), startYear + playbackT, 1);
      get().setPlaybackT(
        next !== null ? Math.min(next - startYear, max) : Math.min(playbackT + 0.5, max)
      );
    },

    stepBack: () => {
      const { playbackT, activeScript } = get();
      if (!activeScript) return;
      const startYear = activeScript.startYear ?? TIMELINE_START;
      const prev = adjacentStop(resolvedActive(activeScript), startYear + playbackT, -1);
      get().setPlaybackT(
        prev !== null ? Math.max(prev - startYear, 0) : Math.max(playbackT - 0.5, 0)
      );
    },

    setPlaybackT: (t) => {
      set({ playbackT: t });
      const { activeScript, state: pbState } = get();
      if (activeScript && pbState !== "playing") {
        applyStateAtT(t, activeScript);
        // Scrubbing while paused: keep the caption in sync with the position.
        set({ currentAnnotation: annotationAtT(t, activeScript) });
      }
    },
    setAnnotation: (msg) => set({ currentAnnotation: msg }),
  }))
);
