import { getAiCapability } from "../engine/ai-curve";
import { scorePosture, type PostureInput } from "../engine/posture";
import type { EngineOverrides } from "../engine/overrides";
import { servedInYear, type ServingTrigger } from "../engine/serving";
import type { BandWord } from "../engine/threat-sl";
import type { AttackVector, Block, Sliders, ThreatModel } from "../engine/types";
import { SCRIPTS } from "../timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../timelapse/compute-script-state";
import { scheduleOptionsFor, storySliderOverrides } from "../timelapse/plan";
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

/** The year the front arrives, or null if it stays beyond `horizon`. Monthly.
 * `afterTopRate` is the world's AI rise after 2030 (`aiAfterTopRateOf`); it
 * only matters for a shift below 1. */
export function threatFrontYear(aiTimeline: number, shift: number, horizon = 2036, afterTopRate = 0): number | null {
  if (shift <= 0) return null;
  for (let m = 0; m <= (horizon - TIMELINE_START) * 12; m++) {
    const year = TIMELINE_START + m / 12;
    if (shift * getAiCapability(year, aiTimeline, undefined, afterTopRate) >= FRONT_LIFT - 1e-9) return year;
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
  /** Campaign success for OC1..OC5 that year (index 0 = OC1), from the same
   * scoring pass: the timeline chart draws the selected tier's band from it.
   * Optional so hand-built samples (tests) can leave it out. */
  tierP?: number[];
  /** The rogue-AI meter that year, from the same scoring pass
   * (`PostureScore.rogueAi`; outside the SL, which counts human attackers
   * only). Set by the story series (`storySlSeries`, `storySlOutcome`). */
  rogueAi?: SampleRogueAi;
}

/** The rogue-AI meter in a sample: the lab's own model, at the year's AC band. */
export interface SampleRogueAi {
  /** If the model is misaligned (it tries): its easiest path's success. The
   * meter's main, conditional reading. */
  p: number;
  /** Overall this year: `sliders.ai_propensity` (how likely it is
   * misaligned) × p. */
  overall: number;
  /** `p` in words against the world's bar. */
  band: BandWord;
}

/** Half-year grid across the timeline: 2024, 2024.5, … 2035. */
export const RACE_YEARS: number[] = Array.from(
  { length: (TIMELINE_END - TIMELINE_START) * 2 + 1 },
  (_, i) => TIMELINE_START + i / 2
);

/** The current posture held fixed, scored at each year — through
 * `scorePosture`, so the strip at the store's year reads the rail's SL. The
 * world's serving trigger takes a served model off the API from the year it
 * fires (`servedInYear`); `input.modelServedExternally` is whether the lab
 * serves it at all. */
export function slOverYears(
  input: Omit<PostureInput, "year">,
  years: number[] = RACE_YEARS,
  servingTrigger?: ServingTrigger
): SlSample[] {
  return years.map((year) => {
    const modelServedExternally = servedInYear(year, {
      modelServedExternally: input.modelServedExternally,
      servingTrigger,
      aiTimeline: input.sliders.ai_timeline,
    });
    const { sl, tiers } = scorePosture({ ...input, year, modelServedExternally });
    return { year, level: sl.level, progress: sl.progress, value: sl.value, marginal: sl.marginal, tierP: tiers.map((t) => t.p) };
  });
}

// --------------------------------------------------------------------------
// A story's level over the years (the race's story lines, the talk deck)
// --------------------------------------------------------------------------

/** The world a story is scored in. */
export interface StoryWorld {
  /** Every slider the story does not set itself. The story's own
   * `sliderOverrides` win over these, as they do in playback. Pass
   * `DEFAULT_SLIDERS` (engine/defaults.ts) for the world a story plays in
   * for a reader on the defaults (playback pins the bar, AI pace, AI after
   * 2030 and propensity to those defaults; `timelapse/story-world.ts`). The build pace
   * (`build_pace`) is the world's: stories don't pin it. */
  sliders: Sliders;
  /** Sliders forced over the story's own, e.g. a room's vote on vendor
   * cooperation. */
  forced?: Partial<Sliders>;
  /** Whether the lab serves its model at all. Default: the story's own
   * `modelServedExternally`, else served. */
  modelServedExternally?: boolean;
  /** When the top model leaves the public API (`engine/serving.ts`). Default:
   * never. `overrides.servingTrigger` wins over it. */
  servingTrigger?: ServingTrigger;
  /** The adversary tier for the readouts; the SL itself is over every tier.
   * Default 4. */
  adversaryOc?: number;
}

/** The half-years a story is sampled at: from its start (2026) to the end of
 * the axis. */
export function storyYears(script: TimeLapseScript): number[] {
  const start = script.startYear ?? TIMELINE_START;
  return RACE_YEARS.filter((y) => y >= start - 1e-9);
}

/**
 * A scripted story's SL at each of `years` (default: every half-year from its
 * start): its schedule run to that year in this world — its plan at the
 * world's build pace and the overrides' lead times, pace and wave capacity,
 * and, for a threat-ordered plan, its start order chosen in this same world
 * (sliders, serving, overrides) — funded in its own order, and scored through
 * `scorePosture` with the rest of the overrides, on the public API or not each
 * year as the serving trigger says.
 */
export function storySlSeries(
  script: TimeLapseScript,
  input: { blocks: Block[]; model: ThreatModel; world: StoryWorld; overrides?: EngineOverrides; years?: number[] }
): SlSample[] {
  const { blocks, model, world, overrides } = input;
  const sliders = { ...world.sliders, ...storySliderOverrides(script, blocks), ...world.forced } as Sliders;
  const servesIt = world.modelServedExternally ?? script.modelServedExternally ?? true;
  const servingTrigger = overrides?.servingTrigger ?? world.servingTrigger;
  // The schedule in the world the story is scored in: a threat-ordered plan
  // reads it (`plan.ts`), so a what-if re-plans the story.
  const schedule = scheduleOptionsFor(sliders, overrides, { model, modelServedExternally: servesIt, servingTrigger });
  const advanceOrder = scriptAdvanceOrder(script, blocks, schedule);
  return (input.years ?? storyYears(script)).map((year) => {
    const { sl, tiers, rogueAi } = scorePosture({
      blocks,
      model,
      blockStates: computeScriptBlockStates(script, year, blocks, schedule),
      advanceOrder,
      year,
      sliders,
      adversaryOc: world.adversaryOc ?? 4,
      modelServedExternally: servedInYear(year, {
        modelServedExternally: servesIt,
        servingTrigger,
        aiTimeline: sliders.ai_timeline,
      }),
      overrides,
    });
    return {
      year,
      level: sl.level,
      progress: sl.progress,
      value: sl.value,
      marginal: sl.marginal,
      tierP: tiers.map((t) => t.p),
      rogueAi: { p: rogueAi.p, overall: rogueAi.overall, band: rogueAi.band },
    };
  });
}

/** The first sample from which the level is at least `level` at every later
 * sample; null if the last one is below it. */
export function heldFromYear(samples: SlSample[], level: number): number | null {
  let from: number | null = null;
  for (let i = samples.length - 1; i >= 0 && samples[i].level >= level; i--) from = samples[i].year;
  return from;
}

/** The first sample at or above `level`, whether or not it holds; null if none. */
export function firstReachedYear(samples: SlSample[], level: number): number | null {
  return samples.find((s) => s.level >= level)?.year ?? null;
}

export interface StoryOutcome {
  storyId: string;
  /** The SL at each half-year from the story's start (2026) to 2035. */
  samples: SlSample[];
  /** For SL3, SL4 and SL5: the first half-year the story holds the level and
   * keeps holding it to 2035; null if it never does. */
  heldFrom: Record<3 | 4 | 5, number | null>;
  /** For SL3, SL4 and SL5: the first half-year the story reaches the level,
   * even if it slips back later; null if it never does. */
  firstReached: Record<3 | 4 | 5, number | null>;
  /** The highest SL value (level + progress) over the samples. */
  peakSl: number;
  /** The first half-year at that peak. */
  peakYear: number;
}

/**
 * For the SL5Con deck: one story, in one world, with the room's overrides.
 *
 *   storySlOutcome({ blocks, model, storyId: "crash-program",
 *                    world: { sliders: DEFAULT_SLIDERS, servingTrigger: { kind: "year", year: 2028 } },
 *                    overrides: { strongMultiplier: 0.2, waveCapacity: 8, leadTimeMonths: { "PHY-01": 30 } } })
 *
 * With `world.sliders` = `DEFAULT_SLIDERS` and no overrides it is what the
 * story plays in the app for a reader on the defaults, sampled every half-year.
 * Each sample carries the rogue-AI meter too (`sample.rogueAi`: `p` if the
 * model is misaligned, `overall`, `band`), and the outcome its peak SL
 * (`peakSl`, `peakYear`).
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
  const peak = samples.reduce((m, s) => (s.value > m.value ? s : m), samples[0]);
  return {
    storyId: script.id,
    samples,
    heldFrom: { 3: heldFromYear(samples, 3), 4: heldFromYear(samples, 4), 5: heldFromYear(samples, 5) },
    firstReached: { 3: firstReachedYear(samples, 3), 4: firstReachedYear(samples, 4), 5: firstReachedYear(samples, 5) },
    peakSl: peak.value,
    peakYear: peak.year,
  };
}
