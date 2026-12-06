import type { ServingTrigger } from "../engine/serving";
import type { Block, Sliders, ThreatModel } from "../engine/types";
import { scheduleOptionsFor, storySchedule, storySliderOverrides } from "./plan";
import { SCRIPTS } from "./scripts";
import { storyWorld } from "./story-world";

/**
 * Plan the threat-ordered stories (Proactive, the Crash Program; D34) ahead of
 * need, in the two worlds the app asks for them in:
 *
 * - the reader's world, which the race and the timeline's story lines use
 *   (`storySlSeries`: the reader's sliders under each story's own);
 * - the world each story plays in (`storyWorld`, which pins the bar, AI pace
 *   and misalignment), for when the reader starts it.
 *
 * For a reader on the defaults the two are the same world. Each plan takes a
 * fraction of a second; done once, every later ask finds it in the plan cache
 * (`storySchedule`), so the first view or story that needs one doesn't wait.
 */
export function warmStoryPlans(input: {
  blocks: Block[];
  model: ThreatModel;
  sliders: Sliders;
  modelServedExternally: boolean;
  servingTrigger?: ServingTrigger;
}): void {
  const { blocks, model, servingTrigger } = input;
  if (blocks.length === 0) return;
  for (const script of SCRIPTS) {
    if (script.type !== "scripted" || script.plan?.order !== "threat") continue;
    const readers = { ...input.sliders, ...storySliderOverrides(script, blocks) } as Sliders;
    storySchedule(script, blocks, scheduleOptionsFor(readers, undefined, { model, modelServedExternally: input.modelServedExternally, servingTrigger }));
    const played = storyWorld(script, { sliders: input.sliders }, blocks);
    storySchedule(script, blocks, scheduleOptionsFor(played.sliders, undefined, { model, modelServedExternally: played.modelServedExternally, servingTrigger }));
  }
}

/** Run `task` when the browser is idle (soon after startup), or on the next
 * turn where there is no idle callback. Returns a cancel function. */
export function whenIdle(task: () => void): () => void {
  const w = globalThis as typeof globalThis & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (w.requestIdleCallback && w.cancelIdleCallback) {
    const id = w.requestIdleCallback(task, { timeout: 2000 });
    return () => w.cancelIdleCallback!(id);
  }
  const id = setTimeout(task, 0);
  return () => clearTimeout(id);
}
