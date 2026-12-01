import { scorePosture, type PostureInput, type PostureScore } from "../engine/posture";
import { blockEffectiveness } from "../engine/scoring";
import type { Block, BlockState, Sliders, ThreatModel } from "../engine/types";
import { bandLine, diffScores, levelLine, type BandChange } from "./change";
import { EVERYDAY_SETTINGS } from "./settings";
import { money } from "./words";
import { blockName, vectorName } from "./names";

/**
 * "What would help": v1's Policy tab, rebuilt on the engine. For each lever
 * the lab or the world controls, the current posture is scored once more with
 * that lever at its favourable end, and the difference is said in words: the
 * level now and with it, the tiers whose band word changes, and which blocks
 * it unlocks or makes stronger. Nothing here is a separate model: every number
 * is `scorePosture`'s, and "stronger" is the engine's own `blockEffectiveness`
 * rising for a block you have built.
 */

export type LeverId = "gov_cooperation" | "vendor_cooperation" | "org_transformation" | "budget_millions" | "serving";

export const LEVER_IDS: readonly LeverId[] = ["gov_cooperation", "vendor_cooperation", "org_transformation", "budget_millions", "serving"];

export interface LeverContext {
  /** The budget slider's top (`budgetMaxMillions`): the lever's favourable end. */
  budgetMax: number;
  /** Whether the lab serves its model at all (the store's setting, not the
   * year's resolved value): "not served" is the serving lever's best. */
  servesModel: boolean;
}

export interface LeverEffect {
  id: LeverId;
  label: string;
  /** The setting now and at its best, in words. */
  now: string;
  best: string;
  /** Already at its favourable end: nothing to try. */
  atBest: boolean;
  /** The posture with the lever at its favourable end (for the timeline's
   * "with this lever" line). */
  input: PostureInput;
  levelFrom: number;
  levelTo: number;
  /** "Up from SL2 to SL3." / "Still SL2, a little closer to SL3." */
  levelLine: string;
  bands: BandChange[];
  bandLines: string[];
  /** Blocks it unlocks: planned, not built now, built with the lever. */
  unlocks: string[];
  /** Blocks you have built that it makes stronger, strongest gain first. */
  stronger: string[];
  /** How many blocks it would strengthen that you haven't built yet. */
  unbuilt: number;
  /** What else it does, in words (from the data's own flags). */
  notes: string[];
  /** Anything on screen would move. */
  moved: boolean;
}

const BUILT = (s: BlockState | undefined) => !!s && s !== "not_started";

/** The posture with one lever at its favourable end, or null when it is there already. */
export function leverInput(id: LeverId, input: PostureInput, ctx: LeverContext): PostureInput | null {
  if (id === "serving") return input.modelServedExternally ? { ...input, modelServedExternally: false } : null;
  const best = id === "budget_millions" ? ctx.budgetMax : 1;
  if ((input.sliders[id] ?? 0) >= best) return null;
  return { ...input, sliders: { ...input.sliders, [id]: best } };
}

function words(id: LeverId, sliders: Sliders, served: boolean): string {
  if (id === "serving") return served ? "Served on a public API" : "Not served";
  const s = EVERYDAY_SETTINGS.find((x) => x.key === id)!;
  return id === "budget_millions" ? money(sliders.budget_millions) : s.word(sliders[id] ?? 0);
}

/** The lever's name, as the Parameters panel labels it. */
export function leverLabel(id: LeverId): string {
  if (id === "serving") return "Serving";
  return EVERYDAY_SETTINGS.find((x) => x.key === id)!.label;
}

/** The data's own flags for what government help does, beyond the sliders'
 * effect on block strength. `gov_accelerable` (faster builds) is read when
 * the data has it. */
