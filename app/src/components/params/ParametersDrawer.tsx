import { useEffect } from "react";
import { SL_BAR_PRESETS } from "../../engine/threat-sl";
import type { AiAfter2030 } from "../../engine/types";
import type { NumericSliderKey } from "../../model/settings";
import { DEFAULT_AI_AFTER_2030, isAiAfter2030 } from "../../engine/ai-curve";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { BAR_PRESET_WORDS, misalignmentWord, paceWord, presetFor, sliderWord, type BarPreset } from "../../model/words";
import { SCORING_MODES, SCORING_MODE_WORDS, coverageLevel, otherMode, type ScoringMode } from "../../model/scoring-mode";
import { useScore } from "../../store/derived";
import { approachName } from "../../model/names";
import { buildPaceOf } from "../../utils/decision-windows";
import { Group, Range } from "./controls";

const MODE_NOTES: Record<ScoringMode, string> = {
  paths:
    "The level is the highest attacker tier your posture usually stops, along each attacker's easiest path. Control coverage stays on the rail (under More) as programme completeness.",
  coverage:
    "The level is 0.3 × your weakest category plus 0.7 × the average, as in v1. It ignores which attackers your controls stop, so a posture with an approach wide open can still score high.",
};

/** "Other method: SL1 by control coverage · lower". One line under the
 * choice; it says why the two disagree, which is the point of showing it. */
function OtherMethod({ mode }: { mode: ScoringMode }) {
  const score = useScore();
  const coverage = coverageLevel(score);
  const other = otherMode(mode);
  const here = mode === "paths" ? score.sl.level : coverage.level;
  const there = other === "paths" ? score.sl.level : coverage.level;
  const relation = there > here ? "higher" : there < here ? "lower" : "the same";
  const lim = score.sl.limitedBy;
  const open = lim?.approach ? `OC${lim.tier} still gets in through ${approachName(lim.approach).toLowerCase()}` : "an approach is still open";
  const why =
    coverage.level === score.sl.level
      ? "The two methods agree on this posture."
      : coverage.level > score.sl.level
        ? `Control coverage counts how much of the catalogue is built and ignores which attackers it stops; it rates this posture higher because the controls are broad, but ${open}.`
        : "Control coverage rates this posture lower: it has few controls overall, but the ones it has sit on the paths attackers use.";
  return (
    <p className="text-[12px] leading-snug text-ink-2" data-testid="other-method">
      Other method: <b className="text-ink">SL{there}</b> by {SCORING_MODE_WORDS[other].by} · {relation}. {why}
    </p>
  );
}

/** The scoring method: attack paths (default) or v1-style control coverage.
 * Locked while a story plays, which is always told in attack-path terms. */
function ScoringModeChoice() {
  const mode = useSimulationStore((s) => s.scoringMode);
  const setMode = useSimulationStore((s) => s.setScoringMode);
  const playing = useSimulationStore((s) => s.playbackActive);
  return (
    <Group title="How to score your security level">
      <div className="flex flex-col gap-1" role="radiogroup" aria-label="How to score your security level">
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
              className={`rounded-[3px] border px-2.5 py-1.5 text-left disabled:cursor-not-allowed ${
                on ? "border-select bg-select text-on-select" : "border-rule-2 enabled:hover:border-ink-2"
              } ${playing && !on ? "opacity-50" : ""}`}
            >
              <span className="block text-[14px] font-semibold">{SCORING_MODE_WORDS[m].label}</span>
              <span className={`block text-[12px] leading-snug ${on ? "text-on-select" : "text-ink-2"}`}>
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
      <OtherMethod mode={mode} />
    </Group>
  );
}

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
    <Group title="AI after 2030">
      <p className="-mt-1 text-[13px] leading-snug text-ink-2">
        Compute growth is expected to slow after about 2030, and capability tracks it. Rising lifts the attacker's tier
        no further than OC5, but wears defenses down faster.
      </p>
      <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="AI after 2030">
        {AI_AFTER_2030_CHOICES.map((c) => (
          <button
            key={c.mode}
            type="button"
            role="radio"
            aria-checked={mode === c.mode}
            onClick={() => setSlider("ai_after_2030", c.mode)}
            className={`rounded-[3px] border px-2 py-1.5 text-left ${mode === c.mode ? "border-select bg-select text-on-select" : "border-rule-2 hover:border-ink-2"}`}
          >
            <span className="block text-[14px] font-semibold">{c.label}</span>
            <span className={`block text-[12px] ${mode === c.mode ? "text-on-select" : "text-ink-2"}`}>{c.hint}</span>
          </button>
        ))}
      </div>
    </Group>
  );
}

