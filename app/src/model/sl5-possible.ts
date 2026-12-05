import type { Block, ThreatModel } from "../engine/types";
import { formatYear } from "../utils/format";
import { TIMELINE_END } from "../utils/timeline";
import { storySlOutcome, type SlSample, type StoryWorld } from "./race";

/**
 * "SL5 possible from": the earliest year SL5 could hold if you started
 * everything now, in this world (the owner's row 44: "time until you could
 * activate SL5").
 *
 * It is the Crash Program run in the reader's world: the whole catalogue, the
 * money for all of it, twice the build capacity and national-security help,
 * started in 2026 under the reader's AI pace, bar, build pace and serving. The
 * year is the first half-year from which that program holds SL5 and keeps
 * holding it to the end of the axis (`heldFrom[5]`), so a level that touches
 * SL5 and slips back does not count. Nothing here is tuned: it is
 * `storySlOutcome`, the same engine run the stories and the race use.
 */
export const SL5_POSSIBLE_STORY = "crash-program";

export interface Sl5Possible {
  /** The first half-year from which SL5 holds to the end of the axis, or
   * null when it never does by then. */
  year: number | null;
  /** The program's level at each half-year from 2026, for a chart line. */
  samples: SlSample[];
}

export function sl5PossibleFrom(input: { blocks: Block[]; model: ThreatModel; world: StoryWorld }): Sl5Possible {
  const outcome = storySlOutcome({ ...input, storyId: SL5_POSSIBLE_STORY });
  return { year: outcome.heldFrom[5], samples: outcome.samples };
}

/** The marker's label, in plain words. It names the government help because
 * the Crash Program assumes it (national-security partnership), and a reader
 * should not read the date as what a lab can do on its own (owner, Dec 2026). */
export function sl5PossibleWords(year: number | null): string {
  return year === null
    ? `SL5 not possible by ${TIMELINE_END}, even if everything starts now, with government help`
    : `SL5 possible from ${formatYear(year)} if everything starts now, with government help`;
}

/** About how wide the label is per character at 12px (the dated label, 72
 * characters, measures about 386px in the app's font), with a little spare. */
const LABEL_PX_PER_CHAR = 5.6;

/**
 * Where the marker's label goes on a chart whose plot runs from `left` to
 * `right`: after the mark if it fits there, else before it, else flush with
 * the plot's right edge; never past either edge, so it does not run over the
 * axis labels left of the plot. With no year (`x` null) it sits flush right.
 */
export function sl5LabelPlacement(
  x: number | null,
  left: number,
  right: number,
  text: string
): { x: number; anchor: "start" | "end" } {
  if (x === null) return { x: right, anchor: "end" };
  const w = text.length * LABEL_PX_PER_CHAR;
  if (x + 9 + w <= right) return { x: x + 9, anchor: "start" };
  if (x - 9 - w >= left) return { x: x - 9, anchor: "end" };
  return { x: right, anchor: "end" };
}

/** What "everything starts now" means, for the marker's hover and the
 * glossary-style note under the chart. */
export const SL5_POSSIBLE_NOTE =
  "If you started the whole catalogue in 2026, with the money for all of it, twice the usual build capacity and national-security help (the Crash Program), in your world: your AI pace, bar, build pace and serving.";
