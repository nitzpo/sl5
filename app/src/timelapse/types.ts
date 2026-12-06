import type { BlockState, Sliders } from "../engine/types";

export interface TimeLapseDeployment {
  blockId: string;
  startYear: number;
}

export interface TimeLapseAnnotation {
  atYear: number;
  message: string;
  /** What the beat points at while its words are on screen: a block (ringed),
   * a scenario (`chain`: its approach's path is drawn), or an approach by id
   * (its path is drawn), for a way in no scenario tells, such as the served
   * model. */
  highlight?: { type: "chain" | "block" | "approach"; id: string };
}

/**
 * A story's plan as a rule instead of hand-picked start years (the user, 29
 * Nov 2026, Notion rows 14 and 17: "story ordering follows a rule with two
 * tracks"). `timelapse/plan.ts` turns it into deployments, in the world the
 * story is scored in (its build pace and lead times, its budget).
 *
 * 1. Research track: every `research_required` control in the plan starts its
 *    research on the plan's first day, outside the management capacity.
 * 2. Deployment track: everything else, in half-year waves limited by
 *    management capacity (`waveCapacity` programmes in build at once), in the
 *    plan's order — quick wins first within each SL tier (`order: "tier"`), or
 *    as listed (`order: "listed"`).
 * 3. The budget still caps: a programme the rest of the budget can't pay for
 *    is left out, and so is anything that requires it.
 * 4. `order: "threat"` (D34, Dec 2026): the budget buys what `"tier"` buys,
 *    and the threat decides when each bought programme starts: every
 *    half-year the free places go to what most cuts the lowest tier still
 *    getting through and the lab's own model (`threatOrder` in plan.ts).
 */
export interface StoryPlan {
  /** What the plan buys: the whole catalogue less `leaveOut`, or these block
   * ids. */
  buys: "catalogue" | readonly string[];
  /** For `buys: "catalogue"`: blocks left out, each with its one-line reason. */
  leaveOut?: Readonly<Record<string, string>>;
  /** "tier": by the SL tier that first requires the control (a prerequisite
   * goes with the earliest control that needs it), then quick wins first
   * (lead time at the world's build pace), then cost. "listed": as `buys`
   * lists them. "threat": funded in the "tier" order (the same programmes
   * bought), started threat-first in the world the story is scored in
   * (`ScheduleOptions.world`). Either way a programme comes after what it
   * requires. */
  order: "tier" | "listed" | "threat";
  /** Programmes the deployment track has in build (started, not yet deployed)
   * at once. `EngineOverrides.waveCapacity` replaces it. */
  waveCapacity: number;
  /** "everything": the story's budget is what the whole plan costs at its cost
   * basis, computed from the catalogue (`storySliderOverrides` in plan.ts), so
   * the budget never leaves anything out, however the catalogue grows. The
   * script then sets no `budget_millions` of its own. */
  budget?: "everything";
}

export interface TimeLapseScript {
  id: string;
  name: string;
  description: string;
  type: "scripted" | "passthrough";
  startYear?: number;
  endYear?: number;
  initialBlockStates?: Record<string, BlockState>;
  /** Sliders the story sets, over the pinned story world (`story-world.ts`). */
  sliderOverrides?: Partial<Sliders>;
  /** Whether the story's model is served through an API. Default: served. The
   * world's serving trigger can still take it off the API (`engine/serving.ts`). */
  modelServedExternally?: boolean;
  /** Hand-set start years (Reactive CISO, the incident-driven story). A story
   * with a `plan` has its deployments computed from it instead. */
  deployments?: TimeLapseDeployment[];
  plan?: StoryPlan;
  annotations?: TimeLapseAnnotation[];
}

export type PlaybackSpeed = 0.5 | 1 | 2 | 4;
export type PlaybackState = "idle" | "playing" | "paused";
