import { useSyncExternalStore } from "react";

/**
 * A window too short for the map, the bottom bar and the timeline strip at
 * once: at 1280×720 (a projector) or 1000×750 (a small laptop) the strip and
 * the map labels' 10px floor pushed the last rows of hexagons below the fold.
 * Below this height the strip folds to one line (`TimelineStrip folded`), as
 * the panel already hides it there; a click on the line opens the Timeline
 * tab. Present mode keeps the strip: it has no view bar, so the map fits.
 */
export const SHORT_WINDOW_QUERY = "(max-height: 820px)";

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(SHORT_WINDOW_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function useShortWindow(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => (typeof window.matchMedia === "function" ? window.matchMedia(SHORT_WINDOW_QUERY).matches : false),
    () => false
  );
}
