import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { ApproachResult } from "../../engine/posture";
import type { Block, BlockState } from "../../engine/types";
import {
  CATEGORY_NAMES,
  STAGE_LABELS,
  STAGE_SHORT,
  STATE_WORDS,
  TYPE_WORDS,
  approachName,
  blockLines,
  blockName,
  blockShort,
  chokeWords,
  constraintWords,
  isOperational,
  type BlockConstraint,
} from "../../model/names";
import { constraintFor, pathsThrough, stepMarks, type StepMark } from "../../model/catalogue-layout";
import { HEX_LAYOUT_R, HEX_R, MARGIN_L, clusterLayout, type ClusterLayout } from "../../model/cluster-layout";
import { useSimulationStore } from "../../store/simulation";
import { cssZoom } from "../../utils/css-zoom";
import { MAP_ZOOM_MAX, MAP_ZOOM_MIN, MAP_ZOOM_STEP, useUiStore } from "../../store/ui";
import { HexGlyph, Hourglass } from "../marks/Marks";
import { hexPath } from "../marks/geometry";
import { ChangeChip } from "./ChangeChip";
import { BLOCK_KEYS, blockHandlers, useBlockActions } from "./block-actions";
import { BlockCard, HoverTip, TIP_DELAY_MS } from "./BlockCard";
import { pathRoleWords, useCatalogueModel, type PathRole } from "./use-catalogue";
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
/** How long the pointer rests on a block before the map traces the paths
 * through it, so sweeping across the map does not flash lines. */
export const TRACE_DELAY_MS = 280;
/** At most this many paths traced through one block. */
const TRACE_MAX = 3;
/** The rest of the map, while a path is drawn, and while a block's paths are
 * traced. */
const FADE_PATH = 0.35;
const FADE_TRACE = 0.5;

type LabelMode = "full" | "names" | "short";
function labelMode(scale: number): LabelMode {
  if (scale * 13 >= TEXT_FLOOR_PX) return "full";
  if (scale * MAX_NAME_UNITS >= LABEL_FLOOR_PX) return "names";
  return "short";
}

type Pt = { x: number; y: number };

/** The scale at which the viewBox fits its container. */
function useFitScale(ref: RefObject<HTMLDivElement | null>, viewW: number, viewH: number): number {
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setFit(Math.min(w / viewW, h / viewH));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, viewW, viewH]);
  return fit;
}

/**
 * Drag to pan a scrolling container. A press that moves less than a few
 * pixels is still a click (on a hexagon); one that moves more pans and
 * swallows the click that follows. The map moves with the pointer under a
 * CSS zoom too (present mode): the pointer's travel is in rendered pixels,
 * the scroll in CSS pixels, so it is divided by the zoom.
 */
function useDragPan(ref: RefObject<HTMLDivElement | null>) {
  const drag = useRef<{ x: number; y: number; left: number; top: number; k: number; moved: boolean } | null>(null);
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (!el || e.button !== 0) return;
      if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return;
      drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, k: cssZoom(el), moved: false };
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
      el.scrollLeft = d.left - dx / d.k;
      el.scrollTop = d.top - dy / d.k;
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

