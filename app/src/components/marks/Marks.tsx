import { useId, type ReactNode } from "react";
import type { BandWord } from "../../engine/threat-sl";
import type { BlockState, DefenseType } from "../../engine/types";
import { bandIndex } from "../../model/words";
import { STATE_FILL, hexPath, typeBarRects, typeColor, typeFill } from "./geometry";

/** The type bar as SVG rects, for use inside a larger SVG. */
export function TypeBarG({
  type,
  x,
  y,
  w,
  h,
  fill,
}: {
  type: DefenseType;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
}) {
  return (
    <g>
      {typeBarRects(type, x, y, w, h).map((r, i) => (
        <rect key={i} {...r} fill={fill ?? typeColor(type)} />
      ))}
    </g>
  );
}

/** A standalone type bar (inline in HTML). */
export function TypeBar({
  type,
  width = 6,
  height = 18,
  className,
  fill,
}: {
  type: DefenseType;
  width?: number;
  height?: number;
  className?: string;
  fill?: string;
}) {
  return (
    <svg width={width} height={height} className={className} aria-hidden="true" focusable="false">
      <TypeBarG type={type} x={0} y={0} w={width} h={height} fill={fill ?? typeColor(type)} />
    </svg>
  );
}

/**
 * A hexagon whose edge colour is the defense type and whose fill rises with
 * the state. `children` render twice — in ink over the paper, and again over
 * the fill — so a label stays legible wherever the fill line crosses it.
 *
 * `planned` is the state the reader set, when the block is built less far
 * than that (past the budget line, or waiting on a block it needs): the part
 * between what is built and what was set is hatched, never filled.
 */
export function HexGlyph({
  cx,
  cy,
  r,
  type,
  state,
  planned = null,
  stroke = 2,
  children,
}: {
  cx: number;
  cy: number;
  r: number;
  type: DefenseType;
  state: BlockState | null;
  /** Set further than it is built: hatched up to here. */
  planned?: BlockState | null;
  stroke?: number;
  children?: (inverted: boolean) => ReactNode;
}) {
  const clip = useId();
  const fill = state ? STATE_FILL[state] : 0;
  const want = planned ? STATE_FILL[planned] : 0;
  const inset = Math.max(2.6, r * 0.1);
  const top = cy + r - fill * 2 * r;
  const hatchTop = cy + r - want * 2 * r;
  const edge = typeColor(type);
  return (
    <g>
      <path d={hexPath(cx, cy, r)} fill="var(--paper)" data-hex="" />
      <path d={hexPath(cx, cy, r)} stroke={edge} strokeWidth={stroke} fill="none" strokeLinejoin="round" />
      {want > fill && (
        <>
          <clipPath id={`${clip}h`}>
            <rect x={cx - r} y={hatchTop} width={2 * r} height={top - hatchTop} />
          </clipPath>
          <g clipPath={`url(#${clip}h)`} data-planned="">
            <Hatch cx={cx} cy={cy} r={r - inset} />
          </g>
        </>
      )}
      {children?.(false)}
      {fill > 0 && (
        <>
          <clipPath id={clip}>
            <rect x={cx - r} y={top} width={2 * r} height={cy + r - top} />
          </clipPath>
          <g clipPath={`url(#${clip})`}>
            <path d={hexPath(cx, cy, r - inset)} fill={typeFill(type)} />
            {state === "mature" && (
              <path
                d={hexPath(cx, cy, r - inset - Math.max(2.5, r * 0.09))}
                fill="none"
                stroke={edge}
                strokeWidth={Math.max(1, r * 0.03)}
              />
            )}
            {children?.(true)}
          </g>
        </>
      )}
    </g>
  );
}

/** Diagonal hatching inside a hexagon: "set, but not built". */
export function Hatch({ cx, cy, r, gap = 6 }: { cx: number; cy: number; r: number; gap?: number }) {
  const clip = useId();
  const lines: string[] = [];
  for (let d = -2 * r; d <= 2 * r; d += gap) lines.push(`M${(cx + d - r).toFixed(1)} ${(cy + r).toFixed(1)} L${(cx + d + r).toFixed(1)} ${(cy - r).toFixed(1)}`);
  return (
    <>
      <clipPath id={clip}>
        <path d={hexPath(cx, cy, r)} />
      </clipPath>
      <path d={lines.join(" ")} stroke="var(--ink-3)" strokeWidth={1.2} fill="none" clipPath={`url(#${clip})`} />
    </>
  );
}

/**
 * The three-cell band mark: the cell lit is the band. Usually fails = an ink
 * cell, contested = split ink/red, usually succeeds = signal red.
 */
export function BandCells({ band, size = 14 }: { band: BandWord; size?: number }) {
  const v = bandIndex(band);
  const w = size * 1.35;
  const gap = 3;
  return (
    <svg width={w * 3 + gap * 2} height={size} aria-hidden="true" focusable="false" className="shrink-0">
      {[0, 1, 2].map((j) => {
        const x = j * (w + gap);
        if (j !== v)
          return <rect key={j} x={x + 0.5} y={0.5} width={w - 1} height={size - 1} rx={1.5} fill="none" stroke="var(--rule-2)" />;
        if (v === 0) return <rect key={j} x={x} y={0} width={w} height={size} rx={1.5} fill="var(--ink-2)" />;
        if (v === 2) return <rect key={j} x={x} y={0} width={w} height={size} rx={1.5} fill="var(--signal)" />;
        return (
          <g key={j}>
            <path d={`M${x} 0 h${w} L${x} ${size} Z`} fill="var(--ink-2)" />
            <path d={`M${x + w} 0 v${size} H${x} Z`} fill="var(--signal)" />
          </g>
        );
      })}
    </svg>
  );
}

/** SL progress toward the next level: five ticks, filled to the progress. */
export function ProgressTicks({ progress, size = 10, count = 5 }: { progress: number; size?: number; count?: number }) {
  const filled = Math.round(progress * count);
  const w = size * 1.6;
  const gap = 3;
  return (
    <svg width={count * w + (count - 1) * gap} height={size} aria-hidden="true" focusable="false">
      {Array.from({ length: count }, (_, i) =>
        i < filled ? (
          <rect key={i} x={i * (w + gap)} y={0} width={w} height={size} rx={1.5} fill="var(--ink-2)" />
        ) : (
          <rect key={i} x={i * (w + gap) + 0.5} y={0.5} width={w - 1} height={size - 1} rx={1.5} fill="none" stroke="var(--rule-2)" />
        )
      )}
    </svg>
  );
}

/** "Start now" mark: an hourglass, the same on the map, By stage and the legend. */
export function Hourglass({ x, y, size = 10 }: { x: number; y: number; size?: number }) {
  const h = size;
  const w = size * 0.75;
  return (
    <path
      d={`M${x - w / 2} ${y - h / 2} h${w} l${-w * 0.4} ${h / 2} l${w * 0.4} ${h / 2} h${-w} l${w * 0.4} ${-h / 2} z`}
      fill="var(--ink-2)"
    />
  );
}

/** The hourglass as a small inline icon (legend, By stage tiles). */
export function HourglassIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size * 0.8} height={size} viewBox={`${-size * 0.4} ${-size / 2} ${size * 0.8} ${size}`} aria-hidden="true" focusable="false" className={className}>
      <Hourglass x={0} y={0} size={size} />
    </svg>
  );
}
