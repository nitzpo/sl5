import { usePlaybackStore } from "../../timelapse/playback-store";
import { targetSl } from "../../engine/posture";
import { useSimulationStore } from "../../store/simulation";
import { useScore } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { formatYear } from "../../utils/format";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";
import { approachName } from "../../model/names";
import { shownApproach } from "../../model/catalogue-layout";
import { money, paceWord } from "../../model/words";
import { buildPaceOf, DEFAULT_BUILD_PACE } from "../../utils/decision-windows";

/** The story's current line, pinned at the top of the rail while it plays,
 * and its takeaway when it ends. */
export function StoryCaption() {
  const state = usePlaybackStore((s) => s.state);
  const script = usePlaybackStore((s) => s.activeScript);
  const playbackT = usePlaybackStore((s) => s.playbackT);
  const annotation = usePlaybackStore((s) => s.currentAnnotation);
  const stop = usePlaybackStore((s) => s.stop);
  const play = usePlaybackStore((s) => s.play);
  const setPlaybackT = usePlaybackStore((s) => s.setPlaybackT);
  const year = useSimulationStore((s) => s.year);
  const adversaryOc = useSimulationStore((s) => s.adversaryOc);
  const score = useScore();
  // Stories play at the reader's build pace and under their serving trigger
  // (`storyWorld`); the captions are written for the defaults.
  const pace = useSimulationStore((s) => buildPaceOf(s.sliders));
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const onChart = useUiStore((s) => s.panel === "timeline");
  if (state === "idle" || !script) return null;
  const differs = [
    pace !== DEFAULT_BUILD_PACE ? `build pace: ${paceWord(pace).toLowerCase()}` : null,
    script.type === "scripted" && trigger.kind !== "never" ? "the top model leaves the public API" : null,
  ].filter(Boolean);
  const ownWorld = differs.length ? differs.join("; ") : null;

  const range = (script.endYear ?? TIMELINE_END) - (script.startYear ?? TIMELINE_START);
  const atEnd = state === "paused" && range > 0 && playbackT >= range - 1e-6;
  const target = targetSl(adversaryOc);
  // The same path as the rail's "what still gets through" and By stage.
  const shown = shownApproach(score, null);

  return (
    <section className="rounded-[4px] border border-rule-2 px-3 py-2.5" aria-live="polite" data-testid="story-caption">
      <div className="flex items-baseline justify-between gap-2">
        <span className="cap">Story · {script.name}</span>
        <span key={formatYear(year)} className="sl5-year rounded-[3px] bg-tint px-1.5 py-[2px] text-[13px] font-medium text-ink">
          {formatYear(year)}
        </span>
      </div>
      {atEnd ? (
        <div className="mt-2 text-[14px] leading-snug">
          <p>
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
          <div className="mt-2 flex gap-3 text-[13px] font-semibold">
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
          </div>
        </div>
      ) : onChart ? (
        // The timeline chart shows the caption; here it stays for screen readers.
        <p className="sr-only">{annotation ?? script.description}</p>
      ) : (
        <p className="mt-2 min-h-[40px] text-[14px] leading-snug">{annotation ?? script.description}</p>
      )}
      {ownWorld && (
        <p className="mt-2 border-t border-rule pt-1.5 text-[12px] leading-snug text-ink-2" data-testid="story-world-note">
          The captions are written for builds three-quarters toward slow and the top model on the public API throughout.
          Your world differs ({ownWorld}), so the story's dates can too; the rail is scored in yours.
        </p>
      )}
    </section>
  );
}
