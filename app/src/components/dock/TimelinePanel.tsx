import { usePlaybackStore } from "../../timelapse/playback-store";
import { StoryWords } from "../timelapse/StoryWords";
import { TimelineChart } from "../timelapse/TimelineChart";

/**
 * The bottom panel's Timeline tab: the full chart (your level, the adversary's
 * chance and AI capability), headed by the story's words while one plays, or
 * by what the chart shows. The stories themselves are one click away in the
 * bottom bar ("Play a story"), so this line has the width to itself and wraps
 * rather than being cut.
 */
export function TimelinePanel() {
  const active = usePlaybackStore((s) => s.activeScript);
  return (
    <div className="flex h-full flex-col gap-1.5" data-testid="timeline-panel">
      <div className="flex min-h-[36px] items-start gap-4">
        {active ? (
          <StoryWords />
        ) : (
          <p className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug text-ink-2">
            Your posture, held as it is, while AI lifts the attackers. Click the chart to move the year there.
          </p>
        )}
      </div>
      <TimelineChart />
    </div>
  );
}
