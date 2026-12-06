import { usePlaybackStore } from "../../timelapse/playback-store";
import { useUiStore, type BottomPanel } from "../../store/ui";
import { PlaybackBar } from "../timelapse/PlaybackBar";
import { PlayStoryButton } from "../timelapse/PlayStoryButton";
import { TimelineStrip } from "../timelapse/TimelineStrip";
import { ParametersPanel } from "./ParametersPanel";
import { TimelinePanel } from "./TimelinePanel";
import { WhatWouldHelpPanel } from "./WhatWouldHelpPanel";
import { useShortWindow } from "../layout/use-short-window";

/** `short` is the label below 1200px, where the story transport needs the room. */
const TABS: { id: BottomPanel; label: string; short?: string }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "parameters", label: "Parameters" },
  { id: "help", label: "What would help", short: "What helps" },
];

/**
 * Under the catalogue, as in v1: a bar with "Play a story" (or the story's
 * transport while one plays) and the panel tabs; under it the timeline, always
 * on screen as a short strip, or the full chart when the Timeline tab is open;
 * and the Parameters panel when that tab is. With Parameters open the strip
 * stays, so you watch your level over the years as you move the world, except
 * on a short window, where the map needs the room: there the strip is one
 * line with the panel closed (`use-short-window.ts`), and hidden with it open.
 *
 * A story no longer opens the Timeline tab: the strip shows the story and its
 * words, and the map keeps its height.
 */
export function BottomDock() {
  const panel = useUiStore((s) => s.panel);
  const togglePanel = useUiStore((s) => s.togglePanel);
  const setPanel = useUiStore((s) => s.setPanel);
  const present = useUiStore((s) => s.present);
  const playing = usePlaybackStore((s) => s.state !== "idle");
  // On a short window the strip folds to one line (present mode keeps it).
  const short = useShortWindow();
  return (
    <section className="shrink-0 border-t border-rule" aria-label="Timeline and parameters" data-testid="bottom-dock">
      {/* A little tighter on a short window, where the map's rows and the
          status line under them need every pixel. */}
      <div className="flex min-h-[46px] items-center gap-4 py-1.5 [@media(max-height:820px)]:min-h-[40px] [@media(max-height:820px)]:py-1">
        <div className="min-w-0 flex-1">{playing ? <PlaybackBar /> : <PlayStoryButton />}</div>
        <div className="flex shrink-0 items-center gap-1" role="tablist" aria-label="Bottom panel">
          {!present &&
            TABS.map((t) => {
              const on = panel === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls={on ? "bottom-panel" : undefined}
                  aria-label={t.short ? t.label : undefined}
                  onClick={() => togglePanel(t.id)}
                  className={`rounded-[3px] border px-3 py-1 text-[13px] whitespace-nowrap max-[1199px]:px-2 ${
                    on ? "border-select bg-select text-on-select" : "border-rule-2 text-ink hover:border-ink-2"
                  }`}
                >
                  {t.short ? (
                    <>
                      <span className="max-[1199px]:hidden">{t.label}</span>
                      <span className="min-[1200px]:hidden">{t.short}</span>
                    </>
                  ) : (
                    t.label
                  )}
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
      {panel !== "timeline" && (
        <div className={`border-t border-rule ${panel ? "[@media(max-height:820px)]:hidden" : ""}`}>
          <TimelineStrip folded={short && !present} />
        </div>
      )}
      {panel && (
        <div
          id="bottom-panel"
          role="tabpanel"
          aria-label={TABS.find((t) => t.id === panel)?.label}
          className="h-[248px] border-t border-rule pt-2.5 pb-2"
        >
          {panel === "timeline" ? <TimelinePanel /> : panel === "parameters" ? <ParametersPanel /> : <WhatWouldHelpPanel />}
        </div>
      )}
    </section>
  );
}
