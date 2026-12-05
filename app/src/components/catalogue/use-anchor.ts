import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { cssZoom } from "../../utils/css-zoom";

/** An element's rendered size, kept current: a callback ref and the size. */
export function useBoxSize(): [(el: HTMLElement | null) => void, { w: number; h: number } | null] {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    const measure = () => {
      const next = { w: el.offsetWidth, h: el.offsetHeight };
      setSize((s) => (s && s.w === next.w && s.h === next.h ? s : next));
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      ro.current = new ResizeObserver(measure);
      ro.current.observe(el);
    }
  }, []);
  return [ref, size];
}

/** A block's box inside a container, and the container's size, in pixels. */
export interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** The container's size. */
  cw: number;
  ch: number;
}

/**
 * Where a block (`[data-block-id]`, its hexagon or tile if it marks one with
 * `data-anchor`) sits inside `container`, kept current while anything
 * scrolls or the window resizes. `version` re-measures when the caller knows
 * the block moved on screen (a zoom).
 */
export function useAnchorRect(container: RefObject<HTMLElement | null>, id: string | null, version: unknown = 0): AnchorRect | null {
  const [rect, setRect] = useState<AnchorRect | null>(null);
  useLayoutEffect(() => {
    const c = container.current;
    const measure = () => {
      const host = id && c ? c.querySelector(`[data-block-id="${id}"]`) : null;
      const el = host?.querySelector("[data-anchor]") ?? host;
      if (!c || !el) {
        setRect(null);
        return;
      }
      // In the container's CSS pixels (the card is placed with CSS left and
      // top), which differ from the boxes' rendered pixels under a zoom.
      const k = cssZoom(c);
      const r = el.getBoundingClientRect();
      const box = c.getBoundingClientRect();
      setRect({ left: (r.left - box.left) / k, top: (r.top - box.top) / k, width: r.width / k, height: r.height / k, cw: box.width / k, ch: box.height / k });
    };
    measure();
    if (!id) return;
    document.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      document.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [container, id, version]);
  return rect;
}

/** Place a box of size w × h beside an anchor, inside the container: to the
 * right if it fits, else the left, else below; centred on the anchor and
 * kept inside. */
export function placeBeside(a: AnchorRect, w: number, h: number, gap = 10): { left: number; top: number } {
  const pad = 8;
  let left: number;
  let top: number;
  if (a.left + a.width + gap + w <= a.cw - pad) {
    left = a.left + a.width + gap;
    top = a.top + a.height / 2 - h / 2;
  } else if (a.left - gap - w >= pad) {
    left = a.left - gap - w;
    top = a.top + a.height / 2 - h / 2;
  } else {
    left = a.left + a.width / 2 - w / 2;
    top = a.top + a.height + gap;
  }
  left = Math.max(pad, Math.min(a.cw - w - pad, left));
  top = Math.max(pad, Math.min(a.ch - h - pad, top));
  return { left, top };
}
