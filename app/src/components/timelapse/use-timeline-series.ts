import { useDeferredValue, useMemo } from "react";
import { useSimulationStore } from "../../store/simulation";
import { usePostureInput } from "../../store/derived";
import { SCRIPTS, STORY_START } from "../../timelapse/scripts";
import { TIMELINE_END } from "../../utils/timeline";
import { slOverYears, storySlSeries, RACE_YEARS, type SlSample } from "../../model/race";
import { SL5_POSSIBLE_STORY, sl5PossibleFrom, type Sl5Possible } from "../../model/sl5-possible";
import type { ServingTrigger } from "../../engine/serving";
import type { Block, Sliders, ThreatModel } from "../../engine/types";
import type { TimeLapseScript } from "../../timelapse/types";

/**
 * The timeline's series, shared by the strip under the map and the full chart
 * in the Timeline tab. Each sample is one `scorePosture` run, so everything
 * here is memoised on what it reads, never on the year (a playback frame or a
 * year scrub changes only the year), and the last result is kept at module
 * level so the strip and the chart, or a remount, don't run it twice.
 */

/** One memo slot keyed on the identity of its inputs (as `cachedScore`). */
function memoOne<T>() {
  let last: { key: unknown[]; value: T } | null = null;
  return (key: unknown[], make: () => T): T => {
    if (last && last.key.length === key.length && last.key.every((k, i) => k === key[i])) return last.value;
    const value = make();
    last = { key, value };
    return value;
  };
}

const mineMemo = memoOne<SlSample[]>();
const storyMemo = memoOne<SlSample[]>();
const worldMemo = memoOne<WorldLines>();

/**
 * The series: a playing story's level (its plan run to each half-year, in the
 * world it plays in), or, with no story, your posture held as it is, scored at
 * each half-year. Your posture is read deferred, so a click repaints the
 * catalogue and the rail first; `stale` says the line is a beat behind.
 */
export function useTimelineSeries(script: TimeLapseScript | null): { samples: SlSample[]; stale: boolean } {
  const blocks = useSimulationStore((s) => s.blocks);
  const model = useSimulationStore((s) => s.threatModel);
  const sliders = useSimulationStore((s) => s.sliders);
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const story = useMemo(
    () =>
      script
        ? storyMemo([script, blocks, model, sliders, servesIt, trigger], () =>
            storySlSeries(script, {
              blocks,
              model,
              world: { sliders, modelServedExternally: servesIt, servingTrigger: trigger },
            })
          )
        : null,
    [script, blocks, model, sliders, servesIt, trigger]
  );
  // Never while a story plays: its frames change the block states.
  const live = usePostureInput();
  const deferred = useDeferredValue(live);
  const { blockStates, advanceOrder, adversaryOc } = deferred;
  const mine = useMemo(
    () =>
      script
        ? null
        : mineMemo([deferred.blocks, deferred.model, blockStates, advanceOrder, deferred.sliders, adversaryOc, servesIt, trigger], () =>
            slOverYears(
              { blocks: deferred.blocks, model: deferred.model, blockStates, advanceOrder, sliders: deferred.sliders, adversaryOc, modelServedExternally: servesIt },
              RACE_YEARS,
              trigger
            )
          ),
    [script, deferred.blocks, deferred.model, blockStates, advanceOrder, deferred.sliders, adversaryOc, servesIt, trigger]
  );
  return { samples: story ?? mine ?? [], stale: !script && (deferred.blockStates !== live.blockStates || deferred.sliders !== live.sliders) };
}

export interface StoryLine {
  id: string;
  name: string;
  samples: SlSample[];
}

export interface WorldLines {
  /** Each scripted story's level in your world, from 2026. */
  stories: StoryLine[];
  /** The earliest SL5 if everything starts now (the Crash Program's
   * first-held SL5 year in your world). */
  sl5: Sl5Possible;
}

/** The faint story lines are context, so a sample a year is enough (half the
 * runs); the SL5 year itself is read from half-years. */
const STORY_LINE_YEARS: number[] = Array.from({ length: TIMELINE_END - STORY_START + 1 }, (_, i) => STORY_START + i);

function worldLines(blocks: Block[], model: ThreatModel, sliders: Sliders, servesIt: boolean, trigger: ServingTrigger | undefined): WorldLines {
  const world = { sliders, modelServedExternally: servesIt, servingTrigger: trigger };
  const sl5 = sl5PossibleFrom({ blocks, model, world });
  const stories = SCRIPTS.filter((s) => s.type === "scripted").map((script) => ({
    id: script.id,
    name: script.name,
    // The Crash Program's line is the SL5 run itself.
    samples: script.id === SL5_POSSIBLE_STORY ? sl5.samples : storySlSeries(script, { blocks, model, world, years: STORY_LINE_YEARS }),
  }));
  return { stories, sl5 };
}

/**
 * The stories as faint lines and the "SL5 possible from" marker, both in your
 * world (your AI pace, bar, build pace and serving; each story keeps its own
 * budget and cooperation). About sixty `scorePosture` runs, so they read a
 * deferred copy of the world and are skipped while a story plays (the strip
 * then shows only that story). They don't read your blocks: a click never
 * recomputes them.
 */
export function useWorldLines(enabled: boolean): { lines: WorldLines | null; stale: boolean } {
  const blocks = useSimulationStore((s) => s.blocks);
  const model = useSimulationStore((s) => s.threatModel);
  const sliders = useSimulationStore((s) => s.sliders);
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const live = useMemo(() => ({ sliders, servesIt, trigger }), [sliders, servesIt, trigger]);
  // Null on the first render, so the app paints before the first run.
  const deferred = useDeferredValue<typeof live | null>(live, null);
  const lines = useMemo(
    () =>
      enabled && deferred && blocks.length > 0
        ? worldMemo([blocks, model, deferred.sliders, deferred.servesIt, deferred.trigger], () =>
            worldLines(blocks, model, deferred.sliders, deferred.servesIt, deferred.trigger)
          )
        : null,
    [enabled, blocks, model, deferred]
  );
  return { lines, stale: deferred !== live };
}
