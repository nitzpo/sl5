import { getAiCapability } from "../engine/ai-curve";
import { scorePosture, type PostureInput } from "../engine/posture";
import type { EngineOverrides } from "../engine/overrides";
import type { AttackVector, Block, Sliders, ThreatModel } from "../engine/types";
import { SCRIPTS } from "../timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../timelapse/compute-script-state";
import type { TimeLapseScript } from "../timelapse/types";
import { TIMELINE_END, TIMELINE_START } from "../utils/timeline";

/**
 * The race: when does AI lift the selected adversary into the next tier, and
 * where does the current posture's SL go meanwhile.
 *
 * THE THREAT FRONT. The engine scores an OC-n attacker on each vector at
 * `n + ai_shift × aiCapability(year)` (vector-model.ts `effectiveTier`). The
 * front is the first month in which that lift, on the vectors AI helps most
 * (the largest `ai_shift` in the data), reaches a whole tier: from then on an
 * OC-n attacker on code, credential and ML-stack work scores as OC-(n+1). It
 * depends only on the AI timeline, so it is the same line for every posture
 * (2030 on the default timeline, sooner on a faster one).
 */
export const FRONT_LIFT = 1;

/** The race shows defenses whose slowest estimate is at least this long. */
export const LONG_LEAD_MONTHS = 24;

export function maxAiShift(vectors: AttackVector[]): number {
  return vectors.reduce((m, v) => Math.max(m, v.ai_shift ?? 0), 0);
}

/** The year the front arrives, or null if it stays beyond `horizon`. Monthly. */
export function threatFrontYear(aiTimeline: number, shift: number, horizon = 2036): number | null {
  if (shift <= 0) return null;
  for (let m = 0; m <= (horizon - TIMELINE_START) * 12; m++) {
    const year = TIMELINE_START + m / 12;
    if (shift * getAiCapability(year, aiTimeline) >= FRONT_LIFT - 1e-9) return year;
  }
  return null;
}

export interface SlSample {
  year: number;
  level: number;
  progress: number;
  /** level + progress; tooltip only. */
  value: number;
  marginal: boolean;
}

/** Half-year grid across the timeline: 2024, 2024.5, … 2035. */
export const RACE_YEARS: number[] = Array.from(
  { length: (TIMELINE_END - TIMELINE_START) * 2 + 1 },
  (_, i) => TIMELINE_START + i / 2
);

/** The current posture held fixed, scored at each year — through
 * `scorePosture`, so the strip at the store's year reads the rail's SL. */
export function slOverYears(input: Omit<PostureInput, "year">, years: number[] = RACE_YEARS): SlSample[] {
  return years.map((year) => {
    const { sl } = scorePosture({ ...input, year });
    return { year, level: sl.level, progress: sl.progress, value: sl.value, marginal: sl.marginal };
  });
}

// --------------------------------------------------------------------------
// A story's level over the years (the race's story lines, the talk deck)
// --------------------------------------------------------------------------

/** The world a story is scored in. */
export interface StoryWorld {
  /** Every slider the story does not set itself. The story's own
   * `sliderOverrides` win over these, as they do in playback. Pass
   * `DEFAULT_SLIDERS` (store/simulation.ts) for the world a story plays in
   * for a reader on the defaults (playback pins the bar, AI pace and
   * propensity to those defaults; `timelapse/story-world.ts`). */
  sliders: Sliders;
  /** Sliders forced over the story's own, e.g. a room's vote on vendor
   * cooperation. */
  forced?: Partial<Sliders>;
  /** Default: the story's own `modelServedExternally`, else served. */
  modelServedExternally?: boolean;
  /** The adversary tier for the readouts; the SL itself is over every tier.
   * Default 4. */
  adversaryOc?: number;
}

/**
 * A scripted story's SL at each of `years`: its schedule (with any
 * `overrides.leadTimeMonths`) run to that year, funded in its own order, and
 * scored through `scorePosture` with the rest of the overrides.
 */
export function storySlSeries(
  script: TimeLapseScript,
  input: { blocks: Block[]; model: ThreatModel; world: StoryWorld; overrides?: EngineOverrides; years?: number[] }
): SlSample[] {
  const { blocks, model, world, overrides } = input;
  const sliders = { ...world.sliders, ...script.sliderOverrides, ...world.forced } as Sliders;
  const advanceOrder = scriptAdvanceOrder(script);
  const served = world.modelServedExternally ?? script.modelServedExternally ?? true;
  return (input.years ?? RACE_YEARS).map((year) => {
    const { sl } = scorePosture({
      blocks,
      model,
      blockStates: computeScriptBlockStates(script, year, blocks, overrides),
      advanceOrder,
      year,
      sliders,
      adversaryOc: world.adversaryOc ?? 4,
      modelServedExternally: served,
      overrides,
    });
    return { year, level: sl.level, progress: sl.progress, value: sl.value, marginal: sl.marginal };
  });
}

/** The first sample from which the level is at least `level` at every later
 * sample; null if the last one is below it. */
export function heldFromYear(samples: SlSample[], level: number): number | null {
  let from: number | null = null;
  for (let i = samples.length - 1; i >= 0 && samples[i].level >= level; i--) from = samples[i].year;
  return from;
}

export interface StoryOutcome {
  storyId: string;
  /** The SL at each half-year, 2024 to 2035 (`RACE_YEARS`). */
  samples: SlSample[];
  /** For SL3, SL4 and SL5: the first half-year the story holds the level and
   * keeps holding it to 2035; null if it never does. */
  heldFrom: Record<3 | 4 | 5, number | null>;
}

/**
 * For the SL5Con deck: one story, in one world, with the room's overrides.
 *
 *   storySlOutcome({ blocks, model, storyId: "crash-program",
 *                    world: { sliders: DEFAULT_SLIDERS },
 *                    overrides: { strongMultiplier: 0.2, leadTimeMonths: { "PHY-01": 30 } } })
 *
 * With `world.sliders` = `DEFAULT_SLIDERS` and no overrides it is what the
 * story plays in the app, sampled every half-year.
 */
export function storySlOutcome(input: {
  blocks: Block[];
  model: ThreatModel;
  storyId: string;
  world: StoryWorld;
  overrides?: EngineOverrides;
}): StoryOutcome {
  const script = SCRIPTS.find((s) => s.id === input.storyId);
  if (!script || script.type !== "scripted") throw new Error(`storySlOutcome: no scripted story "${input.storyId}"`);
  const samples = storySlSeries(script, input);
  return {
    storyId: script.id,
    samples,
    heldFrom: { 3: heldFromYear(samples, 3), 4: heldFromYear(samples, 4), 5: heldFromYear(samples, 5) },
  };
}
