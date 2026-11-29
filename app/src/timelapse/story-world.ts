import type { Block, Sliders } from "../engine/types";
import type { ScoringMode } from "../model/scoring-mode";
import { DEFAULT_SLIDERS } from "../store/simulation";
import type { TimeLapseScript } from "./types";
import { storySliderOverrides } from "./plan";

/**
 * Every story, scripted or the reader's own posture run forward, is scored by
 * attack paths: its captions and its closing takeaway state threat-relative
 * outcomes ("SL2, OC2 now usually fails"), which a coverage level beside them
 * would contradict. The reader's own mode is saved with their posture when the
 * story starts and comes back when it stops.
 */
export const STORY_SCORING_MODE: ScoringMode = "paths";

/** The parts of the world a scripted story pins. */
const PINNED_STORY_SLIDERS = ["sl_bar", "ai_timeline", "ai_after_2030", "ai_propensity"] as const satisfies readonly (keyof Sliders)[];

/**
 * The world a scripted story is told in.
 *
 * A story's captions state fixed outcomes ("SL2, OC2 now usually fails"), so
 * what those outcomes turn on is pinned instead of read from the reader's
 * Parameters: the standard bar, the default AI pace (and what AI does after
 * 2030) and propensity, and a model served through an API. Without this, a reader on the strict bar or
 * with the model not served watched a caption announce a level the rail beside
 * it contradicted. A script's own `sliderOverrides` and `modelServedExternally`
 * win over the pins; the rest of the reader's world (government and vendor
 * cooperation, ...) carries through, as no caption turns on it.
 *
 * Two world settings carry through on purpose although captions do turn on
 * them (the user, 29 Nov 2026): the build pace (`build_pace`: "stories use the
 * reader's pace") and when the top model leaves the public API (the store's
 * `servingTrigger`, which playback never touches: "every story runs under
 * it"). The captions are written for their defaults, three-quarters toward
 * slow and never; on others the story's dates move, and its caption says so
 * (`StoryCaption`).
 *
 * (`DEFAULT_SLIDERS` is read at call time, not at module load: the store
 * imports the playback store, which imports this.) A story budgeted at its
 * plan's cost (`plan.budget: "everything"`) needs the catalogue, `blocks`.
 */
export function storyWorld(
  script: Pick<TimeLapseScript, "id" | "sliderOverrides" | "modelServedExternally" | "plan">,
  reader: { sliders: Sliders },
  blocks?: Block[]
): { sliders: Sliders; modelServedExternally: boolean } {
  const pinned: Partial<Sliders> = Object.fromEntries(PINNED_STORY_SLIDERS.map((key) => [key, DEFAULT_SLIDERS[key]]));
  return {
    sliders: { ...reader.sliders, ...pinned, ...storySliderOverrides(script, blocks) },
    modelServedExternally: script.modelServedExternally ?? true,
  };
}
