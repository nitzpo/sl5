import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Block, BlockState } from "../../engine/types";
import { CATEGORY_NAMES, STATE_WORDS, TYPE_WORDS, blockLines, blockName, isOperational } from "../../model/names";
import { HEX_R, VIEW_H, VIEW_W, WEIGHTS, clusterLayout } from "../../model/cluster-layout";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { HexGlyph, Hourglass } from "../marks/Marks";
import { ChangeChip } from "./ChangeChip";
import { blockHandlers, useBlockActions } from "./block-actions";
import { useCatalogueModel } from "./use-catalogue";
import { ROGUE_AI_WORDS, type RogueAiRole } from "../../model/rogue-ai";

/**
 * Nothing on the map is drawn under 12px. The map scales to fit its area, so
 * what it shows inside each hexagon depends on that scale:
 *   full      — name and id (the id is 13 units: needs a scale ≥ 12/13)
 *   names     — the name only (14 units: a scale ≥ 12/14)
 *   overview  — no text in the hexagons (with the bottom panel open, say);
 *               a story's highlighted block and the selected one are named
 *               beside their hexagon, and every hexagon names itself on hover.
 * The map always fits the space it is given (a 1280×720 projector with the
 * bottom panel open leaves about 300px), down to MIN_SCALE, far below any
 * real screen. Marks that carry text grow as it shrinks; past a point a
 * choke point's number gives way to a plain dot (its count stays in the
 * hexagon's label and hover).
 */
const FLOOR_PX = 12.2;
const MIN_SCALE = 0.2;
/** Above this enlargement a choke badge would crowd its hexagon. */
const CHOKE_NUMBER_MAX_K = 1.8;
/** The largest a name may grow, in viewBox units, before it no longer fits a
 * hexagon and the map switches to the overview. */
const MAX_NAME_UNITS = 15.5;
type LabelMode = "full" | "names" | "overview";
function labelMode(scale: number): LabelMode {
  if (scale * 13 >= FLOOR_PX) return "full";
  if (scale * MAX_NAME_UNITS >= FLOOR_PX) return "names";
  return "overview";
}

/** The scale the viewBox is drawn at in its container ("meet"). */
function useFitScale(ref: RefObject<HTMLDivElement | null>): number {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setScale(Math.max(MIN_SCALE, Math.min(w / VIEW_W, h / VIEW_H)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}

/** Text squeezed to fit a hexagon's width. Archivo semibold at 85% width runs
 * up to about 0.52 em per character; anything longer is compressed to fit. */
function FitText({ x, y, text, max, size, weight, fill, mono }: {
  x: number;
  y: number;
  text: string;
  max: number;
  size: number;
  weight?: number;
  fill: string;
  mono?: boolean;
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
  constrained,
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
  constrained: boolean;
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
  const lines = blockLines(block.id, block.name);
  const handlers = blockHandlers(block.id, actions);
  const rogue = rogueAi ? ROGUE_AI_WORDS[rogueAi] : null;
  const label =
    `${blockName(block.id, block.name)}, ${block.id}${block.research_required ? ", research required" : ""}${rogue ? `, ${rogue}` : ""}. ` +
    `${TYPE_WORDS[block.defense_type]}, ${STATE_WORDS[state].toLowerCase()}` +
    (choke ? `, on ${choke} approaches' paths` : "") +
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
  const text = (inv: boolean) =>
    mode === "overview" ? null : (
      <g pointerEvents="none">
        {lines.map((ln, i) => (
          <FitText key={i} x={x} y={ys[i]} text={ln} max={66} size={nameSize} weight={600} fill={inv ? "var(--on-fill)" : "var(--ink)"} />
        ))}
        {withId && (
          <FitText x={x} y={y + 25} text={block.id} max={52} size={13} mono fill={inv ? "var(--on-fill-2)" : "var(--ink-2)"} />
        )}
      </g>
    );
  const badge = 16 * k;
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      data-block-id={block.id}
      className="sl5-hex cursor-pointer outline-none"
      {...handlers}
    >
      <title>{`${block.name} (${block.id})${rogue ? ` · ${rogue}` : ""} — click to advance, right-click to step back, Shift-click for details`}</title>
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
      <HexGlyph cx={x} cy={y} r={HEX_R} type={block.defense_type} state={state} dashed={constrained}>
        {text}
      </HexGlyph>
      {startNow && <Hourglass x={x - (choke ? 9 * Math.min(k, CHOKE_NUMBER_MAX_K) : 0)} y={y - 31} size={11 * Math.min(k, 1.6)} />}
      {choke > 0 && k > CHOKE_NUMBER_MAX_K && (
        <circle cx={x + (startNow ? 8 : 0)} cy={y - 31} r={4.5 * Math.min(k, 2.4)} fill="var(--signal)" stroke="var(--paper)" strokeWidth={1.5 * Math.min(k, 2.4)} />
      )}
      {choke > 0 && k <= CHOKE_NUMBER_MAX_K && (
        <g>
          <rect
            x={x + (startNow ? 2 : -badge / 2)}
            y={y - 31 - badge / 2}
            width={badge}
            height={badge}
            rx={2 * k}
            fill="var(--paper)"
            stroke="var(--signal)"
            strokeWidth={1.2 * k}
          />
          <text
            x={x + (startNow ? 2 + badge / 2 : 0)}
            y={y - 31 + 4.5 * k}
            textAnchor="middle"
            fontSize={13 * k}
            fontWeight={600}
            fill="var(--signal-ink)"
          >
            {choke}
          </text>
        </g>
      )}
      {mode !== "overview" && (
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
      )}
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
  const scale = useFitScale(ref);
  const mode = labelMode(scale);
  // Text that is not inside a hexagon grows as the map shrinks.
  const k = Math.max(1, FLOOR_PX / (13 * scale));
  const titleSize = Math.max(20, FLOOR_PX / scale);
  const nameSize = mode === "full" ? 14 : Math.max(14, FLOOR_PX / scale);
  const weightsR = Math.min(72, WEIGHTS.r * Math.max(1, k * 0.6));

  return (
    <div ref={ref} className="relative h-full w-full overflow-auto" data-label-mode={mode}>
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="h-full w-full"
        style={{ minWidth: VIEW_W * MIN_SCALE, minHeight: VIEW_H * MIN_SCALE }}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label="Defense catalogue, clustered by category around the model weights"
      >
        {/* The weights. Its label grows as the map shrinks, so the disc does
            too, up to the room between the clusters. */}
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
                {mode !== "overview" && (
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
              state={blockStates[b.id] ?? "not_started"}
              choke={model.choke.get(b.id) ?? 0}
              startNow={model.startNow.has(b.id)}
              constrained={model.score.budgetExceededIds.has(b.id) || model.score.dependencyUnmetIds.has(b.id)}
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
        {/* In the overview, the selected block and a story's highlighted ones
            are named, on top of every hexagon. */}
        {mode === "overview" &&
          model.blocks
            .filter((b) => detailId === b.id || highlightIds.includes(b.id))
            .map((b) => {
              const at = layout.pos.get(b.id);
              if (!at) return null;
              return (
                <text
                  key={`name-${b.id}`}
                  x={at.x}
                  y={at.y + HEX_R + 6 + 12 * k}
                  textAnchor="middle"
                  fontSize={13 * k}
                  fontWeight={600}
                  fill="var(--ink)"
                  stroke="var(--paper)"
                  strokeWidth={5 * k}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  pointerEvents="none"
                  data-testid="map-name-tag"
                >
                  {blockName(b.id, b.name)}
                </text>
              );
            })}
      </svg>
    </div>
  );
}
