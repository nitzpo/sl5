import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { Block, BlockState } from "../../engine/types";
import { CATEGORY_NAMES, STATE_WORDS, TYPE_WORDS, blockLines, blockName, blockShort, chokeWords, constraintWords, isOperational, type BlockConstraint } from "../../model/names";
import { constraintFor } from "../../model/catalogue-layout";
import { HEX_R, VIEW_H, VIEW_W, WEIGHTS, clusterLayout } from "../../model/cluster-layout";
import { useSimulationStore } from "../../store/simulation";
import { MAP_ZOOM_MAX, MAP_ZOOM_MIN, MAP_ZOOM_STEP, useUiStore } from "../../store/ui";
import { HexGlyph, Hourglass } from "../marks/Marks";
import { ChangeChip } from "./ChangeChip";
import { blockHandlers, useBlockActions } from "./block-actions";
import { useCatalogueModel } from "./use-catalogue";
import { ROGUE_AI_WORDS, type RogueAiRole } from "../../model/rogue-ai";

/**
 * Every hexagon always shows its name. The map scales to fit its area, and
 * what the name looks like depends on that scale:
 *   full   — the two-line name and the id (the id needs 12px: scale ≥ 12/13)
 *   names  — the two-line name, at 10px or more (scale ≥ 10/15.5)
 *   short  — the one-line short name (`BLOCK_SHORT`), at 10px or more
 * Map labels may go down to 10px (v1's were about 11px); everything else in
 * the app keeps the 12px floor. Below MIN_SCALE the map stops shrinking: it
 * scrolls, drags to pan, and has −/+ zoom buttons, as v1's did.
 */
const LABEL_FLOOR_PX = 10.2;
const TEXT_FLOOR_PX = 12.2;
const MIN_SCALE = 0.5;
/** The largest a two-line name may grow, in viewBox units, before it no
 * longer fits a hexagon and the short name takes over. */
const MAX_NAME_UNITS = 15.5;

type LabelMode = "full" | "names" | "short";
function labelMode(scale: number): LabelMode {
  if (scale * 13 >= TEXT_FLOOR_PX) return "full";
  if (scale * MAX_NAME_UNITS >= LABEL_FLOOR_PX) return "names";
  return "short";
}

/** The scale at which the viewBox fits its container. */
function useFitScale(ref: RefObject<HTMLDivElement | null>): number {
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setFit(Math.min(w / VIEW_W, h / VIEW_H));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return fit;
}

/**
 * Drag to pan a scrolling container. A press that moves less than a few
 * pixels is still a click (on a hexagon); one that moves more pans and
 * swallows the click that follows.
 */
function useDragPan(ref: RefObject<HTMLDivElement | null>) {
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (!el || e.button !== 0) return;
      if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return;
      drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
    },
    [ref]
  );
  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      const el = ref.current;
      if (!d || !el) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 5) return;
      d.moved = true;
      el.scrollLeft = d.left - dx;
      el.scrollTop = d.top - dy;
    },
    [ref]
  );
  const end = useCallback(() => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      // The click that ends a drag is not a click on a hexagon.
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
  }, []);
  return { onPointerDown, onPointerMove, onPointerUp: end, onPointerLeave: end };
}

/** Text squeezed to fit a hexagon's width. Archivo semibold at 85% width runs
 * up to about 0.52 em per character; anything longer is compressed to fit. */
function FitText({ x, y, text, max, size, weight, fill, mono, label }: {
  x: number;
  y: number;
  text: string;
  max: number;
  size: number;
  weight?: number;
  fill: string;
  mono?: boolean;
  /** Marks the block's name, for the driver's "every hexagon is named" check. */
  label?: boolean;
}) {
  const est = text.length * size * (mono ? 0.6 : 0.52);
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontSize={size}
      fontWeight={weight}
      fill={fill}
      className={mono ? "font-plex" : undefined}
      style={mono ? undefined : { fontStretch: "85%" }}
      data-label={label ? "" : undefined}
      {...(est > max ? { textLength: max, lengthAdjust: "spacingAndGlyphs" } : {})}
    >
      {text}
    </text>
  );
}

