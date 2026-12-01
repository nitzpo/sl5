import { useState } from "react";
import { useSimulationStore } from "../../store/simulation";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { useUiStore } from "../../store/ui";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";
import { formatYear } from "../../utils/format";
import { OC_LONG, OC_NAMES } from "../../model/names";
import { ScenariosDropdown } from "./ScenariosDropdown";
import { NAV_BTN } from "./header-button";
import { VERSIONS_PAGE, versionsHref } from "./versions-link";

/** The year: the number, and a slider under it. AI capability over the
 * years is on the timeline chart (the bottom panel). */
function YearControl() {
  const year = useSimulationStore((s) => s.year);
  const setYear = useSimulationStore((s) => s.setYear);
  const playing = usePlaybackStore((s) => s.state !== "idle");
  const whole = Math.floor(Math.round(year * 12) / 12);
  const month = formatYear(year).includes(" ") ? formatYear(year).split(" ")[0] : "";
  return (
    <div className="flex items-center gap-3">
      <div className="flex w-[92px] items-baseline gap-1.5" aria-label={`Year ${formatYear(year)}`}>
        <span key={whole} className={`text-[26px] leading-none font-medium tracking-tight ${playing ? "sl5-year" : ""}`}>
          {whole}
        </span>
        <span className="text-[13px] text-ink-2">{month}</span>
      </div>
      <input
        type="range"
        min={TIMELINE_START}
        max={TIMELINE_END}
        step={1}
        value={Math.round(year)}
        disabled={playing}
        onChange={(e) => setYear(Number(e.target.value))}
        className="sl5-range block w-[110px] min-[1200px]:w-[150px]"
        aria-label="Year"
        aria-valuetext={formatYear(year)}
        title={playing ? "A story is moving the year" : "The year you look at"}
      />
    </div>
  );
}

/** The adversary tier whose paths the catalogue and the rail trace. The SL
 * itself is over every tier. */
function AdversaryControl() {
  const oc = useSimulationStore((s) => s.adversaryOc);
  const setOc = useSimulationStore((s) => s.setAdversaryOc);
  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-[13px] text-ink-2 min-[1200px]:inline">Adversary</span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Adversary tier">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={oc === n}
            aria-label={`OC${n}: ${OC_LONG[n]}`}
            title={`OC${n}: ${OC_LONG[n]}${n === 5 ? ". OC4 → OC5 is a different kind of attacker, not one more step up." : ""}`}
            onClick={() => setOc(n)}
            className={`h-7 rounded-[3px] border px-1.5 text-[13px] ${n === 5 ? "ml-1.5" : ""} ${
              oc === n ? "border-signal bg-signal-wash font-semibold text-signal-ink" : "border-transparent text-ink-2 hover:border-rule-2 hover:text-ink"
            }`}
          >
            OC{n}
          </button>
        ))}
      </div>
      <span className="hidden min-w-[120px] whitespace-nowrap text-[13px] min-[1360px]:inline-block" aria-hidden="true">
        {OC_NAMES[oc]}
      </span>
    </div>
  );
}

export function Header({ onShowHelp }: { onShowHelp: () => void }) {
  const copyShareUrl = useSimulationStore((s) => s.copyShareUrl);
  const paramsOpen = useUiStore((s) => s.panel === "parameters");
  const togglePanel = useUiStore((s) => s.togglePanel);
  const [copied, setCopied] = useState(false);
  const base = import.meta.env.BASE_URL;
  const versions = versionsHref(base);

  return (
    <header className="flex items-center gap-4 border-b border-rule px-4 py-2.5 min-[1200px]:gap-8 min-[1200px]:px-6">
      <div className="flex items-baseline gap-1.5">
        <span className="text-[20px] leading-none font-semibold tracking-tight">SL5</span>
        <span className="hidden text-[15px] leading-none text-ink-2 min-[1200px]:inline">Explorable</span>
      </div>
      <YearControl />
      <AdversaryControl />
      <nav className="ml-auto flex shrink-0 items-center gap-0.5 whitespace-nowrap" aria-label="App">
        <ScenariosDropdown />
        <button
          type="button"
          className={NAV_BTN}
          onClick={() => {
            copyShareUrl();
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Link copied" : "Share"}
        </button>
        <button
          type="button"
          className={NAV_BTN}
          aria-expanded={paramsOpen}
          aria-controls={paramsOpen ? "bottom-panel" : undefined}
          title="The world you plan for: AI pace, cooperation, budget, serving"
          onClick={() => togglePanel("parameters")}
        >
          Parameters
        </button>
        <a className={NAV_BTN} href={`${base}intro/`} title="Why model weights are a target, and how to use this tool">
          Intro
        </a>
        <a
          className={NAV_BTN}
          href={versions}
          title="All versions of the explorable"
          {...(versions === VERSIONS_PAGE ? { target: "_blank", rel: "noreferrer" } : {})}
        >
          Versions
        </a>
        <button
          type="button"
          className={`${NAV_BTN} ml-1 w-8 justify-center rounded-full border border-rule-2 no-underline hover:border-ink-2`}
          aria-label="About"
          title="About: what this is, how to use it, who made it"
          onClick={onShowHelp}
        >
          ?
        </button>
      </nav>
    </header>
  );
}
