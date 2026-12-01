import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** How long the chip stays: long enough to read, then the rail's Last
 * change line keeps the words. Matches the `sl5-chip` animation. */
const CHIP_MS = 4000;

/**
 * The feedback a click leaves at the block: a ripple, and a short chip in
 * the rail's words ("OC3 now contested", "A little closer to SL3", "No
 * change"). Gone after a few seconds; under reduced motion it simply appears
 * and disappears. On the map (SVG) the chip is sized against the map's own
 * scale, so it reads at 12px however small the map is drawn.
 */
export function ChangeChip({ text, svg }: { text: string | null; svg?: { x: number; y: number } }) {
  const [visible, setVisible] = useState(true);
  const ref = useRef<SVGForeignObjectElement>(null);
  // SVG units per screen pixel: 1 / the map's scale (never below 1).
  const [k, setK] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), CHIP_MS + 100);
    return () => clearTimeout(t);
  }, []);
  // Measured on mount and again whenever the map is redrawn at another size
  // (a panel opening under it, a zoom), so the words never drop below 12px.
  useLayoutEffect(() => {
    const svgEl = ref.current?.ownerSVGElement;
    if (!svgEl) return;
    const measure = () => {
      const m = svgEl.getScreenCTM?.();
      if (m && m.a > 0) setK(Math.max(1, 1 / m.a));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(svgEl);
    return () => ro.disconnect();
  }, []);
  if (!visible) return null;
  if (svg) {
    const w = 240 * k;
    const h = 24 * k;
    return (
      <g pointerEvents="none">
        {text && (
          <foreignObject ref={ref} x={svg.x - w / 2} y={svg.y - h - 8} width={w} height={h}>
            <div className="sl5-chip flex justify-center">
              <span
                className="rounded-[3px] bg-select leading-none whitespace-nowrap text-on-select"
                style={{ fontSize: 12 * k, padding: `${3 * k}px ${6 * k}px` }}
              >
                {text}
              </span>
            </div>
          </foreignObject>
        )}
      </g>
    );
  }
  return (
    <>
      <span aria-hidden="true" className="sl5-ripple pointer-events-none absolute -inset-[3px] rounded-[4px] border-2 border-ink-2" />
      {text && (
        <span
          role="status"
          className="sl5-chip pointer-events-none absolute -top-[22px] right-0 z-30 rounded-[3px] bg-select px-1.5 py-[3px] text-[12px] leading-none whitespace-nowrap text-on-select"
        >
          {text}
        </span>
      )}
    </>
  );
}
