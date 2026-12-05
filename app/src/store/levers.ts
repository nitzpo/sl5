import { useDeferredValue, useMemo } from "react";
import { useSimulationStore } from "./simulation";
import { selectGhostLever, useUiStore } from "./ui";
import { usePostureInput } from "./derived";
import { budgetMaxMillions } from "../model/settings";
import { leverInput, leverLabel, whatWouldHelp, type LeverContext, type LeverEffect, type LeverId } from "../model/what-would-help";
import { RACE_YEARS, slOverYears, type SlSample } from "../model/race";
import { SCRIPTS } from "../timelapse/scripts";
import { storySliderOverrides } from "../timelapse/plan";
import type { Block } from "../engine/types";

/** The budget slider's top (the Parameters panel's), which is the budget
 * lever's favourable end. Each story's budget is read as playback reads it
 * (`storySliderOverrides`): the Crash Program's is its whole plan's cost,
 * computed from the catalogue. */
export function budgetTop(blocks: Block[]): number {
  return budgetMaxMillions(
    blocks,
    SCRIPTS.map((s) => (s.type === "scripted" ? storySliderOverrides(s, blocks).budget_millions : undefined) ?? 0)
  );
}

function useLeverContext(): LeverContext {
  const blocks = useSimulationStore((s) => s.blocks);
  const servesModel = useSimulationStore((s) => s.modelServedExternally);
  const budgetMax = useMemo(() => budgetTop(blocks), [blocks]);
  return useMemo(() => ({ budgetMax, servesModel }), [budgetMax, servesModel]);
}

/**
 * Every lever at its favourable end, on the current posture (about five
 * `scorePosture` runs). Reads a deferred copy of the inputs, so dragging a
 * slider or clicking blocks quickly repaints first and the what-ifs follow.
 */
export function useLeverEffects(): { effects: LeverEffect[]; stale: boolean } {
  const input = usePostureInput();
  const ctx = useLeverContext();
  const deferred = useDeferredValue(input);
  const effects = useMemo(() => (deferred.blocks.length === 0 ? [] : whatWouldHelp(deferred, ctx)), [deferred, ctx]);
  return { effects, stale: deferred !== input };
}

export interface LeverGhost {
  id: LeverId;
  label: string;
  /** Your posture held as it is, with the lever at its favourable end, at
   * each half-year (the same grid as the timeline's own line). */
  samples: SlSample[];
}

/**
 * The "with this lever" line for the timeline chart: set while a lever in
 * "What would help" is hovered (the UI store's `ghostLever`), null otherwise.
 * The chart draws it beside its own line for your posture; it is scored the
 * same way (`slOverYears`, the world's serving trigger), so the two differ
 * only by the lever.
 */
export function useLeverGhost(): LeverGhost | null {
  const id = useUiStore(selectGhostLever);
  const input = usePostureInput();
  const ctx = useLeverContext();
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const deferred = useDeferredValue(input);
  const deferredId = useDeferredValue(id);
  return useMemo(() => {
    if (!deferredId || deferred.blocks.length === 0) return null;
    // The year's resolved serving is replaced by whether the lab serves at
    // all: the trigger is applied per year, as the timeline does.
    const base = { ...deferred, modelServedExternally: ctx.servesModel };
    const withIt = leverInput(deferredId, base, ctx);
    if (!withIt) return null;
    return { id: deferredId, label: leverLabel(deferredId), samples: slOverYears(withIt, RACE_YEARS, trigger) };
  }, [deferredId, deferred, ctx, trigger]);
}
