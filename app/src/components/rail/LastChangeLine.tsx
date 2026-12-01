import { useEffect } from "react";
import { useChangeStore, startChangeTracking } from "../../store/last-change";
import { useSimulationStore } from "../../store/simulation";
import { usePlaybackStore } from "../../timelapse/playback-store";

/**
 * "Last change", near the top of the rail: what the reader's last change did,
 * in words — the level and its bar, any tier's band word, the adversary's
 * easiest way in — or, when nothing moved, why. It stays until the next
 * change. While a story plays its caption narrates instead.
 */
export function LastChangeLine() {
  useEffect(() => startChangeTracking(), []);
  const change = useChangeStore((s) => s.change);
  const playing = usePlaybackStore((s) => s.state === "playing");
  const mode = useSimulationStore((s) => s.scoringMode);
  if (playing) return null;
  const edge = !change || !change.moved ? "border-rule-2" : change.direction < 0 ? "border-signal" : "border-ink-2";
  return (
    <section className="flex flex-col gap-1" aria-live="polite" data-testid="last-change">
      <h2 className="cap">Last change</h2>
      {change ? (
        <div key={change.seq} className={`sl5-pulse -mx-2 border-l-2 px-2 py-0.5 ${edge}`}>
          <p className="text-[14px] leading-snug font-medium" data-testid="last-change-what">
            {change.what}
          </p>
          <p className="text-[14px] leading-snug" data-testid="last-change-result">
            {mode === "coverage" ? (
              <>By coverage: {change.coverage}</>
            ) : (
              <>
                {change.level}
                {change.bands.map((b) => (
                  <span key={b}> {b}</span>
                ))}
                {change.way && <span> {change.way}</span>}
              </>
            )}
          </p>
          {change.why && mode !== "coverage" && (
            <p className="mt-0.5 text-[13px] leading-snug text-ink-2" data-testid="last-change-why">
              {change.why}
            </p>
          )}
        </div>
      ) : (
        <p className="text-[13px] leading-snug text-ink-2" data-testid="last-change-empty">
          Click a block on the map to fund it one step, or move a setting. This line says what changed.
        </p>
      )}
    </section>
  );
}
