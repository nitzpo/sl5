import { getAiCapability } from "./ai-curve";

/**
 * When the top model leaves the public API: a world setting, not part of the
 * lab's security plan. The user (29 Nov 2026, Notion rows 21–22): "it's an
 * outside trigger (regulation, or models too dangerous to serve); the lab only
 * carries it out. Make it a world setting: never, a given year, or once AI
 * capability passes a level. It shows on the timeline as an event, and every
 * story runs under it."
 *
 * - `never` (the default): served for as long as the lab serves it.
 * - `year`: served before `year`, internal from it.
 * - `capability`: served until AI capability on the world's AI timeline
 *   (`getAiCapability`, 0–1) reaches `level`, internal from then.
 *
 * It only ever takes the model OFF the API. A lab that does not serve its
 * model (`modelServedExternally` false, "always internal") is internal every
 * year whatever the trigger says. Restricted serving (vetted customers from a
 * hardened facility) is a separate, later proposal.
 */
export type ServingTrigger =
  | { kind: "never" }
  | { kind: "year"; year: number }
  | { kind: "capability"; level: number };

export const SERVING_NEVER: ServingTrigger = { kind: "never" };

/** Whether the trigger has fired by `year` on this AI timeline. */
export function servingTriggered(trigger: ServingTrigger | undefined, year: number, aiTimeline: number): boolean {
  if (!trigger || trigger.kind === "never") return false;
  if (trigger.kind === "year") return year >= trigger.year - 1e-9;
  return getAiCapability(year, aiTimeline) >= trigger.level - 1e-9;
}

/**
 * Whether the model is on the public API in `year`: the lab serves it
 * (`modelServedExternally`) and the outside trigger has not fired. This is
 * the value every year's score takes as `modelServedExternally` — the rail at
 * the selected year, the race strip, the stories and `storySlOutcome`.
 */
export function servedInYear(
  year: number,
  world: { modelServedExternally: boolean; servingTrigger?: ServingTrigger; aiTimeline: number }
): boolean {
  return world.modelServedExternally && !servingTriggered(world.servingTrigger, year, world.aiTimeline);
}

/**
 * The first month the trigger fires, or null if it never does by `horizon`.
 * What the timeline marks as the event "the top model leaves the public API".
 */
export function servingTriggerYear(
  trigger: ServingTrigger | undefined,
  aiTimeline: number,
  from = 2024,
  horizon = 2036
): number | null {
  if (!trigger || trigger.kind === "never") return null;
  if (trigger.kind === "year") return trigger.year <= horizon ? Math.max(from, trigger.year) : null;
  for (let m = Math.round(from * 12); m <= horizon * 12; m++) {
    const year = m / 12;
    if (servingTriggered(trigger, year, aiTimeline)) return year;
  }
  return null;
}

/** A trigger read from a save or a share link, or `never` if it is malformed. */
export function parseServingTrigger(value: unknown): ServingTrigger {
  if (!value || typeof value !== "object") return SERVING_NEVER;
  const v = value as { kind?: unknown; year?: unknown; level?: unknown };
  if (v.kind === "year" && typeof v.year === "number" && Number.isFinite(v.year)) return { kind: "year", year: v.year };
  if (v.kind === "capability" && typeof v.level === "number" && Number.isFinite(v.level))
    return { kind: "capability", level: Math.min(1, Math.max(0, v.level)) };
  return SERVING_NEVER;
}