const HexBlock = memo(function HexBlock({
  block,
  x,
  y,
  state,
  planned,
  choke,
  startNow,
  constraint,
  ring,
  opacity,
  path,
  chip,
  rogueAi,
  actions,
  onHover,
  mode,
  k,
  nameSize,
}: {
  block: Block;
  x: number;
  y: number;
  /** What is built (after the budget and prerequisite caps). */
  state: BlockState;
  /** What the reader set, when that is further: hatched. */
  planned: BlockState | null;
  choke: number;
  startNow: boolean;
  constraint: BlockConstraint | null;
  /** Its card or drawer is open (solid), or a story beat points at it (dashed). */
  ring: "selected" | "highlighted" | null;
  /** Faded while a path or a trace is drawn elsewhere. */
  opacity: number;
  /** How the shown path marks it, in words for its label. */
  path: string | null;
  chip: { seq: number; text: string | null } | null;
  rogueAi: RogueAiRole;
  actions: ReturnType<typeof useBlockActions>;
  onHover: (id: string | null) => void;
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
    (path ? `. ${path}` : "") +
    (chokeLine ? `. ${chokeLine}` : "") +
    (startNow ? ". Long lead: start now" : "") +
    `. ${BLOCK_KEYS}`;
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
      style={{ opacity }}
      onPointerEnter={() => onHover(block.id)}
      onPointerLeave={() => onHover(null)}
      {...handlers}
    >
      {ring && (
        <path
          d={hexPath(x, y, HEX_R + 8)}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2 * Math.min(k, 1.6)}
          strokeDasharray={ring === "selected" ? undefined : "4 3"}
        />
      )}
      <path className="sl5-focus" d={hexPath(x, y, HEX_R + 8)} fill="none" stroke="transparent" strokeWidth={1.5 * Math.min(k, 1.6)} />
      <g data-anchor="">
        <HexGlyph cx={x} cy={y} r={HEX_R} type={block.defense_type} state={state} planned={planned}>
          {text}
        </HexGlyph>
      </g>
      {startNow && <Hourglass x={x} y={y - 31} size={11 * Math.min(k, 1.6)} />}
      {chip && <ChangeChip key={chip.seq} text={chip.text} svg={{ x, y: y - HEX_R - 6 }} />}
    </g>
  );
});

// ---------------------------------------------------------------------------
// Paths on the map
// ---------------------------------------------------------------------------

interface Station {
  p: Pt;
  kind: "start" | "step" | "weights" | "end";
  mark?: StepMark;
}

/** From a block, straight out to the map's edge (up from the top half, down
 * from the bottom), just clear of the last block in the way: where a path
 * enters or leaves. */
function outsideFrom(p: Pt, layout: ClusterLayout, homes: Pt[]): Pt {
  const dir = p.y < layout.weights.y ? -1 : 1;
  let last = 0;
  for (let t = 0; t < 1600; t += 8) {
    const q = { x: p.x, y: p.y + dir * t };
    if (homes.some((h) => Math.hypot(h.x - q.x, h.y - q.y) <= HEX_LAYOUT_R * 1.15)) last = t;
  }
  return { x: p.x, y: p.y + dir * (last + 6) };
}

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function towards(from: Pt, to: Pt, d: number): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: from.x + (dx / l) * d, y: from.y + (dy / l) * d };
}

/** An approach's path as stations: in from outside, through each step's
 * marked block, to the weights, and out through the get-out step. */
function stationsFor(approach: ApproachResult, marks: StepMark[], layout: ClusterLayout, homes: Pt[]): Station[] {
  const W = layout.weights;
  const pos = (id: string) => layout.pos.get(id)!;
  const before = marks.filter((m) => m.stage !== "exfil");
  const after = marks.filter((m) => m.stage === "exfil");
  const first = before.find((m) => m.markId) ?? after.find((m) => m.markId);
  const fp = first?.markId ? pos(first.markId) : { x: W.x, y: W.y - 200 };
  const pts: Station[] = [];
  // The lab's own model is already inside: its path starts at its first step.
  if (approach.adversary !== "ai") pts.push({ p: outsideFrom(fp, layout, homes), kind: "start" });
  let prev = pts.length ? pts[pts.length - 1].p : { x: W.x, y: W.y };
  for (const m of before) {
    const p = m.markId ? pos(m.markId) : mid(prev, W);
    pts.push({ p, kind: "step", mark: m });
    prev = p;
  }
  pts.push({ p: { x: W.x, y: W.y }, kind: "weights" });
  for (const m of after) {
    const p = m.markId ? pos(m.markId) : { x: W.x + 1, y: layout.edge.bottom };
    pts.push({ p, kind: "step", mark: m });
    prev = p;
  }
  if (after.length) pts.push({ p: outsideFrom(prev, layout, homes), kind: "end" });
  return pts;
}

/** One path's line, split at each segment's middle so its arrowhead sits in
 * the open. After a step that holds, the line goes grey and dashed: the
 * attack stops there. */
