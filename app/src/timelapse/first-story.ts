import { SCRIPTS } from "./scripts";
import type { TimeLapseScript } from "./types";

/** The story everyone is pointed to first: the first-run box's "Watch the
 * 1-min story" and Space in present mode play it directly. */
export const FIRST_STORY_ID = "proactive-program";

export function firstStory(): TimeLapseScript {
  return SCRIPTS.find((s) => s.id === FIRST_STORY_ID) ?? SCRIPTS[0];
}
