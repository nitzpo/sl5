import { useDeferredValue, useMemo } from "react";
import { useSimulationStore } from "./simulation";
import { applyBudgetConstraint, scorePosture } from "../engine";
import type { PostureInput, PostureScore } from "../engine/posture";
import type { Block, BlockState, Sliders, ThreatModel } from "../engine/types";
import { recommendInvestments, type InvestmentAnalysis } from "../utils/ciso-recommendations";
import { servedInYear, type ServingTrigger } from "../engine/serving";
import { whatsNext, type WhatsNext } from "../model/whats-next";

/**
 * Just the money: planned spend and which blocks the budget can't pay for.
 * Separate from `useScore` so the playback transport, which renders every
 * frame, doesn't pay for a full scoring pass.
 */
export function useBudgetStatus(): {
  spentMillions: number;
  budgetExceededIds: Set<string>;
  budgetMillions: number;
} {
  const blocks = useSimulationStore((s) => s.blocks);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const advanceOrder = useSimulationStore((s) => s.advanceOrder);
  const budgetMillions = useSimulationStore((s) => s.sliders.budget_millions);
  const riskTolerance = useSimulationStore((s) => s.sliders.risk_tolerance);

  return useMemo(() => {
    const { exceededIds, spentMillions } = applyBudgetConstraint(
      blocks,
      blockStates,
      budgetMillions,
      { order: advanceOrder, riskTolerance }
    );
    return { spentMillions, budgetExceededIds: exceededIds, budgetMillions };
  }, [blocks, blockStates, advanceOrder, budgetMillions, riskTolerance]);
}

/** Everything `scorePosture` reads from the store. */
export interface SimulationSnapshot {
  blocks: Block[];
  threatModel: ThreatModel;
  blockStates: Record<string, BlockState>;
  advanceOrder: string[];
  year: number;
  sliders: Sliders;
  adversaryOc: number;
  /** Whether the lab serves its model at all. */
  modelServedExternally: boolean;
  /** When it leaves the public API (default never). */
  servingTrigger?: ServingTrigger;
}

/** The engine's input for the snapshot's year. The model is on the public API
 * this year only if the lab serves it and the world's serving trigger has not
 * fired yet (`servedInYear`), so the rail, the catalogue and the next-defense
 * ranking all read the selected year's serving, as a story does. */
export function postureInput(s: SimulationSnapshot): PostureInput {
  return {
    blocks: s.blocks,
    model: s.threatModel,
    blockStates: s.blockStates,
    advanceOrder: s.advanceOrder,
    year: s.year,
    sliders: s.sliders,
    adversaryOc: s.adversaryOc,
    modelServedExternally: servedInYear(s.year, {
      modelServedExternally: s.modelServedExternally,
      servingTrigger: s.servingTrigger,
      aiTimeline: s.sliders.ai_timeline,
    }),
  };
}

/**
 * The score for one store snapshot. Every number on screen — the rail, the
 * catalogue's path and badges, the approach lanes, the race strip at the
 * store's year — reads this one `scorePosture` result, so no two panels can
 * disagree about the same posture (`tests/engine/posture.test.ts`).
 */
export function deriveScore(snapshot: SimulationSnapshot): PostureScore {
  return scorePosture(postureInput(snapshot));
}

/** The store's simulation inputs, memoised as one object. UI-only store
 * changes (drawer, selection) don't produce a new one. */
export function usePostureInput(): PostureInput {
  const blocks = useSimulationStore((s) => s.blocks);
  const threatModel = useSimulationStore((s) => s.threatModel);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const advanceOrder = useSimulationStore((s) => s.advanceOrder);
  const year = useSimulationStore((s) => s.year);
  const sliders = useSimulationStore((s) => s.sliders);
  const adversaryOc = useSimulationStore((s) => s.adversaryOc);
  const modelServedExternally = useSimulationStore((s) => s.modelServedExternally);
  const servingTrigger = useSimulationStore((s) => s.servingTrigger);
  return useMemo(
    () =>
      postureInput({
        blocks,
        threatModel,
        blockStates,
        advanceOrder,
        year,
        sliders,
        adversaryOc,
        modelServedExternally,
        servingTrigger,
      }),
    [blocks, threatModel, blockStates, advanceOrder, year, sliders, adversaryOc, modelServedExternally, servingTrigger]
  );
}

/**
 * `scorePosture`, memoised on the identity of its inputs. The rail, the
 * catalogue, the path caption, the drawer and the click feedback all ask for
 * the same posture's score; one entry is enough to make that one run.
 */
let lastScore: { key: unknown[]; score: PostureScore } | null = null;
export function cachedScore(input: PostureInput): PostureScore {
  const key = [
    input.blocks,
    input.model,
    input.blockStates,
    input.advanceOrder,
    input.year,
    input.sliders,
    input.adversaryOc,
    input.modelServedExternally,
  ];
  if (lastScore && lastScore.key.every((k, i) => k === key[i])) return lastScore.score;
  const score = scorePosture(input);
  lastScore = { key, score };
  return score;
}

/** The live score. `scorePosture` is ~2 ms, so it runs on every click. */
export function useScore(): PostureScore {
  const input = usePostureInput();
  return useMemo(() => cachedScore(input), [input]);
}

/**
 * The engine-ranked next moves. Each candidate is a full `scorePosture` run
 * (~60 of them, ~80 ms together), so this reads a deferred copy of the inputs:
 * the click repaints the catalogue and the verdict first, and the ranking
 * follows a beat later. Skipped during playback, where the posture changes
 * every frame.
 */
export function useRecommendations(limit = 3): { analysis: InvestmentAnalysis | null; stale: boolean } {
  const input = usePostureInput();
  const playbackActive = useSimulationStore((s) => s.playbackActive);
  // Coverage mode ranks by completeness gained per $M, paths mode by the
  // campaign cut; switching re-ranks, so the mode is deferred with the inputs.
  const mode = useSimulationStore((s) => s.scoringMode);
  const deferred = useDeferredValue(input);
  const deferredMode = useDeferredValue(mode);
  // New money only: a block the programme already pays for is never offered.
  const analysis = useMemo(
    () =>
      playbackActive || deferred.blocks.length === 0
        ? null
        : recommendInvestments(deferred, { limit, objective: deferredMode, newOnly: true }),
    [deferred, deferredMode, limit, playbackActive]
  );
  return { analysis, stale: deferred !== input || deferredMode !== mode };
}

/**
 * "What's next" under the first tier that still gets through: the same
 * ranking aimed at that tier (~60 `scorePosture` runs), so it reads a deferred
 * copy of the inputs like `useRecommendations`. Skipped during playback.
 */
export function useWhatsNext(): { next: WhatsNext | null; stale: boolean } {
  const input = usePostureInput();
  const playbackActive = useSimulationStore((s) => s.playbackActive);
  const deferred = useDeferredValue(input);
  const next = useMemo(
    () => (playbackActive || deferred.blocks.length === 0 ? null : whatsNext(deferred)),
    [deferred, playbackActive]
  );
  return { next, stale: deferred !== input };
}
