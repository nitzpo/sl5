import { useEffect } from "react";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { useLeverEffects } from "../../store/levers";
import { blockName } from "../../model/names";
import { formatYear } from "../../utils/format";
import type { LeverEffect } from "../../model/what-would-help";

/** "A, B, C and 2 more". */
function names(ids: string[], max = 3): string {
  const shown = ids.slice(0, max).map((id) => blockName(id));
  const rest = ids.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  if (shown.length <= 1) return shown.join("");
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

function Lever({ e, playing }: { e: LeverEffect; playing: boolean }) {
  const setGhost = useUiStore((s) => s.setGhostLever);
  const setSlider = useSimulationStore((s) => s.setSlider);
  const setServed = useSimulationStore((s) => s.setModelServed);
  // The lever's favourable end, as the what-if scored it.
  const apply = () => {
    if (e.id === "serving") setServed(false);
    else setSlider(e.id, e.input.sliders[e.id]);
  };
  const levelMoves = e.levelTo !== e.levelFrom;
  return (
    <article
      className="flex min-w-0 flex-col gap-0.5 border-t border-rule pt-1.5"
      data-lever={e.id}
      onMouseEnter={() => setGhost(e.atBest ? null : e.id)}
      onMouseLeave={() => setGhost(null)}
      onFocus={() => setGhost(e.atBest ? null : e.id)}
      onBlur={() => setGhost(null)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-[14px] font-semibold">{e.label}</h3>
        <span className="text-[12px] text-ink-2">{e.atBest ? e.now : `${e.now} → ${e.best}`}</span>
      </div>
      {e.atBest ? (
        <p className="text-[13px] leading-snug text-ink-2">Already at its best.</p>
      ) : (
        <>
          <p className={`text-[13px] leading-snug ${levelMoves ? "font-semibold" : ""}`} data-testid="lever-level">
            {e.levelLine}
            {e.bandLines.map((b) => (
              <span key={b} className="font-normal">
                {" "}
                {b}
              </span>
            ))}
          </p>
          {e.unlocks.length > 0 && (
            <p className="text-[12px] leading-snug">
              <span className="text-ink-2">Unlocks:</span> {names(e.unlocks)}.
            </p>
          )}
          {e.stronger.length > 0 && (
            <p className="text-[12px] leading-snug">
              <span className="text-ink-2">Makes stronger, of what you run:</span> {names(e.stronger)}
              {e.unbuilt > 0 && <span className="text-ink-2">; {e.unbuilt} more once built</span>}.
            </p>
          )}
          {e.stronger.length === 0 && e.unbuilt > 0 && (
            <p className="text-[12px] leading-snug text-ink-2">
              Makes {e.unbuilt} {e.unbuilt === 1 ? "control" : "controls"} stronger, none of them built yet.
            </p>
          )}
          {e.notes.map((n) => (
            <p key={n} className="text-[12px] leading-snug text-ink-2">
              {n}
            </p>
          ))}
          {!playing && (
            <button
              type="button"
              className="self-start text-[12px] underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
              onClick={apply}
            >
              Set it to {e.best}
            </button>
          )}
        </>
      )}
    </article>
  );
}

/**
 * The bottom panel's "What would help" tab (v1's Policy tab, rebuilt): each
 * lever the lab or the world controls, at its favourable end, on your posture
 * as it is, said in words. Hovering one sets the timeline's "with this lever"
 * line (`ghostLever`).
 */
export function WhatWouldHelpPanel() {
  const { effects, stale } = useLeverEffects();
  const year = useSimulationStore((s) => s.year);
  const playing = useSimulationStore((s) => s.playbackActive);
  const setGhost = useUiStore((s) => s.setGhostLever);
  // Leaving the tab leaves no line behind.
  useEffect(() => () => setGhost(null), [setGhost]);
  const quiet = effects.length > 0 && effects.every((e) => e.atBest || !e.moved);
  return (
    <div className="@container flex h-full flex-col gap-2 overflow-y-auto pr-1" data-testid="what-would-help">
      <p className="text-[13px] leading-snug text-ink-2">
        Each setting at its best, on your posture as it is in {formatYear(year)}
        {playing ? " (the story's posture)" : ""}.
        {quiet && " Most of what they do works through controls you build, so on this posture they move little."}
      </p>
      <div className={`grid grid-cols-1 gap-x-6 gap-y-2.5 @min-[560px]:grid-cols-2 @min-[880px]:grid-cols-3 ${stale ? "opacity-60" : ""}`}>
        {effects.map((e) => (
          <Lever key={e.id} e={e} playing={playing} />
        ))}
      </div>
    </div>
  );
}