function PathLine({ pts, layout, color, width, arrow, grey }: { pts: Station[]; layout: ClusterLayout; color: string; width: number; arrow: string; grey: string }) {
  const W = layout.weights;
  const segs = [];
  let stopped = false;
  for (let i = 0; i < pts.length - 1; i++) {
    let a = pts[i].p;
    let b = pts[i + 1].p;
    // Lines end at the weights' rim, not its centre.
    if (pts[i + 1].kind === "weights") b = towards(b, a, W.r + 4);
    if (pts[i].kind === "weights") a = towards(a, b, W.r + 4);
    const m = mid(a, b);
    const common = {
      stroke: stopped ? "var(--mid)" : color,
      strokeWidth: width,
      strokeDasharray: stopped ? `${width * 2.5} ${width * 2.5}` : undefined,
      fill: "none",
      strokeLinecap: "round" as const,
    };
    segs.push(<path key={`${i}a`} d={`M${a.x} ${a.y} L${m.x} ${m.y}`} {...common} markerEnd={`url(#${stopped ? grey : arrow})`} />);
    segs.push(<path key={`${i}b`} d={`M${m.x} ${m.y} L${b.x} ${b.y}`} {...common} />);
    if (pts[i + 1].mark?.kind === "held") stopped = true;
  }
  return <g data-path-line="">{segs}</g>;
}

/** The ring a path puts on a block. */
function StepRing({ at, role, s }: { at: Pt; role: PathRole | "hover"; s: number }) {
  const d = hexPath(at.x, at.y, HEX_R + 6);
  if (role === "held") return <path d={d} fill="none" stroke="var(--ink)" strokeWidth={3 * s} data-ring="held" />;
  if (role === "open") return <path d={d} fill="none" stroke="var(--signal)" strokeWidth={2.5 * s} strokeDasharray={`${6 * s} ${4 * s}`} data-ring="open" />;
  if (role === "weak") return <path d={d} fill="none" stroke="var(--signal)" strokeWidth={1.4 * s} data-ring="weak" />;
  if (role === "slowing") return <path d={hexPath(at.x, at.y, HEX_R + 5)} fill="none" stroke="var(--ink-3)" strokeWidth={1.2 * s} data-ring="slowing" />;
  return <path d={d} fill="none" stroke="var(--ink)" strokeWidth={2 * s} data-ring="hover" />;
}

/** The approach's name beside where its line enters the map. */
function StartLabel({ pts, text, layout, size, color, nth = 0 }: { pts: Station[]; text: string; layout: ClusterLayout; size: number; color: string; nth?: number }) {
  const s = pts[0];
  if (!s || s.kind !== "start") return null;
  const W = layout.weights;
  const right = s.p.x - W.x >= 0;
  // Stacked names go inward, toward the map, so they never reach the
  // category names past the edge.
  const dy = size * 0.35 + (s.p.y < W.y ? 1 : -1) * nth * size * 1.2;
  return (
    <text
      x={s.p.x + (right ? 7 : -7)}
      y={s.p.y + dy}
      textAnchor={right ? "start" : "end"}
      fontSize={size}
      fontWeight={600}
      fill={color}
      paintOrder="stroke"
      stroke="var(--paper)"
      strokeWidth={4}
      data-path-label=""
    >
      {text}
    </text>
  );
}

/** How many earlier traced paths enter the map close by, on the same side:
 * their names stack (inward, along the stub) instead of overprinting. */
function stackAt(traced: { pts: Station[] }[], i: number, wy: number): number {
  const at = traced[i].pts[0];
  if (at?.kind !== "start") return 0;
  return traced.slice(0, i).filter((t) => {
    const o = t.pts[0];
    return o?.kind === "start" && o.p.y < wy === at.p.y < wy && Math.abs(o.p.x - at.p.x) < 150;
  }).length;
}