function HexBlock({
  block,
  x,
  y,
  state,
  choke,
  startNow,
  constraint,
  selected,
  highlighted,
  chip,
  rogueAi,
  actions,
  mode,
  k,
  nameSize,
}: {
  block: Block;
  x: number;
  y: number;
  state: BlockState;
  choke: number;
  startNow: boolean;
  /** Not built as far as set: drawn as built, dashed, and said on hover. */
  constraint: BlockConstraint | null;
  selected: boolean;
  highlighted: boolean;
  chip: { seq: number; text: string | null } | null;
  rogueAi: RogueAiRole;
  actions: ReturnType<typeof useBlockActions>;
  mode: LabelMode;
  /** How much to enlarge marks that carry text, so they stay ≥ 12px. */
  k: number;
  /** The name's size in viewBox units. */
  nameSize: number;
}) {
  const lines = mode === "short" ? [blockShort(block.id, block.name)] : blockLines(block.id, block.name);
  const handlers = blockHandlers(block.id, actions);
  const rogue = rogueAi ? ROGUE_AI_WORDS[rogueAi] : null;
  const chokeLine = chokeWords(choke);
  const waiting = constraint ? constraintWords(constraint) : null;
  const label =
    `${blockName(block.id, block.name)}, ${block.id}${block.research_required ? ", research required" : ""}${rogue ? `, ${rogue}` : ""}. ` +
    `${TYPE_WORDS[block.defense_type]}, ${STATE_WORDS[state].toLowerCase()}` +
    (waiting ? `. ${waiting}` : "") +
    (chokeLine ? `. ${chokeLine}` : "") +
    ". Enter advances, Backspace steps back, I opens details.";
  const withId = mode === "full";
  // Names sit above the line a half-built block's fill reaches (y + 10), so
  // the fill's edge never runs through a word.
  const lead = nameSize + 1;
  const mid = y - 7.5 + nameSize * 0.36;
  const ys = withId
    ? lines.length === 2
      ? [y - 9, y + 7]
      : [y]
    : lines.length === 2
      ? [mid - lead / 2, mid + lead / 2]
      : [y - 3 + nameSize * 0.36];
  const text = (inv: boolean) => (
    <g pointerEvents="none">
      {lines.map((ln, i) => (
        <FitText
          key={i}
          x={x}
          y={ys[i]}
          text={ln}
          max={mode === "short" ? 72 : 66}
          size={nameSize}
          weight={600}
          fill={inv ? "var(--on-fill)" : "var(--ink)"}
          label={!inv}
        />
      ))}
      {withId && <FitText x={x} y={y + 25} text={block.id} max={52} size={13} mono fill={inv ? "var(--on-fill-2)" : "var(--ink-2)"} />}
    </g>
  );
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      data-block-id={block.id}
      className="sl5-hex cursor-pointer outline-none"
      {...handlers}
    >
      <title>
        {`${block.name} (${block.id})${rogue ? ` · ${rogue}` : ""} — click to advance, right-click to step back, Shift-click for details` +
          (waiting ? `\n${waiting}` : "") +
          (chokeLine ? `\n${chokeLine}.` : "")}
      </title>
      {(selected || highlighted) && (
        <path
          d={hexRing(x, y, HEX_R + 8)}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2 * Math.min(k, 1.6)}
          strokeDasharray={selected ? undefined : "4 3"}
        />
      )}
      <path className="sl5-focus" d={hexRing(x, y, HEX_R + 8)} fill="none" stroke="transparent" strokeWidth={2 * Math.min(k, 1.6)} />
      <HexGlyph cx={x} cy={y} r={HEX_R} type={block.defense_type} state={state} dashed={!!constraint}>
        {text}
      </HexGlyph>
      {startNow && <Hourglass x={x} y={y - 31} size={11 * Math.min(k, 1.6)} />}
      <g
        className="sl5-more"
        onClick={(e) => {
          e.stopPropagation();
          actions.open(block.id);
        }}
      >
        <circle cx={x + HEX_R * 0.78} cy={y - HEX_R * 0.62} r={10 * k} fill="var(--paper)" stroke="var(--ink-2)" />
        <text x={x + HEX_R * 0.78} y={y - HEX_R * 0.62 + 4 * k} textAnchor="middle" fontSize={13 * k} fill="var(--ink)">
          ⋯
        </text>
      </g>
      {chip && <ChangeChip key={chip.seq} text={chip.text} svg={{ x, y: y - HEX_R - 6 }} />}
    </g>
  );
}

