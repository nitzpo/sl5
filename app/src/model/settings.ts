import type { Sliders } from "../engine/types";
import { BUDGET_RANGE, budgetMaxMillions } from "../engine/defaults";
import type { ServingTrigger } from "../engine/serving";
import { formatYear } from "../utils/format";
import { money, sliderWord } from "./words";

/**
 * The settings, in the reader's words: one definition each, used by the
 * bottom panel (the everyday ones) and the Advanced settings drawer. Changing
 * a word here changes it everywhere.
 */
/** The sliders a range control can set: every numeric one (not the
 * AI-after-2030 option, a choice). */
export type NumericSliderKey = { [K in keyof Sliders]-?: NonNullable<Sliders[K]> extends number ? K : never }[keyof Sliders];

export interface SliderSetting {
  key: NumericSliderKey;
  label: string;
  hint: string;
  low: string;
  high: string;
  min: number;
  max: number;
  step: number;
  word: (value: number) => string;
}

/** The world you plan for, in the bottom panel's Parameters tab. Serving sits
 * beside them (`ServingChoice`). */
export const EVERYDAY_SETTINGS: readonly SliderSetting[] = [
  {
    key: "ai_timeline",
    label: "AI pace",
    hint: "How fast AI capability arrives; it lifts each attacker's effective tier. OC5, the top tier, gains no new attack steps: it gets a quarter of the lift as speed, and like every tier it gets harder to catch.",
    low: "Slower",
    high: "Faster",
    min: 0,
    max: 1,
    step: 0.05,
    word: (v) => sliderWord(v, "Slower", "Faster"),
  },
  {
    key: "gov_cooperation",
    label: "Government cooperation",
    hint: "Clearances, counter-intelligence and classified facilities; relieves what no lab can stop alone, and shortens facility, clearance and guard builds.",
    low: "None",
    high: "Full partnership",
    min: 0,
    max: 1,
    step: 0.05,
    word: (v) => sliderWord(v, "None", "Full"),
  },
  {
    key: "vendor_cooperation",
    label: "Vendor cooperation",
    hint: "Chip and hardware vendors building security into their roadmaps.",
    low: "Market-driven",
    high: "Security-first",
    min: 0,
    max: 1,
    step: 0.05,
    word: (v) => sliderWord(v, "Low", "High"),
  },
  {
    key: "org_transformation",
    label: "Organisational change",
    hint: "How far the lab will change how it works to be secure.",
    low: "Reluctant",
    high: "Committed",
    min: 0,
    max: 1,
    step: 0.05,
    word: (v) => sliderWord(v, "Reluctant", "Committed"),
  },
  {
    // A five-year total, as the engine spends it (one pot, no years); the
    // default is $1B (engine/defaults.ts). The panel computes the top from the
    // catalogue (`budgetSetting`: $11B today); max and high here are only the
    // round figure, for a caller without the catalogue.
    key: "budget_millions",
    label: "New security money, 2026–2030",
    hint: "Money for new programmes on top of what the lab already runs, over five years.",
    low: "$0",
    high: "$10B",
    min: BUDGET_RANGE.minMillions,
    max: 10000,
    step: BUDGET_RANGE.stepMillions,
    word: (v) => money(v),
  },
];

/**
 * The budget slider's top: the whole catalogue at the conservative end of
 * every cost range, never below a story's own budget or the default, rounded
 * up to $500M (`budgetMaxMillions` in engine/defaults.ts, with the range in
 * `BUDGET_RANGE`). Computed from the data, so it moves with the catalogue.
 */
export { budgetMaxMillions };

/** The budget setting with its top worked out for this catalogue. */
export function budgetSetting(max: number): SliderSetting {
  const base = EVERYDAY_SETTINGS.find((s) => s.key === "budget_millions")!;
  return { ...base, max, high: money(max) };
}

/** "When does the top model leave the public API?" — the kinds, in order. */
export const TRIGGER_KINDS: readonly { kind: ServingTrigger["kind"]; label: string; short: string }[] = [
  { kind: "never", label: "Never", short: "Never" },
  { kind: "year", label: "In a given year", short: "In a year" },
  { kind: "capability", label: "Once AI passes a level", short: "At an AI level" },
];
/** Where a trigger starts when first chosen: 2028, when the SL5 Standard
 * expects value to come from internal automated R&D; "very strong" AI. */
export const DEFAULT_TRIGGER_YEAR = 2028;
export const DEFAULT_TRIGGER_LEVEL = 0.75;

/** The trigger a kind starts at, keeping the current value if it is that kind. */
export function triggerOfKind(kind: ServingTrigger["kind"], current: ServingTrigger): ServingTrigger {
  if (kind === "never") return { kind };
  if (kind === "year") return { kind, year: current.kind === "year" ? current.year : DEFAULT_TRIGGER_YEAR };
  return { kind, level: current.kind === "capability" ? current.level : DEFAULT_TRIGGER_LEVEL };
}

/** What the serving setting means this year, in one line. */
export function servingStatus(served: boolean, when: number | null, year: number): string {
  if (!served) return "The model is not served, so it is internal every year.";
  if (when === null) return "On the public API every year.";
  const at = formatYear(Math.round(when * 12) / 12);
  return year >= when ? `Off the public API since ${at}: this year is scored as internal.` : `On the public API until ${at}, internal from then.`;
}