/** A curved line between two blocks, bowed to one side, ending at their edges. */
function arc(from: Pt, to: Pt): string {
  const a = towards(from, to, HEX_R + 2);
  const b = towards(to, from, HEX_R + 6);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(40, len * 0.18);
  const cx = (a.x + b.x) / 2 + (-dy / len) * bow;
  const cy = (a.y + b.y) / 2 + (dx / len) * bow;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/**
 * A block's relations, as v1 drew them: a solid line with an arrow from each
 * block it requires (it cannot be deployed before them), and a dashed line to
 * each block it enhances. Drawn for the block under the pointer and the one
 * whose card is open.
 */
function Relations({ ids, byId, layout, s, arrow }: { ids: string[]; byId: Map<string, Block>; layout: ClusterLayout; s: number; arrow: string }) {
  const seen = new Set<string>();
  const lines = [];
  for (const id of ids) {
    const b = byId.get(id);
    const at = layout.pos.get(id);
    if (!b || !at) continue;
    for (const r of [...b.dependencies.requires, ...(b.dependencies.enabled_by ?? [])]) {
      const from = layout.pos.get(r);
      const key = `req ${r} ${id}`;
      if (!from || seen.has(key)) continue;
      seen.add(key);
      lines.push(<path key={key} d={arc(from, at)} fill="none" stroke="var(--relation)" strokeWidth={1.6 * s} markerEnd={`url(#${arrow})`} data-relation="requires" />);
    }
    for (const e of b.dependencies.enhances) {
      const to = layout.pos.get(e);
      const key = `enh ${id} ${e}`;
      if (!to || seen.has(key)) continue;
      seen.add(key);
      lines.push(<path key={key} d={arc(at, to)} fill="none" stroke="var(--relation)" strokeWidth={1.2 * s} strokeDasharray={`${4 * s} ${3 * s}`} data-relation="enhances" />);
    }
  }
  return <g pointerEvents="none">{lines}</g>;
}

export function ClusterMap() {
  const model = useCatalogueModel();
  const actions = useBlockActions();
  const detailId = useUiStore((s) => s.detailId);
  const cardId = useUiStore((s) => s.cardId);
  const openCard = useUiStore((s) => s.openCard);
  const highlightIds = useUiStore((s) => s.highlightIds);
  const lastChange = useUiStore((s) => s.lastChange);
  // Present mode hides the view bar, and its zoom with it: the map carries
  // its own −, Fit, + in a corner instead.
  const present = useUiStore((s) => s.present);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const layout = useMemo(() => clusterLayout(model.blocks, model.columnOf), [model.blocks, model.columnOf]);
  const { w: VIEW_W, h: VIEW_H } = layout.view;
  const W = layout.weights;
  const homes = useMemo(() => [...layout.pos.values()], [layout]);
  const byId = useMemo(() => new Map(model.blocks.map((b) => [b.id, b])), [model.blocks]);
  const outer = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const fit = useFitScale(ref, VIEW_W, VIEW_H);
  // The zoom buttons sit in the view bar, off the map; the wheel zooms around
  // the cursor.
  const zoom = useUiStore((s) => s.mapZoom);
  const base = Math.max(MIN_SCALE, fit);
  const scale = base * zoom;
  const mode = labelMode(scale);
  const overflows = fit < scale - 1e-6;
  // Text that is not inside a hexagon grows as the map shrinks.
  const k = Math.max(1, TEXT_FLOOR_PX / (13 * scale));
  const s = Math.min(k, 1.6);
  const titleSize = Math.max(20, TEXT_FLOOR_PX / scale);
  const nameSize = mode === "full" ? 14 : Math.max(14, LABEL_FLOOR_PX / scale);
  // The weights' label grows as the map shrinks, so the disc does too, up to
  // the room before the nearest rows.
  const weightsR = Math.min(66, W.r * Math.max(1, k * 0.6));
  const pan = useDragPan(ref);
  const ids = useId().replace(/:/g, "");
  const arrow = (name: string) => `${ids}-${name}`;

  // Hover: the quick tip and the relations after a beat, the paths through
  // the block after a longer one (only while no path is drawn).
  const [tipId, setTipId] = useState<string | null>(null);
  const [traceId, setTraceId] = useState<string | null>(null);
  const timers = useRef<{ tip?: number; trace?: number }>({});
  const onHover = useCallback((id: string | null) => {
    window.clearTimeout(timers.current.tip);
    window.clearTimeout(timers.current.trace);
    if (!id) {
      setTipId(null);
      setTraceId(null);
      return;
    }
    timers.current.tip = window.setTimeout(() => setTipId(id), TIP_DELAY_MS);
    timers.current.trace = window.setTimeout(() => setTraceId(id), TRACE_DELAY_MS);
  }, []);
  useEffect(() => {
    const t = timers.current;
    return () => {
      window.clearTimeout(t.tip);
      window.clearTimeout(t.trace);
    };
  }, []);

  // When the zoom changes, the point under the cursor (wheel) or the middle
  // of the view (buttons) stays where it was. The anchor is in the area's
  // CSS pixels (ax, ay) and the old map's (u, v), whatever the app's zoom.
  const lastZoom = useRef({ zoom, base });
  const anchor = useRef<{ ax: number; ay: number; u: number; v: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const prev = lastZoom.current;
    lastZoom.current = { zoom, base };
    const a = anchor.current;
    anchor.current = null;
    if (!el || prev.zoom === zoom) return;
    const ratio = (zoom * base) / (prev.zoom * prev.base);
    // The map is centred in its area while it is smaller than it.
    const offset = (sc: number, client: number, view: number) => Math.max(0, (client - view * sc) / 2);
    const oldX = offset(prev.zoom * prev.base, el.clientWidth, VIEW_W);
    const oldY = offset(prev.zoom * prev.base, el.clientHeight, VIEW_H);
    // The anchor in the area (ax, ay) and in the old map's pixels (u, v).
    const ax = a ? a.ax : el.clientWidth / 2;
    const ay = a ? a.ay : el.clientHeight / 2;
    const u = a ? a.u : el.scrollLeft + ax - oldX;
    const v = a ? a.v : el.scrollTop + ay - oldY;
    el.scrollLeft = u * ratio + offset(scale, el.clientWidth, VIEW_W) - ax;
    el.scrollTop = v * ratio + offset(scale, el.clientHeight, VIEW_H) - ay;
  }, [zoom, base, scale, VIEW_W, VIEW_H]);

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
      // The pointer and the boxes are in rendered pixels; the scroll the
      // anchor feeds is in CSS pixels (they differ under present mode's zoom).
      const k = cssZoom(el);
      const r = svg.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      anchor.current = { ax: (e.clientX - box.left) / k, ay: (e.clientY - box.top) / k, u: (e.clientX - r.left) / k, v: (e.clientY - r.top) / k };
      useUiStore.getState().setMapZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // A story beat's block, or the selected one, scrolls into view when the
  // map is larger than its area.
  const focusId = highlightIds[0] ?? cardId ?? detailId;
  useEffect(() => {
    const el = ref.current;
    if (!el || !focusId || !overflows) return;
    const hex = el.querySelector(`[data-block-id="${focusId}"] [data-hex]`);
    if (!hex) return;
    const r = hex.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    if (r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const z = cssZoom(el);
    el.scrollTo({
      left: el.scrollLeft + (r.left + r.width / 2 - (box.left + box.width / 2)) / z,
      top: el.scrollTop + (r.top + r.height / 2 - (box.top + box.height / 2)) / z,
      behavior: reduce ? "auto" : "smooth",
    });
  }, [focusId, overflows]);

  // What the overlay draws: the shown path, else the paths through a block
  // the pointer rests on.
  const shown = model.path;
  const pathPts = useMemo(() => (shown ? stationsFor(shown.approach, shown.marks, layout, homes) : null), [shown, layout, homes]);
  const traced = useMemo(() => {
    // Not while a path is drawn (the map stays still while you build), and not
    // for the block whose card is open (the card says where it works).
    if (shown || !traceId || traceId === cardId) return [];
    const b = byId.get(traceId);
    if (!b) return [];
    return pathsThrough(model.score, b)
      .slice(0, TRACE_MAX)
      .map((t) => {
        const marks = stepMarks(t.approach, model.score.catalogue, model.score.effectiveStates, model.columnOf);
        return { approach: t.approach, marks, pts: stationsFor(t.approach, marks, layout, homes) };
      });
  }, [shown, traceId, cardId, byId, model.score, model.columnOf, layout, homes]);
  const lit = useMemo(() => {
    if (shown) return new Set([...model.onPath.keys(), ...(cardId ? [cardId] : [])]);
    if (traced.length && traceId) {
      const set = new Set<string>([traceId]);
      for (const t of traced) for (const m of t.marks) if (m.markId) set.add(m.markId);
      return set;
    }
    return null;
  }, [shown, model.onPath, cardId, traced, traceId]);
  const fade = shown ? FADE_PATH : FADE_TRACE;
  const relationIds = [...new Set([tipId, cardId].filter((x): x is string => !!x))];
  const labelSize = 13 * k;
  const name = (a: ApproachResult) => (a.adversary === "ai" ? "Own model" : approachName(a.id, a.name));

  return (
    <div ref={outer} className="relative h-full w-full" data-label-mode={mode} data-path-shown={shown ? shown.approach.id : undefined}>
      <div
        ref={ref}
        className={`h-full w-full overflow-auto select-none ${overflows ? "cursor-grab active:cursor-grabbing" : ""}`}
        data-testid="map-scroll"
        onClick={(e) => {
          if (!(e.target as Element).closest?.("[data-block-id]")) openCard(null);
        }}
        {...pan}
      >
        <div className="flex min-h-full min-w-full items-center justify-center" style={{ width: "max-content", height: "max-content" }}>
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            width={Math.floor(VIEW_W * scale)}
            height={Math.floor(VIEW_H * scale)}
            className="block shrink-0"
            role="group"
            aria-label="Defense catalogue, clustered by category around the model weights, each cluster in rows by attack stage"
          >
            <defs>
              {(
                [
                  ["path", "var(--signal)"],
                  ["trace", "var(--ink-2)"],
                  ["grey", "var(--mid)"],
                  ["rel", "var(--relation)"],
                ] as const
              ).map(([n, color]) => (
                <marker key={n} id={arrow(n)} viewBox="0 0 10 10" refX={n === "rel" ? 8 : 5} refY={5} markerWidth={5} markerHeight={5} orient="auto-start-reverse" markerUnits="strokeWidth">
                  <path d="M1 1 L9 5 L1 9 Z" fill={color} />
                </marker>
              ))}
            </defs>
            <StageBands layout={layout} scale={scale} />
            {/* The weights. Its label grows as the map shrinks, so the disc
                does too, up to the room before the rows. */}
            <circle cx={W.x} cy={W.y} r={weightsR + W.ring} fill="none" stroke="var(--rule)" />
            <circle cx={W.x} cy={W.y} r={weightsR} fill="var(--weights)" />
            <text x={W.x} y={W.y - 4 * k} textAnchor="middle" fontSize={13 * k} fontWeight={500} letterSpacing={k > 1 ? 0 : "0.06em"} fill="var(--on-weights)">
              Model
            </text>
            <text x={W.x} y={W.y + 13 * k} textAnchor="middle" fontSize={13 * k} fontWeight={500} letterSpacing={k > 1 ? 0 : "0.06em"} fill="var(--on-weights)">
              weights
            </text>
            {/* Lines run under the hexagons, so they never cover a name. */}
            {pathPts && <PathLine pts={pathPts} layout={layout} color="var(--signal)" width={2.2 * s} arrow={arrow("path")} grey={arrow("grey")} />}
            {traced.map((t) => (
              <PathLine key={t.approach.id} pts={t.pts} layout={layout} color="var(--ink-2)" width={1.5 * s} arrow={arrow("trace")} grey={arrow("grey")} />
            ))}
            {layout.clusters.map((c) => {
              const members = model.blocks.filter((b) => b.category === c.category);
              const inPlace = members.filter((b) => isOperational(model.score.effectiveStates[b.id])).length;
              return (
                <text key={c.category} x={c.x0} y={c.labelY} fontSize={titleSize} fontWeight={600} fill="var(--ink)">
                  {CATEGORY_NAMES[c.category]}
                  {mode !== "short" && (
                    <tspan dx={10} fontSize={13 * k} fontWeight={400} fill="var(--ink-2)">
                      {inPlace} of {members.length} in place
                    </tspan>
                  )}
                </text>
              );
            })}
            {model.blocks.map((b) => {
              const at = layout.pos.get(b.id);
              if (!at) return null;
              const built = model.score.effectiveStates[b.id] ?? blockStates[b.id] ?? "not_started";
              const set = blockStates[b.id] ?? "not_started";
              const constraint = constraintFor(model.score, blockStates, b.id);
              const mark = model.onPath.get(b.id);
              return (
                <HexBlock
                  key={b.id}
                  block={b}
                  x={at.x}
                  y={at.y}
                  state={built}
                  planned={constraint ? set : null}
                  choke={model.choke.get(b.id) ?? 0}
                  startNow={model.startNow.has(b.id)}
                  constraint={constraint}
                  ring={detailId === b.id || cardId === b.id ? "selected" : highlightIds.includes(b.id) ? "highlighted" : null}
                  opacity={lit && !lit.has(b.id) ? fade : 1}
                  path={mark ? pathRoleWords(mark.role, mark.steps) : null}
                  chip={lastChange?.blockId === b.id ? { seq: lastChange.seq, text: lastChange.chip } : null}
                  rogueAi={model.rogueAi.get(b.id) ?? null}
                  actions={actions}
                  onHover={onHover}
                  mode={mode}
                  k={k}
                  nameSize={nameSize}
                />
              );
            })}
            <g pointerEvents="none" data-path-marks="">
              {[...model.onPath].map(([id, m]) => {
                const at = layout.pos.get(id);
                return at ? <StepRing key={id} at={at} role={m.role} s={s} /> : null;
              })}
              {traceId && traced.length > 0 && layout.pos.get(traceId) && <StepRing at={layout.pos.get(traceId)!} role="hover" s={s} />}
              {pathPts && shown && <StartLabel pts={pathPts} text={name(shown.approach)} layout={layout} size={labelSize} color="var(--signal-ink)" />}
              {traced.map((t, i) => (
                <StartLabel key={t.approach.id} pts={t.pts} text={name(t.approach)} layout={layout} size={labelSize} color="var(--ink-2)" nth={stackAt(traced, i, W.y)} />
              ))}
            </g>
            <Relations ids={relationIds} byId={byId} layout={layout} s={s} arrow={arrow("rel")} />
          </svg>
        </div>
      </div>
      {present && (
        <div className="absolute top-1 right-1 z-20 rounded-[3px] bg-paper" data-testid="present-zoom">
          <MapZoom />
        </div>
      )}
      <HoverTip id={tipId} container={outer} version={scale} />
      <BlockCard container={outer} version={scale} />
    </div>
  );
}

/**
 * The stage bands: faint rows across the map, named in its left margin, so
 * the rule reads on screen — the closer to the weights, the later in an
 * attack a block acts. The reach band is shaded; the words take a shorter
 * form where a band is too short for them.
 */
function StageBands({ layout, scale }: { layout: ClusterLayout; scale: number }) {
  const size = Math.max(12, TEXT_FLOOR_PX / scale);
  return (
    <g pointerEvents="none" data-stage-bands="">
      {layout.bands.map((b) => {
        const room = (b.y2 - b.y1) * scale - 4;
        const full = b.stage === "reach" ? "Reach the weights" : STAGE_LABELS[b.stage];
        const fits = (w: string) => w.length * TEXT_FLOOR_PX * 0.55 <= room;
        const word = fits(full) ? full : fits(STAGE_SHORT[b.stage]) ? STAGE_SHORT[b.stage] : { entry: "In", reach: "Reach", exfil: "Out" }[b.stage];
        const cy = (b.y1 + b.y2) / 2;
        return (
          <g key={`${b.half}-${b.stage}`}>
            {b.stage === "reach" && <rect x={MARGIN_L - 6} y={b.y1} width={layout.view.w - MARGIN_L + 6} height={b.y2 - b.y1} fill="var(--tint)" opacity={0.7} />}
            <text
              transform={`translate(${MARGIN_L - 14} ${cy}) rotate(-90)`}
              textAnchor="middle"
              fontSize={size}
              fill="var(--ink-2)"
              data-stage-word={b.stage}
            >
              {word}
            </text>
          </g>
        );
      })}
    </g>
  );
}

const ZOOM_BTN =
  "flex h-6 min-w-6 items-center justify-center px-1.5 text-[13px] text-ink hover:bg-tint disabled:cursor-default disabled:text-ink-3 disabled:hover:bg-transparent";

/** −, Fit, +: the map's zoom, as v1 had it, in the view bar so it never
 * sits on a hexagon (in present mode, which hides the view bar, in the map's
 * top-right corner, beside the clusters). Zoom in to read more (or use the
 * wheel over the map); drag to pan when it overflows. */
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
