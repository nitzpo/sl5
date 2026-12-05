import { useEffect } from "react";
import { useSimulationStore } from "../../store/simulation";
import { useChangeStore, startChangeTracking } from "../../store/last-change";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { useScore } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { coverageLevel } from "../../model/scoring-mode";
import { money } from "../../model/words";
import type { BandWord } from "../../engine/threat-sl";

/** The ladder from the defender's side: whom you stop, whom you don't yet,
 * who gets through. */
const GROUPS: { band: BandWord; label: string }[] = [
  { band: "usually fails", label: "You stop" },
  { band: "contested", label: "Contested" },
  { band: "usually succeeds", label: "Get through" },
];

/** A level and a bar to the next one, small: "SL2 ▕███░░░▏ SL3". */
function LevelBar({ level, progress }: { level: number; progress: number }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-[22px] leading-none font-medium" data-testid="summary-level">
        SL{level}
      </span>
      {level < 5 && (
        <>
          <span className="relative h-[6px] w-[56px] rounded-full bg-tint" aria-hidden="true">
            <span className="absolute inset-y-0 left-0 rounded-full bg-ink-2" style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
          </span>
          <span className="text-[12px] text-ink-2">SL{level + 1}</span>
        </>
      )}
    </span>
  );
}

/** The rail's Last change line, in one line: what the last change did and
 * how the level moved (or why nothing did). The rail's full line has room to
 * say each band that moved. */
function SummaryChange() {
  useEffect(() => startChangeTracking(), []);
  const change = useChangeStore((s) => s.change);
  const mode = useSimulationStore((s) => s.scoringMode);
  const playing = usePlaybackStore((s) => s.state === "playing");
  if (playing) return null;
  const result = change ? (mode === "coverage" ? `By coverage: ${change.coverage}` : (change.why ?? change.level)) : null;
  const full = change ? `${change.what} ${result}` : "";
  return (
    <p className="min-w-0 truncate text-[13px] leading-snug" data-testid="summary-change" title={full || undefined} aria-live="polite">
      <span className="text-ink-2">Last change:</span>{" "}
      {change ? (
        <>
          <span className="font-medium" data-testid="summary-change-what">
            {change.what}
          </span>{" "}
          <span data-testid="summary-change-result">{result}</span>
        </>
      ) : (
        <span className="text-ink-2">none yet. Fund a block on the map, or move a setting.</span>
      )}
    </p>
  );
}

/**
 * Below 1200px the rail folds into this bar over the map, and the map gets the
 * full width: your level, the tier ladder in one line, the money, and under
 * them the last change. "Show the rail" opens the full rail beside the map.
 */
export function RailSummary() {
  const score = useScore();
  const mode = useSimulationStore((s) => s.scoringMode);
  const oc = useSimulationStore((s) => s.adversaryOc);
  const budget = useSimulationStore((s) => s.sliders.budget_millions);
  const open = useUiStore((s) => s.railOpen);
  const setOpen = useUiStore((s) => s.setRailOpen);
  const coverage = mode === "coverage" ? coverageLevel(score) : null;
  const level = coverage ? coverage.level : score.sl.level;
  const progress = coverage ? coverage.progress : score.sl.progress;
  const share = Math.min(1, score.spentMillions / Math.max(1, budget));
  const over = score.budgetExceededIds.size;

  return (
    <div className="flex flex-col gap-0.5 border-b border-rule px-4 py-1.5" data-testid="rail-summary" aria-label="Your level, in short">
      <div className="flex items-center gap-x-6 gap-y-1">
        <div className="flex shrink-0 items-baseline gap-2">
          <span className="text-[12px] text-ink-2">You are</span>
          <LevelBar level={level} progress={progress} />
          {coverage && <span className="text-[12px] text-ink-2">by coverage</span>}
        </div>
        <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px] leading-snug" data-testid="summary-ladder">
          {GROUPS.map(({ band, label }) => {
            const tiers = score.tiers.filter((t) => t.band === band);
            if (tiers.length === 0) return null;
            return (
              <span key={band} className="whitespace-nowrap">
                <span className={band === "usually succeeds" ? "text-signal-ink" : "text-ink-2"}>{label}</span>{" "}
                {tiers.map((t, i) => (
                  <span key={t.tier}>
                    {i > 0 && ", "}
                    <span className={`font-medium ${t.tier === oc ? "underline decoration-2 underline-offset-[3px]" : ""}`} title={t.tier === oc ? "Your adversary" : undefined}>
                      OC{t.tier}
                    </span>
                  </span>
                ))}
              </span>
            );
          })}
        </p>
        <div className="flex shrink-0 items-center gap-2 text-[13px]" data-testid="summary-budget" title="New security money, 2026–2030, on top of today's posture: planned upfront spend against your budget">
          <span className="whitespace-nowrap">
            <span className="text-ink-2">Spent</span> <b className="font-medium">{money(score.spentMillions)}</b> <span className="text-ink-2">of {money(budget)}</span>
          </span>
          <span className="relative h-[4px] w-[48px] bg-tint" aria-hidden="true">
            <span className={`absolute inset-y-0 left-0 ${over ? "bg-signal" : "bg-ink-2"}`} style={{ width: `${share * 100}%` }} />
          </span>
          {over > 0 && <span className="whitespace-nowrap text-signal-ink">{over} not funded</span>}
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="verdict-rail"
          onClick={() => setOpen(!open)}
          className="shrink-0 rounded-[3px] border border-rule-2 px-2.5 py-1 text-[13px] whitespace-nowrap hover:border-ink-2"
        >
          {open ? "Hide the rail ▸" : "Show the rail ◂"}
        </button>
      </div>
      <SummaryChange />
    </div>
  );
}
