import { useEffect, type ReactNode } from "react";
import { SL_BAR_PRESETS } from "../../engine/threat-sl";
import type { AiAfter2030, Sliders } from "../../engine/types";
import { DEFAULT_AI_AFTER_2030, isAiAfter2030 } from "../../engine/ai-curve";
import { useSimulationStore } from "../../store/simulation";
import { useBudgetStatus } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { OC_LONG } from "../../model/names";
import { aiWord, BAR_PRESET_WORDS, misalignmentWord, money, paceWord, presetFor, sliderWord, type BarPreset } from "../../model/words";
import { SCORING_MODES, SCORING_MODE_WORDS, type ScoringMode } from "../../model/scoring-mode";
import { SERVING_NEVER, servingTriggerYear, type ServingTrigger } from "../../engine/serving";
import { buildPaceOf } from "../../utils/decision-windows";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";
import { formatYear } from "../../utils/format";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 border-t border-ink pt-2.5 first:mt-0">
      <h3 className="cap mb-2">{title}</h3>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Range({
  label,
  hint,
  value,
  min = 0,
  max = 1,
  step = 0.05,
  low,
  high,
  word,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  low: string;
  high: string;
  word: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[13px] font-semibold">{word}</span>
      </span>
      {hint && <span className="block text-[12px] leading-snug text-ink-2">{hint}</span>}
      <input
        type="range"
        className="sl5-range mt-1 w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={word}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="flex justify-between text-[12px] text-ink-2">
        <span>{low}</span>
        <span>{high}</span>
      </span>
    </label>
  );
}

function Toggle({ label, hint, on, onChange, onText, offText }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void; onText: string; offText: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">{label}</div>
        <div className="text-[12px] leading-snug text-ink-2">{hint}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`shrink-0 border border-ink px-2.5 py-1 text-[13px] font-semibold ${on ? "bg-ink text-paper" : "text-ink"}`}
      >
        {on ? onText : offText}
      </button>
    </div>
  );
}

const MODE_NOTES: Record<ScoringMode, string> = {
  paths:
    "The level is the highest attacker tier your posture usually stops, along each attacker's easiest path. Control coverage stays on the rail as programme completeness.",
  coverage:
    "The level is 0.3 × your weakest category plus 0.7 × the average, as in v1. It ignores which attackers your controls stop, so a posture with an approach wide open can still score high.",
};

/** The scoring method: attack paths (default) or v1-style control coverage.
 * Locked while a story plays, which is always told in attack-path terms. */
function ScoringModeChoice() {
  const mode = useSimulationStore((s) => s.scoringMode);
  const setMode = useSimulationStore((s) => s.setScoringMode);
  const playing = useSimulationStore((s) => s.playbackActive);
  return (
    <Group title="How to score your security level">
      <div className="flex flex-col gap-[3px]" role="radiogroup" aria-label="How to score your security level">
        {SCORING_MODES.map((m) => {
          const on = mode === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={playing}
              onClick={() => setMode(m)}
              className={`border px-2.5 py-1.5 text-left disabled:cursor-not-allowed ${
                on ? "border-ink bg-ink text-paper" : "border-rule-2 enabled:hover:border-ink"
              } ${playing && !on ? "opacity-50" : ""}`}
            >
              <span className="block text-[14px] font-bold">{SCORING_MODE_WORDS[m].label}</span>
              <span className={`block text-[12px] leading-snug ${on ? "text-on-ink-2" : "text-ink-2"}`}>
                {SCORING_MODE_WORDS[m].hint}
              </span>
            </button>
          );
        })}
      </div>
      <p className="-mt-1 text-[12px] leading-snug text-ink-2">
        {playing
          ? "Stories are scored by attack paths, so their captions hold. Your choice comes back when the story stops."
          : MODE_NOTES[mode]}
      </p>
    </Group>
  );
}

/** The sliders a range control sets (every one but the AI-after-2030 option). */
type NumericSlider = { [K in keyof Sliders]-?: NonNullable<Sliders[K]> extends number ? K : never }[keyof Sliders];

