import { useId, type ReactNode } from "react";
import { useSimulationStore } from "../../store/simulation";
import { SERVING_NEVER, servingTriggerYear } from "../../engine/serving";
import { aiWord } from "../../model/words";
import { SLIDER_STEPS, TRIGGER_KINDS, nudgeValue, servingStatus, sliderToValue, triggerOfKind, valueToSlider, type SliderSetting } from "../../model/settings";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";
import { formatYear } from "../../utils/format";

/** The settings controls, shared by the bottom panel and the Advanced
 * settings drawer. */

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-rule pt-3 first:mt-0">
      <h3 className="cap mb-2">{title}</h3>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** A slider with its label and current word above it and its two ends below
 * (the drawer's layout). */
export function Range({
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
        <span className="text-[13px]">{word}</span>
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

/** One setting on one row, v1-style: the label, the slider with its two ends
 * in plain words under it, the current word, and what the setting does,
 * printed under the slider (it is also the slider's description). A log-scale
 * setting (the budget) moves through `sliderToValue`. */
export function RangeRow({ setting, value, onChange }: { setting: SliderSetting; value: number; onChange: (v: number) => void }) {
  const id = useId();
  const hintId = useId();
  const word = setting.word(value);
  const log = setting.scale === "log";
  return (
    <div className={`grid ${ROW_GRID} items-start gap-x-3`} data-setting={setting.key}>
      {/* Wraps rather than cuts: "New security money, 2026–2030" is two lines. */}
      <label htmlFor={id} className="pt-px text-[13px] leading-snug font-semibold">
        {setting.label}
      </label>
      <div className="min-w-0">
        <input
          id={id}
          type="range"
          className="sl5-range block w-full"
          min={log ? 0 : setting.min}
          max={log ? SLIDER_STEPS : setting.max}
          step={log ? 1 : setting.step}
          value={log ? valueToSlider(setting, value) : value}
          aria-valuetext={word}
          aria-describedby={hintId}
          onChange={(e) => onChange(log ? sliderToValue(setting, Number(e.target.value)) : Number(e.target.value))}
          onKeyDown={
            log
              ? (e) => {
                  // One round sum per arrow press (a slider position is finer than the rounding).
                  const dir = e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "PageUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "PageDown" ? -1 : 0;
                  if (!dir) return;
                  e.preventDefault();
                  let v = value;
                  for (let i = 0; i < (e.key.startsWith("Page") ? 5 : 1); i++) v = nudgeValue(setting, v, dir);
                  onChange(v);
                }
              : undefined
          }
        />
        <span className="flex justify-between gap-2 text-[12px] leading-tight text-ink-2" aria-hidden="true">
          <span>{setting.low}</span>
          <span>{setting.high}</span>
        </span>
      </div>
      <span className="truncate pt-px text-right text-[13px]">{word}</span>
      <p id={hintId} className="col-span-2 col-start-2 mt-0.5 text-[12px] leading-snug text-ink-2" data-testid="setting-hint">
        {setting.hint}
      </p>
    </div>
  );
}
/** Label, control, current word: the panel's rows share these columns. */
const ROW_GRID = "grid-cols-[150px_minmax(0,1fr)_110px]";

/** Small segmented radio buttons. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  options: readonly { value: T; text: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-[3px] border px-2 py-[3px] text-[13px] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${
              on ? "border-select bg-select text-on-select" : "border-rule-2 text-ink enabled:hover:border-ink-2"
            }`}
          >
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

/** Serving, on two rows: whether the lab serves its model on a public API,
 * and when (if ever) the top model leaves it — an outside trigger, such as
 * regulation or models too dangerous to serve, not part of the lab's plan. */
export function ServingChoice() {
  const served = useSimulationStore((s) => s.modelServedExternally);
  const setServed = useSimulationStore((s) => s.setModelServed);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const setTrigger = useSimulationStore((s) => s.setServingTrigger);
  const aiTimeline = useSimulationStore((s) => s.sliders.ai_timeline);
  const year = useSimulationStore((s) => s.year);
  const when = servingTriggerYear(trigger, aiTimeline);
  const yearId = useId();
  return (
    <>
      <div className="grid grid-cols-[150px_1fr] items-center gap-x-3">
        <span className="text-[13px] font-semibold">Served on a public API</span>
        <Segmented
          label="Served on a public API"
          options={[
            { value: "yes", text: "Served" },
            { value: "no", text: "Not served" },
          ]}
          value={served ? "yes" : "no"}
          onChange={(v) => setServed(v === "yes")}
        />
        <p className="col-start-2 mt-1 text-[12px] leading-snug text-ink-2" data-testid="setting-hint">
          An API others can query: it adds two ways in, the served model and distillation (copying its capability), and both count in the SL. Not served: always internal.
        </p>
      </div>
      <div className="grid grid-cols-[150px_1fr] items-start gap-x-3">
        <span className="pt-[3px] text-[13px] font-semibold">Leaves the public API</span>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <Segmented
              label="When does the top model leave the public API?"
              options={TRIGGER_KINDS.map((k) => ({ value: k.kind, text: k.short }))}
              value={trigger.kind}
              disabled={!served}
              onChange={(kind) => setTrigger(kind === "never" ? SERVING_NEVER : triggerOfKind(kind, trigger))}
            />
            {served && trigger.kind === "year" && (
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  id={yearId}
                  type="range"
                  className="sl5-range min-w-[60px] flex-1"
                  min={TIMELINE_START}
                  max={TIMELINE_END}
                  step={1}
                  value={trigger.year}
                  aria-label="Leaves the API in"
                  aria-valuetext={String(trigger.year)}
                  onChange={(e) => setTrigger({ kind: "year", year: Number(e.target.value) })}
                />
                <span className="text-[13px]">{trigger.year}</span>
              </span>
            )}
            {served && trigger.kind === "capability" && (
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="range"
                  className="sl5-range min-w-[60px] flex-1"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={trigger.level}
                  aria-label="Leaves once AI capability reaches"
                  aria-valuetext={aiWord(trigger.level)}
                  onChange={(e) => setTrigger({ kind: "capability", level: Number(e.target.value) })}
                />
                <span className="text-[13px] whitespace-nowrap">
                  {aiWord(trigger.level)}
                  {when !== null ? `, ${formatYear(Math.round(when * 12) / 12)}` : ""}
                </span>
              </span>
            )}
          </div>
          <span className="text-[12px] leading-snug text-ink-2" data-testid="serving-status">
            {servingStatus(served, when, year)}
          </span>
          <p className="text-[12px] leading-snug text-ink-2" data-testid="setting-hint">
            An outside trigger, such as regulation or models too dangerous to serve, not part of the lab's security plan. Every
            story runs under it; the timeline marks it.
          </p>
        </div>
      </div>
    </>
  );
}
