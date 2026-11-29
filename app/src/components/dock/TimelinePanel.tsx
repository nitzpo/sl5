import { usePlaybackStore } from "../../timelapse/playback-store";
import { SCRIPTS } from "../../timelapse/scripts";
import { TimelineChart } from "../timelapse/TimelineChart";

/**
 * The bottom panel's Timeline tab: the chart, headed by the story's caption
 * while one plays (the rail then keeps only the story's name and year), or by
 * the stories you can watch.
 */
export function TimelinePanel() {
  const active = usePlaybackStore((s) => s.activeScript);
  const caption = usePlaybackStore((s) => s.currentAnnotation);
  const startScript = usePlaybackStore((s) => s.startScript);
  return (
    <div className="flex h-full flex-col gap-1.5" data-testid="timeline-panel">
      <div className="flex min-h-[36px] items-start gap-4">
        {active ? (
          <p className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-snug" data-testid="timeline-caption" title={caption ?? active.description}>
            {caption ?? active.description}
          </p>
        ) : (
          <>
            <p className="min-w-0 flex-1 truncate text-[13px] leading-snug text-ink-2" title="Click the chart to move the year there.">
              Your posture, held as it is, while AI lifts the attackers.
            </p>
            <div className="flex shrink-0 flex-wrap items-baseline justify-end gap-x-3 text-[13px]">
              <span className="text-ink-2">Watch a story:</span>
              {SCRIPTS.filter((s) => s.type === "scripted").map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
                  onClick={() => startScript(s)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <TimelineChart />
    </div>
  );
}