const AI_AFTER_2030_CHOICES: { mode: AiAfter2030; label: string; hint: string }[] = [
  { mode: "rising", label: "Keeps rising, slower", hint: "about 1.4× the 2030 level by 2035" },
  { mode: "flat", label: "Stays flat", hint: "at the 2030 level" },
];

/** What AI capability does after it reaches the top of the curve (2030 on the
 * default pace). A world setting; stories play on the default. */
function AiAfter2030Choice() {
  const mode = useSimulationStore((s) => (isAiAfter2030(s.sliders.ai_after_2030) ? s.sliders.ai_after_2030 : DEFAULT_AI_AFTER_2030));
  const setSlider = useSimulationStore((s) => s.setSlider);
  return (
    <div>
      <div className="text-[14px] font-semibold">AI after 2030</div>
      <div className="text-[12px] leading-snug text-ink-2">
        Compute growth is expected to slow after about 2030, and capability tracks it. Rising lifts the attacker's tier
        no further than OC5, but wears defenses down faster.
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-[3px]" role="radiogroup" aria-label="AI after 2030">
        {AI_AFTER_2030_CHOICES.map((c) => (
          <button
            key={c.mode}
            type="button"
            role="radio"
            aria-checked={mode === c.mode}
            onClick={() => setSlider("ai_after_2030", c.mode)}
            className={`border px-2 py-1.5 text-left ${mode === c.mode ? "border-ink bg-ink text-paper" : "border-rule-2 hover:border-ink"}`}
          >
            <span className="block text-[13px] font-bold">{c.label}</span>
            <span className={`block text-[12px] ${mode === c.mode ? "text-on-ink-2" : "text-ink-2"}`}>{c.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const TRIGGER_KINDS: { kind: ServingTrigger["kind"]; label: string }[] = [
  { kind: "never", label: "Never" },
  { kind: "year", label: "In a given year" },
  { kind: "capability", label: "Once AI passes a level" },
];
/** Where a trigger starts when first chosen: 2028, when the SL5 Standard
 * expects value to come from internal automated R&D; "very strong" AI. */
const DEFAULT_TRIGGER_YEAR = 2028;
const DEFAULT_TRIGGER_LEVEL = 0.75;

/** "When does the top model leave the public API?" A world setting: an outside
 * trigger (regulation, or models too dangerous to serve), not the lab's plan.
 * Stories run under it; the timeline marks it. */
function ServingTriggerChoice() {
  const served = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const setTrigger = useSimulationStore((s) => s.setServingTrigger);
  const aiTimeline = useSimulationStore((s) => s.sliders.ai_timeline);
  const year = useSimulationStore((s) => s.year);
  const when = servingTriggerYear(trigger, aiTimeline);
  const choose = (kind: ServingTrigger["kind"]) =>
    setTrigger(
      kind === "never"
        ? SERVING_NEVER
        : kind === "year"
          ? { kind, year: trigger.kind === "year" ? trigger.year : DEFAULT_TRIGGER_YEAR }
          : { kind, level: trigger.kind === "capability" ? trigger.level : DEFAULT_TRIGGER_LEVEL }
    );
  return (
    <div className={served ? "" : "opacity-60"}>
      <div className="text-[14px] font-semibold">When does the top model leave the public API?</div>
      <div className="text-[12px] leading-snug text-ink-2">
        An outside trigger — regulation, or models too dangerous to serve — not part of the lab's security plan. Every
        story runs under it; the timeline marks it.
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-[3px]" role="radiogroup" aria-label="When does the top model leave the public API?">
        {TRIGGER_KINDS.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={trigger.kind === kind}
            disabled={!served}
            onClick={() => choose(kind)}
            className={`border px-2 py-1.5 text-left text-[13px] font-bold disabled:cursor-not-allowed ${
              trigger.kind === kind ? "border-ink bg-ink text-paper" : "border-rule-2 enabled:hover:border-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {trigger.kind === "year" && (
        <div className="mt-2">
          <Range
            label="Leaves the API in"
            value={trigger.year}
            min={TIMELINE_START}
            max={TIMELINE_END}
            step={1}
            low={String(TIMELINE_START)}
            high={String(TIMELINE_END)}
            word={String(trigger.year)}
            onChange={(v) => setTrigger({ kind: "year", year: v })}
          />
        </div>
      )}
      {trigger.kind === "capability" && (
        <div className="mt-2">
          <Range
            label="Leaves once AI capability reaches"
            value={trigger.level}
            min={0.2}
            max={1}
            step={0.05}
            low="Emerging"
            high="Frontier"
            word={`${aiWord(trigger.level)}${when !== null ? `, ${formatYear(Math.round(when * 12) / 12)}` : ", not by 2036"}`}
            onChange={(v) => setTrigger({ kind: "capability", level: v })}
          />
        </div>
      )}
      <p className="mt-1 text-[12px] leading-snug text-ink-2">
        {!served
          ? "The model is not served, so it is internal every year."
          : when === null
            ? "On the public API every year."
            : year >= when
              ? `Off the public API since ${formatYear(Math.round(when * 12) / 12)}: this year is scored as internal.`
              : `On the public API until ${formatYear(Math.round(when * 12) / 12)}, internal from then.`}
      </p>
    </div>
  );
}

export function ParametersDrawer() {
  const open = useUiStore((s) => s.paramsOpen);
  const setOpen = useUiStore((s) => s.setParamsOpen);
  const sliders = useSimulationStore((s) => s.sliders);
  const setSlider = useSimulationStore((s) => s.setSlider);
  const served = useSimulationStore((s) => s.modelServedExternally);
  const setServed = useSimulationStore((s) => s.setModelServed);
  const oc = useSimulationStore((s) => s.adversaryOc);
  const setOc = useSimulationStore((s) => s.setAdversaryOc);
  const reset = useSimulationStore((s) => s.resetToBaseline);
  const playing = useSimulationStore((s) => s.playbackActive);
  const mode = useSimulationStore((s) => s.scoringMode);
  const { spentMillions } = useBudgetStatus();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open) return null;
  const set = (k: NumericSlider) => (v: number) => setSlider(k, v);
  const preset = presetFor(sliders.sl_bar);

  return (
    <aside
      className="absolute top-0 right-0 bottom-0 z-40 flex w-[460px] flex-col border-l-2 border-ink bg-paper"
      aria-label="Parameters"
      data-testid="parameters-drawer"
    >
      <div className="flex items-start justify-between border-b border-ink px-6 pt-4 pb-3">
        <div>
          <div className="cap">Advanced</div>
          <h2 className="text-[28px] leading-tight font-extrabold tracking-tight">Parameters</h2>
          <p className="text-[13px] text-ink-2">The world your defenses are planned for.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close parameters"
          className="flex h-8 w-8 items-center justify-center border border-ink text-[16px] hover:bg-ink hover:text-paper"
        >
          ✕
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-6 pt-4 pb-8">
        {playing && <p className="mb-3 border border-ink p-2 text-[13px]">A story is playing in its own world. Changes here last only until it stops, when your own settings come back.</p>}

        <ScoringModeChoice />

        <Group title="How strict is “stops”">
          <p className="-mt-1 text-[13px] leading-snug text-ink-2">
            A posture stops an attacker tier when fewer than this share of that attacker's campaigns succeed. Stricter
            never raises the level.
            {mode === "coverage" && " Used by attack-path scoring only; control coverage ignores it."}
          </p>
          <div className="grid grid-cols-3 gap-[3px]" role="radiogroup" aria-label="How strict is stops">
            {(Object.keys(SL_BAR_PRESETS) as BarPreset[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={preset === k}
                onClick={() => setSlider("sl_bar", SL_BAR_PRESETS[k])}
                className={`border px-2 py-1.5 text-left ${preset === k ? "border-ink bg-ink text-paper" : "border-rule-2 hover:border-ink"}`}
              >
                <span className="block text-[14px] font-bold">{BAR_PRESET_WORDS[k].label}</span>
                <span className={`block text-[12px] ${preset === k ? "text-on-ink-2" : "text-ink-2"}`}>{BAR_PRESET_WORDS[k].ratio}</span>
              </button>
            ))}
          </div>
        </Group>

        <Group title="The adversary">
          <div className="grid grid-cols-5 gap-[3px]" role="radiogroup" aria-label="Adversary tier">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={oc === n}
                onClick={() => setOc(n)}
                title={OC_LONG[n]}
                className={`border py-1.5 font-plex text-[14px] font-semibold ${oc === n ? "border-signal bg-signal text-paper" : "border-rule-2 hover:border-ink"}`}
              >
                OC{n}
              </button>
            ))}
          </div>
          <p className="-mt-1 text-[13px] text-ink-2">{OC_LONG[oc]}. The SL is computed over every tier; this picks whose paths the catalogue traces.</p>
        </Group>

        <Group title="The model">
          <Toggle
            label="Model served externally"
            hint="An API others can query: adds the served-model approach and the distillation meter. Not served: always internal."
            on={served}
            onChange={setServed}
            onText="Served"
            offText="Not served"
          />
          <ServingTriggerChoice />
          <Range
            label="How likely is your model misaligned?"
            hint="A misaligned model is assumed to try to get out. This sets the rogue-AI meter's “overall this year”; it never changes the SL, which counts human attackers only."
            value={sliders.ai_propensity}
            low="Not at all"
            high="Certainly"
            word={misalignmentWord(sliders.ai_propensity)}
            onChange={set("ai_propensity")}
          />
        </Group>

        <Group title="The world">
          <Range
            label="AI timeline"
            hint="How fast AI capability arrives; it lifts each attacker's effective tier. OC5, the top tier, gains no new attack steps: it gets a quarter of the lift as speed, and like every tier it gets harder to catch."
            value={sliders.ai_timeline}
            low="Slower"
            high="Faster"
            word={sliderWord(sliders.ai_timeline, "Slower", "Faster")}
            onChange={set("ai_timeline")}
          />
          <AiAfter2030Choice />
          <Range
            label="Build pace"
            hint="Where each build lands in its lead-time range, from the fast estimate to the slow one. Stories, the race and the start-now marks are scheduled at it."
            value={buildPaceOf(sliders)}
            low="Fast end"
            high="Slow end"
            word={paceWord(buildPaceOf(sliders))}
            onChange={set("build_pace")}
          />
          <Range
            label="Government partnership"
            hint="Clearances, counter-intelligence and classified facilities; relieves what no lab can stop alone, and shortens facility, clearance and guard builds."
            value={sliders.gov_cooperation}
            low="None"
            high="Full partnership"
            word={sliderWord(sliders.gov_cooperation, "None", "Full")}
            onChange={set("gov_cooperation")}
          />
          <Range
            label="Vendor cooperation"
            hint="Chip and hardware vendors building security into their roadmaps."
            value={sliders.vendor_cooperation}
            low="Market-driven"
            high="Security-first"
            word={sliderWord(sliders.vendor_cooperation, "Low", "High")}
            onChange={set("vendor_cooperation")}
          />
          <Range
            label="Organisational will"
            hint="How far the lab will change how it works to be secure."
            value={sliders.org_transformation}
            low="Reluctant"
            high="Committed"
            word={sliderWord(sliders.org_transformation, "Reluctant", "Committed")}
            onChange={set("org_transformation")}
          />
          <Range
            label="Security budget"
            hint={`Funded in the order you advanced blocks. Planned: ${money(spentMillions)}.`}
            value={sliders.budget_millions}
            min={50}
            max={3000}
            step={50}
            low="$50M"
            high="$3B"
            word={money(sliders.budget_millions)}
            onChange={set("budget_millions")}
          />
          <Range
            label="Planning cost basis"
            hint="Plan for the top of each cost range, or for the bottom."
            value={sliders.risk_tolerance}
            low="Conservative"
            high="Optimistic"
            word={sliderWord(sliders.risk_tolerance, "Conservative", "Optimistic")}
            onChange={set("risk_tolerance")}
          />
        </Group>

        <section className="mt-6 border-t border-ink pt-3">
          <button type="button" onClick={reset} className="border border-ink px-3 py-1.5 text-[13px] font-semibold hover:bg-ink hover:text-paper">
            Reset to today's real-world posture
          </button>
        </section>
      </div>
    </aside>
  );
}
