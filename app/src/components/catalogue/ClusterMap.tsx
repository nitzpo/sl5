import { useMemo } from "react";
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
}) {
  const lines = blockLines(block.id, block.name);
  const handlers = blockHandlers(block.id, actions);
  const rogue = rogueAi ? ROGUE_AI_WORDS[rogueAi] : null;
  const label =
    `${blockName(block.id, block.name)}, ${block.id}${block.research_required ? ", research required" : ""}${rogue ? `, ${rogue}` : ""}. ` +
    `${TYPE_WORDS[block.defense_type]}, ${STATE_WORDS[state].toLowerCase()}` +
    (choke ? `, on ${choke} approaches' paths` : "") +
    ". Enter advances, Backspace steps back, I opens details.";
  const ys = lines.length === 2 ? [y - 9, y + 7] : [y];
  const text = (inv: boolean) => (
    <g pointerEvents="none">
      {lines.map((ln, i) => (
        <FitText key={i} x={x} y={ys[i]} text={ln} max={64} size={14} weight={650} fill={inv ? "var(--on-ink)" : "var(--ink)"} />
      ))}
      <FitText
        x={x}
        y={y + 25}
        text={block.id}
        max={52}
        size={13}
        mono
        fill={inv ? "var(--on-ink-2)" : "var(--ink-2)"}
      />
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
      <title>{`${block.name} (${block.id})${rogue ? ` · ${rogue}` : ""} — click to advance, right-click to step back, Shift-click for details`}</title>
      {(selected || highlighted) && (
        <path
          d={hexRing(x, y, HEX_R + 8)}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2}
          strokeDasharray={selected ? undefined : "4 3"}
        />
      )}
      <path className="sl5-focus" d={hexRing(x, y, HEX_R + 8)} fill="none" stroke="transparent" strokeWidth={2} />
      <HexGlyph cx={x} cy={y} r={HEX_R} type={block.defense_type} state={state} dashed={constrained}>
        {text}
      </HexGlyph>
      {startNow && <Hourglass x={x - (choke ? 9 : 0)} y={y - 28} size={11} />}
      {choke > 0 && (
        <g>
          <rect
            x={x + (startNow ? 2 : -8)}
            y={y - 36}
            width={16}
            height={16}
            fill={isOperational(state) ? "var(--ink)" : "var(--paper)"}
            stroke="var(--signal)"
            strokeWidth={1.4}
          />
          <text
            x={x + (startNow ? 10 : 0)}
            y={y - 23.5}
            textAnchor="middle"
            fontSize={13}
            fontWeight={700}
            className="font-plex"
            fill={isOperational(state) ? "var(--on-ink)" : "var(--signal-ink)"}
          >
            {choke}
          </text>
        </g>
      )}
      <g
        className="sl5-more"
        onClick={(e) => {
          e.stopPropagation();
          actions.open(block.id);
        }}
      >
        <circle cx={x + HEX_R * 0.78} cy={y - HEX_R * 0.62} r={10} fill="var(--paper)" stroke="var(--ink)" />
        <text x={x + HEX_R * 0.78} y={y - HEX_R * 0.62 + 4} textAnchor="middle" fontSize={13} fill="var(--ink)">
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

  return (
    <div className="relative h-full w-full overflow-auto">
      {/* Scales to fit, but never below 0.92 of its size: the labels are 13–14
          units, so they never render under 12px. Smaller screens scroll. */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="h-full min-h-[773px] w-full min-w-[1049px]"
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label="Defense catalogue, clustered by category around the model weights"
      >
        {/* The weights. */}
        <circle cx={WEIGHTS.x} cy={WEIGHTS.y} r={WEIGHTS.r + 24} fill="none" stroke="var(--rule)" />
        <circle cx={WEIGHTS.x} cy={WEIGHTS.y} r={WEIGHTS.r} fill="var(--ink)" />
        <text x={WEIGHTS.x} y={WEIGHTS.y - 6} textAnchor="middle" fontSize={13} fontWeight={600} letterSpacing="0.14em" className="font-plex" fill="var(--paper)">
          MODEL
        </text>
        <text x={WEIGHTS.x} y={WEIGHTS.y + 11} textAnchor="middle" fontSize={13} fontWeight={600} letterSpacing="0.14em" className="font-plex" fill="var(--paper)">
          WEIGHTS
        </text>
        {layout.clusters.map((c) => {
          const members = model.blocks.filter((b) => b.category === c.category);
          const today = members;
          const inPlace = today.filter((b) => isOperational(model.score.effectiveStates[b.id])).length;
          return (
            <g key={c.category}>
              <text x={c.x0} y={c.labelY} fontSize={20} fontWeight={750} fill="var(--ink)">
                {CATEGORY_NAMES[c.category]}
                <tspan dx={10} fontSize={13} fontWeight={400} fill="var(--ink-2)">
                  {today.length} blocks · {inPlace} deployed
                </tspan>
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
            />
          );
        })}
      </svg>
    </div>
  );
}
