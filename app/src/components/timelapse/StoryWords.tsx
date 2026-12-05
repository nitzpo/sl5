import { usePlaybackStore } from "../../timelapse/playback-store";
import { targetSl } from "../../engine/posture";
import { useSimulationStore } from "../../store/simulation";
import { useScore } from "../../store/derived";
import { formatYear } from "../../utils/format";
import { approachName } from "../../model/names";
import { shownApproach } from "../../model/catalogue-layout";
import { money } from "../../model/words";
import { useStoryAtEnd } from "../../timelapse/use-story-at-end";

/**
 * The story's words, on the chart they describe (the strip under the map and
 * the Timeline tab): the current beat while it plays, and at the end its
 * takeaway with Replay and Back to my posture. The rail keeps only the story's
 * name and date beside the level.
 */
export function StoryWords({ size = "md" }: { size?: "md" | "lg" }) {
  const state = usePlaybackStore((s) => s.state);
  const script = usePlaybackStore((s) => s.activeScript);
  const annotation = usePlaybackStore((s) => s.currentAnnotation);
  const stop = usePlaybackStore((s) => s.stop);
  const play = usePlaybackStore((s) => s.play);
  const setPlaybackT = usePlaybackStore((s) => s.setPlaybackT);
  const year = useSimulationStore((s) => s.year);
  const adversaryOc = useSimulationStore((s) => s.adversaryOc);
  const atEnd = useStoryAtEnd();
  const score = useScore();
  if (state === "idle" || !script) return null;
  const text = size === "lg" ? "text-[15px]" : "text-[14px]";

  if (atEnd) {
    const target = targetSl(adversaryOc);
    // The same path as the rail's "what still gets through" and By stage.
    const shown = shownApproach(score, null);
    return (
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1" data-testid="story-takeaway">
        <p className={`min-w-0 flex-1 ${text} leading-snug`}>
          <b>
            {formatYear(year)}: SL{score.sl.level}
          </b>{" "}
          — {score.sl.level >= target ? "meets" : "below"} the SL{target} it takes to stop OC{target}.
          {shown && (
            <>
              {" "}
              OC{adversaryOc}'s easiest way in: <b className="text-signal-ink">{approachName(shown.id, shown.name)}</b>.
            </>
          )}{" "}
          Planned spend {money(score.spentMillions)}
          {score.budgetExceededIds.size > 0 && <>, with {score.budgetExceededIds.size} blocks past the budget line</>}.
        </p>
        <span className="flex shrink-0 gap-3 text-[13px] font-semibold">
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => {
              setPlaybackT(0);
              play();
            }}
          >
            Replay
          </button>
          <button type="button" className="underline underline-offset-2" onClick={stop}>
            Back to my posture
          </button>
        </span>
      </div>
    );
  }

  return (
    <p className={`line-clamp-2 min-w-0 flex-1 ${text} leading-snug`} data-testid="timeline-caption" title={annotation ?? script.description}>
      {annotation ?? script.description}
    </p>
  );
}
