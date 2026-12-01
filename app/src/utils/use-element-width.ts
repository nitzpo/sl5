import { useLayoutEffect, useState, type RefObject } from "react";
import { cssZoom } from "./css-zoom";

/** The live width of an element in its own CSS pixels, so an SVG can be laid
 * out at its real pixel size (and its 12px labels stay 12px) instead of being
 * scaled. Under present mode's CSS zoom the bounding box is in rendered
 * pixels, so it is divided by the zoom (`utils/css-zoom.ts`); otherwise an SVG
 * drawn at that width would be 1.35× too wide for its box. */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback = 0): number {
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.getBoundingClientRect().width / cssZoom(el) || fallback);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fallback]);
  return width;
}
