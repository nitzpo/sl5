import { usePlaybackStore } from "../../timelapse/playback-store";
import { useSimulationStore } from "../../store/simulation";
import { formatYear } from "../../utils/format";
import { paceWord } from "../../model/words";
import { buildPaceOf, DEFAULT_BUILD_PACE } from "../../utils/decision-windows";
import { useStoryAtEnd } from "../../timelapse/use-story-at-end";

/**
 * The story's name and date, pinned at the top of the rail while it plays,
 * beside the level it is moving. Its words (each beat, and the takeaway at the
 * end) sit on the timeline under the map, next to the line they describe
 * (`StoryWords`); here they are only read out to screen readers.
 */
export function StoryCaption() {
  const state = usePlaybackStore((s) => s.state);
  const script = usePlaybackStore((s) => s.activeScript);
  const annotation = usePlaybackStore((s) => s.currentAnnotation);
  const year = useSimulationStore((s) => s.year);
  const atEnd = useStoryAtEnd();
  // Stories play at the reader's build pace and under their serving trigger
  // (`storyWorld`); the captions are written for the defaults.
  const pace = useSimulationStore((s) => buildPaceOf(s.sliders));
  const trigger = useSimulationStore((s) => s.servingTrigger);
  if (state === "idle" || !script) return null;
  const differs = [
    pace !== DEFAULT_BUILD_PACE ? `build pace: ${paceWord(pace).toLowerCase()}` : null,
    script.type === "scripted" && trigger.kind !== "never" ? "the top model leaves the public API" : null,
  ].filter(Boolean);
  const ownWorld = differs.length ? differs.join("; ") : null;

  return (
    <section className="rounded-[4px] border border-rule-2 px-3 py-2.5" data-testid="story-caption">
      <div className="flex items-baseline justify-between gap-2">
        <span className="cap">Story · {script.name}</span>
        <span key={formatYear(year)} className="sl5-year rounded-[3px] bg-tint px-1.5 py-[2px] text-[13px] font-medium text-ink">
          {formatYear(year)}
        </span>
      </div>
      <p className="sr-only" aria-live="polite">
        {atEnd ? `The story has ended, in ${formatYear(year)}.` : (annotation ?? script.description)}
      </p>
      {ownWorld && (
        <p className="mt-2 border-t border-rule pt-1.5 text-[12px] leading-snug text-ink-2" data-testid="story-world-note">
          The captions are written for builds three-quarters toward slow and the top model on the public API throughout.
          Your world differs ({ownWorld}), so the story's dates can too; the rail is scored in yours.
        </p>
      )}
    </section>
  );
}
