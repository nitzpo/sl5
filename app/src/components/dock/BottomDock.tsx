import { useEffect } from "react";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { useUiStore, type BottomPanel } from "../../store/ui";
import { PlaybackBar } from "../timelapse/PlaybackBar";
import { ParametersPanel } from "./ParametersPanel";
import { TimelinePanel } from "./TimelinePanel";

const TABS: { id: BottomPanel; label: string }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "parameters", label: "Parameters" },
];

/**
 * Under the catalogue, as in v1: a bar with the story transport (while a story
 * plays) and the two panel tabs, and the panel itself when one is open. The
 * map stays on screen above it.
 */
export function BottomDock() {
  const panel = useUiStore((s) => s.panel);
  const togglePanel = useUiStore((s) => s.togglePanel);
  const setPanel = useUiStore((s) => s.setPanel);
  const playing = usePlaybackStore((s) => s.state !== "idle");
  // A story opens the timeline by itself: its chart is the show.
  useEffect(
    () =>
      usePlaybackStore.subscribe(
        (s) => s.activeScript?.id ?? null,
        (id, prev) => {
          if (id && id !== prev) useUiStore.getState().setPanel("timeline");
        }
      ),
    []
  );
  return (
    <section className="shrink-0 border-t border-rule" aria-label="Timeline and parameters" data-testid="bottom-dock">
      <div className="flex min-h-[46px] items-center gap-4 py-1.5">
        <div className="min-w-0 flex-1">{playing && <PlaybackBar />}</div>
        <div className="flex shrink-0 items-center gap-1" role="tablist" aria-label="Bottom panel">
          {TABS.map((t) => {
            const on = panel === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={on ? "bottom-panel" : undefined}
                onClick={() => togglePanel(t.id)}
                className={`rounded-[3px] border px-3 py-1 text-[13px] ${
                  on ? "border-select bg-select text-on-select" : "border-rule-2 text-ink hover:border-ink-2"
                }`}
              >
                {t.label}
              </button>
            );
          })}
          {panel && (
            <button
              type="button"
              onClick={() => setPanel(null)}
              aria-label="Close the panel"
              title="Close the panel"
              className="ml-1 flex h-7 w-7 items-center justify-center rounded-[3px] text-[14px] text-ink-2 hover:text-ink"
            >
              ✕
            </button>
          )}
        </div>
      </div>
      {panel && (
        <div
          id="bottom-panel"
          role="tabpanel"
          aria-label={panel === "timeline" ? "Timeline" : "Parameters"}
          className="h-[248px] border-t border-rule pt-2.5 pb-2"
        >
          {panel === "timeline" ? <TimelinePanel /> : <ParametersPanel />}
        </div>
      )}
    </section>
  );
}