/**
 * Advanced settings: how the level is scored and how strict "stops" is, what
 * AI does after 2030, the build pace, misalignment and the cost basis. The
 * everyday settings (AI pace, cooperation, budget, serving) are in the bottom
 * panel's Parameters tab.
 */
export function ParametersDrawer() {
  const open = useUiStore((s) => s.paramsOpen);
  const setOpen = useUiStore((s) => s.setParamsOpen);
  const setPanel = useUiStore((s) => s.setPanel);
  const sliders = useSimulationStore((s) => s.sliders);
  const setSlider = useSimulationStore((s) => s.setSlider);
  const reset = useSimulationStore((s) => s.resetToBaseline);
  const playing = useSimulationStore((s) => s.playbackActive);
  const mode = useSimulationStore((s) => s.scoringMode);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open) return null;
  const set = (k: NumericSliderKey) => (v: number) => setSlider(k, v);
  const preset = presetFor(sliders.sl_bar);

  return (
    <aside
      className="absolute top-0 right-0 bottom-0 z-40 flex w-[460px] flex-col border-l border-rule-2 bg-paper shadow-[-8px_0_24px_rgb(0_0_0/0.08)]"
      aria-label="Advanced settings"
      data-testid="parameters-drawer"
    >
      <div className="flex items-start justify-between border-b border-rule px-6 pt-4 pb-3">
        <div>
          <h2 className="text-[22px] leading-tight font-semibold">Advanced settings</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">
            Most readers can leave these alone. The everyday settings are in the{" "}
            <button
              type="button"
              className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
              onClick={() => {
                setOpen(false);
                setPanel("parameters");
              }}
            >
              Parameters panel
            </button>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close advanced settings"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-rule-2 text-[15px] hover:border-ink-2"
        >
          ✕
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-6 pt-4 pb-8">
        {playing && (
          <p className="mb-4 rounded-[3px] border border-rule-2 p-2 text-[13px]">
            A story is playing in its own world. Changes here last only until it stops, when your own settings come back.
          </p>
        )}

        <ScoringModeChoice />

        <Group title="How strict is “stops”">
          <p className="-mt-1 text-[13px] leading-snug text-ink-2">
            A posture stops an attacker tier when fewer than this share of that attacker's campaigns succeed. Stricter
            never raises the level.
            {mode === "coverage" && " Used by attack-path scoring only; control coverage ignores it."}
          </p>
          <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="How strict is stops">
            {(Object.keys(SL_BAR_PRESETS) as BarPreset[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={preset === k}
                onClick={() => setSlider("sl_bar", SL_BAR_PRESETS[k])}
                className={`rounded-[3px] border px-2 py-1.5 text-left ${preset === k ? "border-select bg-select text-on-select" : "border-rule-2 hover:border-ink-2"}`}
              >
                <span className="block text-[14px] font-semibold">{BAR_PRESET_WORDS[k].label}</span>
                <span className={`block text-[12px] ${preset === k ? "text-on-select" : "text-ink-2"}`}>{BAR_PRESET_WORDS[k].ratio}</span>
              </button>
            ))}
          </div>
        </Group>

        <AiAfter2030Choice />

        <Group title="Your own model">
          <Range
            label="How likely is your model misaligned?"
            hint="A misaligned model is assumed to try to get out. This sets the rogue-AI meter's “overall this year”. It doesn't change how a posture is scored (the SL counts human attackers only), but it can change the order a story builds in, and so a story's line."
            value={sliders.ai_propensity}
            low="Not at all"
            high="Certainly"
            word={misalignmentWord(sliders.ai_propensity)}
            onChange={set("ai_propensity")}
          />
        </Group>

        <Group title="Building and costs">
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
            label="Planning cost basis"
            hint="Plan for the top of each cost range, or for the bottom."
            value={sliders.risk_tolerance}
            low="Conservative"
            high="Optimistic"
            word={sliderWord(sliders.risk_tolerance, "Conservative", "Optimistic")}
            onChange={set("risk_tolerance")}
          />
        </Group>

        <section className="mt-6 border-t border-rule pt-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-[3px] border border-rule-2 px-3 py-1.5 text-[13px] font-semibold hover:border-ink-2"
          >
            Reset to today's real-world posture
          </button>
        </section>
      </div>
    </aside>
  );
}
