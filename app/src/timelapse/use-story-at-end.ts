import { usePlaybackStore } from "./playback-store";
import { TIMELINE_END, TIMELINE_START } from "../utils/timeline";

/** Whether the playing story is paused on its last frame (its takeaway). */
export function useStoryAtEnd(): boolean {
  return usePlaybackStore((s) => {
    if (!s.activeScript || s.state !== "paused") return false;
    const range = (s.activeScript.endYear ?? TIMELINE_END) - (s.activeScript.startYear ?? TIMELINE_START);
    return range > 0 && s.playbackT >= range - 1e-6;
  });
}
