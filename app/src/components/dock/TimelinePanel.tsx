import { usePlaybackStore } from "../../timelapse/playback-store";
import { SCRIPTS } from "../../timelapse/scripts";
import { StoryTrack } from "../timelapse/StoryTrack";

/** The bottom panel's Timeline tab: the story chart while a story plays. */
export function TimelinePanel() {
  const active = usePlaybackStore((s) => s.activeScript);
  const startScript = usePlaybackStore((s) => s.startScript);
  if (active) return <StoryTrack />;
  return (
    <div className="flex flex-wrap items-baseline gap-2 text-[13px]" data-testid="timeline-panel">
      <span className="text-ink-2">Watch a story:</span>
      {SCRIPTS.filter((s) => s.type === "scripted").map((s) => (
        <button key={s.id} type="button" className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink" onClick={() => startScript(s)}>
          {s.name}
        </button>
      ))}
    </div>
  );
}
