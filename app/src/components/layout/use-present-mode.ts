import { useEffect, useSyncExternalStore } from "react";
import { useUiStore } from "../../store/ui";
import { useSimulationStore } from "../../store/simulation";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { firstStory } from "../../timelapse/first-story";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";

/**
 * Present mode, for a talk (the owner presents at SL5Con on a 1920×1080
 * projector): large type, the map, the level and the timeline. The type grows
 * by zooming the whole app, so every px size in it scales together, from 1 at
 * about 1420px wide up to 1.35 at 1920px; below that it stays 1.
 */
export const PRESENT_MAX_SCALE = 1.35;
/** The width the layout is drawn at once zoomed: 1920 / 1.35. */
export const PRESENT_DESIGN_WIDTH = 1420;

export function presentScale(viewportWidth: number): number {
  return Math.max(1, Math.min(PRESENT_MAX_SCALE, viewportWidth / PRESENT_DESIGN_WIDTH));
}

function subscribeResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

/** The zoom for the app root: 1 outside present mode. */
export function usePresentScale(): number {
  const present = useUiStore((s) => s.present);
  const width = useSyncExternalStore(subscribeResize, () => window.innerWidth, () => 1440);
  return present ? presentScale(width) : 1;
}

/** Keys aimed at a text field or a slider are the control's, not ours. */
function isControl(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || el.getAttribute("role") === "slider";
}

/** Something open that Escape should close first: a drawer, a dialog, a menu. */
function somethingOpen(): boolean {
  const ui = useUiStore.getState();
  return !!ui.detailId || ui.paramsOpen || !!document.querySelector('[role="dialog"], [role="menu"]');
}

/**
 * The presenter's keys: ← and → step the story (or the year, with none
 * playing), Space plays and pauses (and starts the Proactive Program when no
 * story is on), Esc leaves present mode. Caught before anything else on the
 * page, so a focused block doesn't also take the Space.
 */
export function handlePresentKey(e: Pick<KeyboardEvent, "key" | "target" | "altKey" | "ctrlKey" | "metaKey">): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey || isControl(e.target)) return false;
  const pb = usePlaybackStore.getState();
  const active = pb.activeScript;
  switch (e.key) {
    case "Escape":
      if (somethingOpen()) return false;
      useUiStore.getState().setPresent(false);
      return true;
    case "ArrowRight":
    case "ArrowLeft": {
      const forward = e.key === "ArrowRight";
      if (active) {
        if (pb.state === "playing") pb.pause();
        if (forward) usePlaybackStore.getState().stepForward();
        else usePlaybackStore.getState().stepBack();
      } else {
        const sim = useSimulationStore.getState();
        const next = Math.round(sim.year) + (forward ? 1 : -1);
        sim.setYear(Math.max(TIMELINE_START, Math.min(TIMELINE_END, next)));
      }
      return true;
    }
    case " ": {
      if (!active) {
        pb.startScript(firstStory());
        return true;
      }
      if (pb.state === "playing") {
        pb.pause();
        return true;
      }
      // At the end, Space plays it again from the start.
      const range = (active.endYear ?? TIMELINE_END) - (active.startYear ?? TIMELINE_START);
      if (pb.playbackT >= range - 1e-6) pb.setPlaybackT(0);
      usePlaybackStore.getState().play();
      return true;
    }
    default:
      return false;
  }
}

export function usePresentKeys(): void {
  const present = useUiStore((s) => s.present);
  useEffect(() => {
    if (!present) return;
    const onKey = (e: KeyboardEvent) => {
      if (handlePresentKey(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [present]);
}