function hexRing(cx: number, cy: number, r: number) {
  const p: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    p.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${p.join(" L")} Z`;
}

export function ClusterMap() {
  const model = useCatalogueModel();
  const actions = useBlockActions();
  const detailId = useUiStore((s) => s.detailId);
  const highlightIds = useUiStore((s) => s.highlightIds);
  const lastChange = useUiStore((s) => s.lastChange);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const layout = useMemo(() => clusterLayout(model.blocks), [model.blocks]);
  const ref = useRef<HTMLDivElement>(null);
  const fit = useFitScale(ref);
  // The zoom buttons sit in the legend row (ViewBar), off the map; the wheel
  // zooms around the cursor.
  const zoom = useUiStore((s) => s.mapZoom);
  const base = Math.max(MIN_SCALE, fit);
  const scale = base * zoom;
  const mode = labelMode(scale);
  const overflows = fit < scale - 1e-6;
  // Text that is not inside a hexagon grows as the map shrinks.
  const k = Math.max(1, TEXT_FLOOR_PX / (13 * scale));
  const titleSize = Math.max(20, TEXT_FLOOR_PX / scale);
  const nameSize = mode === "full" ? 14 : Math.max(14, LABEL_FLOOR_PX / scale);
  const weightsR = Math.min(72, WEIGHTS.r * Math.max(1, k * 0.6));
  const pan = useDragPan(ref);

  // When the zoom changes, the point under the cursor (wheel) or the middle
  // of the view (buttons) stays where it was.
  const lastZoom = useRef({ zoom, base });
  const anchor = useRef<{ x: number; y: number; u: number; v: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const prev = lastZoom.current;
    lastZoom.current = { zoom, base };
    const a = anchor.current;
    anchor.current = null;
    if (!el || prev.zoom === zoom) return;
    const ratio = (zoom * base) / (prev.zoom * prev.base);
    const box = el.getBoundingClientRect();
    // The map is centred in its area while it is smaller than it.
    const offset = (s: number, client: number, view: number) => Math.max(0, (client - view * s) / 2);
    const oldX = offset(prev.zoom * prev.base, el.clientWidth, VIEW_W);
    const oldY = offset(prev.zoom * prev.base, el.clientHeight, VIEW_H);
    // The anchor in the area (ax, ay) and in the old map's pixels (u, v).
    const ax = a ? a.x - box.left : el.clientWidth / 2;
    const ay = a ? a.y - box.top : el.clientHeight / 2;
    const u = a ? a.u : el.scrollLeft + ax - oldX;
    const v = a ? a.v : el.scrollTop + ay - oldY;
    el.scrollLeft = u * ratio + offset(scale, el.clientWidth, VIEW_W) - ax;
    el.scrollTop = v * ratio + offset(scale, el.clientHeight, VIEW_H) - ay;
  }, [zoom, base, scale]);

  // The wheel (or a pinch, or ctrl + wheel) zooms around the cursor, as in
  // v1. When the map cannot zoom further that way the wheel is left alone, so
  // it scrolls whatever it would have scrolled.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const current = useUiStore.getState().mapZoom;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const next = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, current * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015))));
      if (Math.abs(next - current) < 1e-3) return;
      e.preventDefault();
      const svg = el.querySelector("svg");
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      anchor.current = { x: e.clientX, y: e.clientY, u: e.clientX - r.left, v: e.clientY - r.top };
      useUiStore.getState().setMapZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // A story beat's block, or the selected one, scrolls into view when the
  // map is larger than its area.
  const focusId = highlightIds[0] ?? detailId;
  useEffect(() => {
    const el = ref.current;
    if (!el || !focusId || !overflows) return;
    const hex = el.querySelector(`[data-block-id="${focusId}"] [data-hex]`);
    if (!hex) return;
    const r = hex.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    if (r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: el.scrollLeft + (r.left + r.width / 2) - (box.left + box.width / 2),
      top: el.scrollTop + (r.top + r.height / 2) - (box.top + box.height / 2),
      behavior: reduce ? "auto" : "smooth",
    });
  }, [focusId, overflows]);

  return (
    <div className="relative h-full w-full" data-label-mode={mode}>
      <div
        ref={ref}
        className={`h-full w-full overflow-auto select-none ${overflows ? "cursor-grab active:cursor-grabbing" : ""}`}
        data-testid="map-scroll"
        {...pan}
      >
        <div className="flex min-h-full min-w-full items-center justify-center" style={{ width: "max-content", height: "max-content" }}>
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            width={Math.floor(VIEW_W * scale)}
            height={Math.floor(VIEW_H * scale)}
            className="block shrink-0"
            role="group"
            aria-label="Defense catalogue, clustered by category around the model weights"
          >
            {/* The weights. Its label grows as the map shrinks, so the disc
                does too, up to the room between the clusters. */}
            <circle cx={WEIGHTS.x} cy={WEIGHTS.y} r={weightsR + (k > 1 ? 12 : 24)} fill="none" stroke="var(--rule)" />
            <circle cx={WEIGHTS.x} cy={WEIGHTS.y} r={weightsR} fill="var(--weights)" />
            <text x={WEIGHTS.x} y={WEIGHTS.y - 4 * k} textAnchor="middle" fontSize={13 * k} fontWeight={500} letterSpacing={k > 1 ? 0 : "0.06em"} fill="var(--on-weights)">
              Model
            </text>
            <text x={WEIGHTS.x} y={WEIGHTS.y + 13 * k} textAnchor="middle" fontSize={13 * k} fontWeight={500} letterSpacing={k > 1 ? 0 : "0.06em"} fill="var(--on-weights)">
              weights
            </text>
            {layout.clusters.map((c) => {
              const members = model.blocks.filter((b) => b.category === c.category);
              const inPlace = members.filter((b) => isOperational(model.score.effectiveStates[b.id])).length;
              return (
                <g key={c.category}>
                  <text x={c.x0} y={c.labelY} fontSize={titleSize} fontWeight={600} fill="var(--ink)">
                    {CATEGORY_NAMES[c.category]}
                    {mode !== "short" && (
                      <tspan dx={10} fontSize={13 * k} fontWeight={400} fill="var(--ink-2)">
                        {inPlace} of {members.length} in place
                      </tspan>
                    )}
                  </text>
                </g>
              );
            })}
            {model.blocks.map((b) => {
              const at = layout.pos.get(b.id);
              if (!at) return null;
              return (
                <HexBlock
                  key={b.id}
                  block={b}
                  x={at.x}
                  y={at.y}
                  state={model.score.effectiveStates[b.id] ?? blockStates[b.id] ?? "not_started"}
                  choke={model.choke.get(b.id) ?? 0}
                  startNow={model.startNow.has(b.id)}
                  constraint={constraintFor(model.score, blockStates, b.id)}
                  selected={detailId === b.id}
                  highlighted={highlightIds.includes(b.id)}
                  chip={lastChange?.blockId === b.id ? { seq: lastChange.seq, text: lastChange.chip } : null}
                  rogueAi={model.rogueAi.get(b.id) ?? null}
                  actions={actions}
                  mode={mode}
                  k={k}
                  nameSize={nameSize}
                />
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}

const ZOOM_BTN =
  "flex h-6 min-w-6 items-center justify-center px-1.5 text-[13px] text-ink hover:bg-tint disabled:cursor-default disabled:text-ink-3 disabled:hover:bg-transparent";

/** −, Fit, +: the map's zoom, as v1 had it, in the legend row so it never
 * sits on a hexagon. Zoom in to read more (or use the wheel over the map);
 * drag to pan when it overflows. */
export function MapZoom() {
  const zoom = useUiStore((s) => s.mapZoom);
  const setZoom = useUiStore((s) => s.setMapZoom);
  const atFit = zoom <= MAP_ZOOM_MIN + 1e-3;
  return (
    <div className="flex shrink-0 overflow-hidden rounded-[3px] border border-rule-2" role="group" aria-label="Map zoom" data-testid="map-zoom">
      <button type="button" className={ZOOM_BTN} aria-label="Zoom out" title="Zoom out" disabled={atFit} onClick={() => setZoom(zoom / MAP_ZOOM_STEP)}>
        −
      </button>
      <button
        type="button"
        className={`${ZOOM_BTN} border-x border-rule-2 text-[12px]`}
        aria-label="Fit the map"
        title="Back to the size that fits"
        disabled={atFit}
        onClick={() => setZoom(MAP_ZOOM_MIN)}
      >
        Fit
      </button>
      <button
        type="button"
        className={ZOOM_BTN}
        aria-label="Zoom in"
        title="Zoom in (or the wheel over the map; drag to pan)"
        disabled={zoom >= MAP_ZOOM_MAX - 1e-3}
        onClick={() => setZoom(zoom * MAP_ZOOM_STEP)}
      >
        +
      </button>
    </div>
  );
}