function governmentNotes(blocks: Block[], model: ThreatModel, built: (id: string) => boolean): string[] {
  const notes: string[] = [];
  const strong: string[] = [];
  for (const b of blocks) {
    for (const c of b.counters ?? []) {
      if (!c.strong_needs_government || c.strength !== "strong") continue;
      strong.push(`${blockName(b.id)} against ${vectorName(c.vector_id).toLowerCase()}${built(b.id) ? "" : " (once built)"}`);
    }
  }
  if (strong.length) notes.push(`Strong only with a government partner: ${strong.join("; ")}.`);
  const relieved = model.vectors.filter((v) => v.needs_government && v.headline !== false).map((v) => vectorName(v.id).toLowerCase());
  if (relieved.length) notes.push(`Eases what no lab can stop alone: ${relieved.join(", ")}.`);
  const faster = blocks.filter((b) => (b as Block & { gov_accelerable?: boolean }).gov_accelerable).map((b) => blockName(b.id));
  if (faster.length) notes.push(`Builds faster: ${faster.join(", ")}.`);
  return notes;
}

export function leverEffect(id: LeverId, input: PostureInput, ctx: LeverContext, baseline?: PostureScore): LeverEffect {
  const before = baseline ?? scorePosture(input);
  const withIt = leverInput(id, input, ctx);
  const after = withIt ? scorePosture(withIt) : before;
  const d = diffScores(before, after, input.adversaryOc);
  const builtNow = (bid: string) => BUILT(before.effectiveStates[bid]);

  // Unlocked: not built now (past the budget line, or waiting on a block that
  // was), built with the lever.
  const unlocks = input.blocks
    .filter((b) => {
      const was = before.effectiveStates[b.id] ?? "not_started";
      const is = after.effectiveStates[b.id] ?? "not_started";
      return was !== is && (before.budgetExceededIds.has(b.id) || before.dependencyUnmetIds.has(b.id));
    })
    .map((b) => b.id);

  // Stronger: the engine's own block strength, with and without the lever.
  const gains: { id: string; gain: number }[] = [];
  let unbuilt = 0;
  if (withIt && id !== "serving" && id !== "budget_millions") {
    for (const b of input.blocks) {
      const state = before.effectiveStates[b.id] ?? "not_started";
      const probe: BlockState = BUILT(state) ? state : "deployed";
      const was = blockEffectiveness(b, probe, input.year, input.sliders, { aiErosion: false });
      const is = blockEffectiveness(b, probe, input.year, withIt.sliders, { aiErosion: false });
      const sng = id === "gov_cooperation" && (b.counters ?? []).some((c) => c.strong_needs_government && c.strength === "strong");
      if (is - was <= 1e-9 && !sng) continue;
      if (BUILT(state)) gains.push({ id: b.id, gain: is - was + (sng ? 1 : 0) });
      else unbuilt++;
    }
  }
  gains.sort((a, b) => b.gain - a.gain || a.id.localeCompare(b.id));

  const notes: string[] = [];
  if (id === "gov_cooperation" && withIt) notes.push(...governmentNotes(input.blocks, input.model, builtNow));
  if (id === "budget_millions" && withIt && unlocks.length === 0) {
    notes.push("Nothing you've planned is past the budget line: more money helps once you fund more.");
  }
  if (id === "serving" && withIt) {
    notes.push("Takes the served-model way in off the table, and with it the distillation meter.");
  }

  return {
    id,
    label: leverLabel(id),
    now: words(id, input.sliders, ctx.servesModel && input.modelServedExternally),
    best: id === "serving" ? "Not served" : id === "budget_millions" ? money(ctx.budgetMax) : (EVERYDAY_SETTINGS.find((x) => x.key === id)?.high ?? ""),
    atBest: !withIt,
    input: withIt ?? input,
    levelFrom: before.sl.level,
    levelTo: after.sl.level,
    levelLine: withIt ? levelLine(d) : `SL${before.sl.level}, already with it.`,
    bands: d.bands.filter((b) => b.tier > 0),
    bandLines: d.bands.filter((b) => b.tier > 0).map(bandLine),
    unlocks,
    stronger: gains.map((g) => g.id),
    unbuilt,
    notes,
    moved: d.moved,
  };
}

/** Every lever, on one posture. About five `scorePosture` runs. */
export function whatWouldHelp(input: PostureInput, ctx: LeverContext): LeverEffect[] {
  const baseline = scorePosture(input);
  return LEVER_IDS.map((id) => leverEffect(id, input, ctx, baseline));
}
