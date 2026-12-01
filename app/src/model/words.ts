import type { BandWord, Icd203Word } from "../engine/threat-sl";
import { SL_BAR_PRESETS, icd203Word } from "../engine/threat-sl";
import type { Block } from "../engine/types";
import { deployMonthsRange, NO_DEADLINE_MONTHS } from "../utils/decision-windows";

/**
 * Numbers are deliberately vague in this UI: band words with the ICD 203 word
 * on hover, an SL level with a progress bar (the decimal only in a tooltip),
 * and money and lead times as ranges. These are the only places a number
 * becomes text, so "no percentages" is a property of this file.
 */

export const BAND_WORDS: readonly BandWord[] = ["usually fails", "contested", "usually succeeds"];

export function bandIndex(band: BandWord): 0 | 1 | 2 {
  return band === "usually fails" ? 0 : band === "contested" ? 1 : 2;
}

/** Hover text for a band word. */
export function bandTitle(band: BandWord, detail: Icd203Word, what = "Campaign success"): string {
  return `${what}: ${band} — ICD 203: “${detail}”`;
}

export function money(millions: number): string {
  if (millions >= 1000) {
    const b = millions / 1000;
    return `$${b >= 10 ? Math.round(b) : b.toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (millions > 0 && millions < 1) return "<$1M";
  if (millions <= 0) return "$0";
  return `$${Math.round(millions)}M`;
}

export function moneyRange(min: number, max: number): string {
  if (Math.round(min) === Math.round(max)) return money(min);
  if (max >= 1000 && min >= 1000) return `${money(min)}–${money(max).slice(1)}`;
  if (max < 1000) return `$${Math.round(min)}–${Math.round(max)}M`;
  return `${money(min)}–${money(max)}`;
}

/** Research-gated blocks carry a 999-month sentinel (`NO_DEADLINE_MONTHS`). */
export function leadTime(min: number, max: number): string {
  if (max >= NO_DEADLINE_MONTHS) return `${min} mo +, research-gated`;
  if (min === max) return `${min} mo`;
  return `${min}–${max} mo`;
}

/** A block's lead-time range in this world, in whole months: the schedules'
 * own months (`deployMonthsRange`), so a government partnership shortens it
 * here exactly as it shortens the builds. */
export function worldLeadTime(block: Block, govCooperation: number): string {
  const { min, max } = deployMonthsRange(block, govCooperation);
  return leadTime(Math.round(min), Math.round(max));
}

/** Whether a government partnership shortens this block's build in this world
 * (B2: construction, accreditation, clearances, guards). */
export function leadShortenedByGov(block: Block, govCooperation: number): boolean {
  const r = deployMonthsRange(block, govCooperation);
  const own = block.dimensions.time_to_deploy_months;
  return Math.round(r.min) !== own.min || Math.round(r.max) !== own.max;
}

/** The level in one plain sentence: which attackers it usually stops, and
 * what the selected adversary needs (SL-n stops OC-n). */
export function levelSentence(level: number, marginal: boolean, adversaryOc: number): string {
  const oc = Math.min(5, Math.max(1, Math.round(adversaryOc)));
  const just = marginal ? ", only just" : "";
  if (level >= 5) return `You usually stop every attacker tier, OC5 included${just}.`;
  const need = level >= oc ? `that covers your OC${oc} adversary` : `your OC${oc} adversary needs SL${oc}`;
  if (level <= 0) return `You don't yet usually stop even OC1 attackers; ${need}.`;
  const upTo = level === 1 ? "OC1 attackers" : `attackers up to OC${level}`;
  return `You usually stop ${upTo}${just}; ${need}.`;
}

/** How far along the level bar is, in words (hover and screen readers):
 * "about half way" to the next level. */
export function wayAlong(progress: number): string {
  if (progress < 0.1) return "barely started";
  if (progress < 0.35) return "about a quarter of the way";
  if (progress < 0.6) return "about half way";
  if (progress < 0.85) return "about three-quarters of the way";
  return "nearly there";
}

/** Where in each block's cost range the plan is priced (the "Planning cost
 * basis" in Advanced settings: conservative plans for the top). */
export function costBasisWords(riskTolerance: number): string {
  const towardTop = 1 - Math.max(0, Math.min(1, riskTolerance));
  if (towardTop < 0.15) return "the low end";
  if (towardTop < 0.45) return "the lower half";
  if (towardTop <= 0.55) return "the middle";
  if (towardTop <= 0.85) return "the upper half";
  return "the top";
}

/** "SL2" etc. The decimal is for tooltips only. */
export function slTitle(value: number, marginal: boolean): string {
  return `Security level ${slDecimal(value)}${marginal ? " (marginal: the top tier held sits close to the bar)" : ""}`;
}

/** How a completed_by standalone share reads: "about half". */
export function shareWord(share: number): string {
  if (share < 0.2) return "very little";
  if (share < 0.4) return "about a third";
  if (share < 0.6) return "about half";
  if (share < 0.8) return "most of it";
  return "nearly all of it";
}

/** The year's AI capability, in words. */
export function aiWord(cap: number): string {
  if (cap < 0.1) return "Minimal";
  if (cap < 0.3) return "Emerging";
  if (cap < 0.5) return "Modest";
  if (cap < 0.75) return "Strong";
  if (cap < 0.95) return "Very strong";
  return "Frontier";
}

/** Programme completeness (1–5) in words. */
export function completenessWord(score: number): string {
  if (score < 1.5) return "Bare";
  if (score < 2.2) return "Early";
  if (score < 3) return "Developing";
  if (score < 3.8) return "Broad";
  return "Near complete";
}

/** Stage coverage: the share of the attacker's best option a stage's
 * defenses remove, in words. */
export type CoverageWord = "Open" | "Thin" | "Partly held" | "Held";
export function coverageWord(cut: number): CoverageWord {
  if (cut < 0.15) return "Open";
  if (cut < 0.4) return "Thin";
  if (cut < 0.7) return "Partly held";
  return "Held";
}

/** Detection q (chance a failed attempt is caught) in words. */
export function detectionWord(q: number): string {
  if (q < 0.05) return "Blind";
  if (q < 0.2) return "Rarely catches";
  if (q < 0.35) return "Sometimes catches";
  return "Often catches";
}

export type BarPreset = keyof typeof SL_BAR_PRESETS;
export const BAR_PRESET_WORDS: Readonly<Record<BarPreset, { label: string; ratio: string }>> = {
  strict: { label: "Strict", ratio: "about one in ten" },
  standard: { label: "Standard", ratio: "about one in five" },
  lenient: { label: "Lenient", ratio: "about one in three" },
};

/** The preset nearest a bar value (custom bars from old links snap to one). */
export function presetFor(bar: number): BarPreset {
  let best: BarPreset = "standard";
  let gap = Infinity;
  for (const [k, v] of Object.entries(SL_BAR_PRESETS) as [BarPreset, number][]) {
    if (Math.abs(v - bar) < gap) {
      gap = Math.abs(v - bar);
      best = k;
    }
  }
  return best;
}

/** A 0–1 slider in words, from its two ends. */
export function sliderWord(value: number, low: string, high: string): string {
  if (value < 0.15) return low;
  if (value < 0.45) return `Leaning ${low.toLowerCase()}`;
  if (value <= 0.55) return "Middling";
  if (value <= 0.85) return `Leaning ${high.toLowerCase()}`;
  return high;
}

/** How likely the lab's own model is misaligned (the `ai_propensity`
 * slider), in the ICD 203 words the meters use: "Roughly even chance". */
export function misalignmentWord(p: number): string {
  const w = icd203Word(p);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** The build pace (0 fast end, 1 slow end of each lead-time range), to the
 * nearest quarter. */
export function paceWord(pace: number): string {
  const words = ["Fast end", "A quarter toward slow", "Middle", "Three-quarters toward slow", "Slow end"];
  return words[Math.min(4, Math.max(0, Math.round(pace * 4)))];
}

/** AI propensity (chance a misaligned model tries at all) in words. */
export function propensityWord(p: number): string {
  if (p < 0.1) return "Almost never tries";
  if (p < 0.35) return "Seldom tries";
  if (p <= 0.65) return "Might well try";
  if (p < 0.9) return "Likely tries";
  return "Will try";
}

/** The SL value to two decimals, rounded down: 3.9997 reads "3.99", never
 * "4.00" while the level held is SL3. */
export function slDecimal(value: number, digits = 2): string {
  const f = 10 ** digits;
  return (Math.floor(value * f + 1e-9) / f).toFixed(digits);
}
