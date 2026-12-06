import { memo } from "react";
import type { Block, BlockState } from "../../engine/types";
import { blockName, chokeWords, constraintWords, STATE_WORDS, TYPE_WORDS, type BlockConstraint } from "../../model/names";
import { TILE_FILL, typeColor, typeFill } from "../marks/geometry";
import { HourglassIcon, TypeBar } from "../marks/Marks";
import { ChangeChip } from "./ChangeChip";
import { BLOCK_KEYS, blockHandlers, type useBlockActions } from "./block-actions";
import type { PathRole } from "./use-catalogue";
import { ROGUE_AI_WORDS, type RogueAiRole } from "../../model/rogue-ai";

export interface TileFlags {
  /** What is built (after the budget and prerequisite caps). */
  state: BlockState;
  /** What the reader set, when that is further than built: hatched. */
  planned: BlockState | null;
  /** How the shown attack path marks it, and that in words. */
  path: { role: PathRole; words: string } | null;
  /** Faded: a path is shown and this block is not on it. */
  dim: boolean;
  choke: number;
  startNow: boolean;
  /** Held back from the state set (not funded, or waiting on a
   * prerequisite): `state` is then what is actually built. */
  constraint: BlockConstraint | null;
  selected: boolean;
  highlighted: boolean;
  chip: { seq: number; text: string | null } | null;
  /** It counters the lab's own model too (or only): said in the label, not
   * drawn, so the matrix stays quiet. */
  rogueAi: RogueAiRole;
}

/** The tile's text. Drawn twice (over the paper and over the fill) so the
 * fill's edge never cuts a word; on both it is ink, since the fill is a light
 * tint of the defense type. */
function TileFace({ block }: { block: Block }) {
  const name = blockName(block.id, block.name);
  return (
    <span className="flex h-[24px] min-w-0 items-center gap-1.5 pr-1.5 pl-1.5">
      <span className="min-w-0 flex-1 truncate text-[13px] leading-none font-medium text-on-fill [font-stretch:90%] @max-[140px]:[font-stretch:78%]">
        {name}
      </span>
      <span className="hidden shrink-0 font-plex text-[12px] leading-none text-ink-3 @min-[210px]:inline">{block.id}</span>
    </span>
  );
}

/** The ring the shown path puts on a tile: the same four marks as the map. */
const PATH_RING: Record<PathRole, string> = {
  held: "-inset-[3px] border-[2.5px] border-ink",
  open: "-inset-[3px] border-2 border-dashed border-signal",
  weak: "-inset-[3px] border border-signal",
  slowing: "-inset-[2px] border border-ink-3",
};

/**
 * One block in the stage matrix. The left bar's colour is the defense type;
 * the body fills from the bottom as the block is built, and is hatched where
 * it is set further than built. Click opens its details beside the matrix,
 * right-click funds it one step.
 */
export const BlockTile = memo(function BlockTile({
  block,
  flags,
  actions,
  onHover,
}: {
  block: Block;
  flags: TileFlags;
  actions: ReturnType<typeof useBlockActions>;
  onHover?: (id: string | null) => void;
}) {
  const fill = TILE_FILL[flags.state];
  const want = flags.planned ? TILE_FILL[flags.planned] : 0;
  const handlers = blockHandlers(block.id, actions);
  const name = blockName(block.id, block.name);
  const rogue = flags.rogueAi ? ROGUE_AI_WORDS[flags.rogueAi] : null;
  const chokeLine = chokeWords(flags.choke);
  const waiting = flags.constraint ? constraintWords(flags.constraint) : null;
  const label =
    `${name}, ${block.id}${block.research_required ? ", research required" : ""}${rogue ? `, ${rogue}` : ""}. ` +
    `${TYPE_WORDS[block.defense_type]}, ${STATE_WORDS[flags.state].toLowerCase()}` +
    (waiting ? `. ${waiting}` : "") +
    (flags.path ? `. ${flags.path.words}` : "") +
    (chokeLine ? `. ${chokeLine}` : "") +
    (flags.startNow ? ". Long lead: start now" : "") +
    `. ${BLOCK_KEYS}`;
  // Built blocks take their type's colour on the edge and as a tint inside.
  const built = flags.state === "deployed" || flags.state === "mature";

  return (
    <div
      className="group relative select-none @container transition-opacity duration-150"
      style={flags.dim ? { opacity: 0.35 } : undefined}
      data-block-id={block.id}
      data-selected={flags.selected ? "" : undefined}
      data-path-role={flags.path?.role}
      onPointerEnter={() => onHover?.(block.id)}
      onPointerLeave={() => onHover?.(null)}
    >
      <button type="button" aria-label={label} className="flex h-[28px] w-full cursor-pointer items-stretch text-left" data-anchor="" {...handlers}>
        <span className="flex w-[9px] shrink-0 items-stretch">
          <TypeBar type={block.defense_type} width={5} height={28} />
        </span>
        <span
          className={`relative min-w-0 flex-1 overflow-hidden rounded-[3px] border bg-paper ${built ? "" : "border-rule-2"} group-hover:border-ink-2`}
          style={built ? { borderColor: typeColor(block.defense_type) } : undefined}
        >
          <TileFace block={block} />
          {want > fill && (
            <span
              aria-hidden="true"
              data-planned=""
              className="absolute inset-x-0"
              style={{
                bottom: `${(fill * 100).toFixed(1)}%`,
                height: `${((want - fill) * 100).toFixed(1)}%`,
                backgroundImage: "repeating-linear-gradient(135deg, var(--ink-3) 0 1px, transparent 1px 5px)",
              }}
            />
          )}
          {fill > 0 && (
            <span
              aria-hidden="true"
              className="absolute -inset-px"
              style={{ background: typeFill(block.defense_type), clipPath: `inset(${((1 - fill) * 100).toFixed(1)}% 0 0 0)` }}
            >
              <span className="absolute inset-px">
                <TileFace block={block} />
              </span>
              {flags.state === "mature" && (
                <span
                  className="pointer-events-none absolute inset-[3px] rounded-[2px] border"
                  style={{ borderColor: typeColor(block.defense_type) }}
                />
              )}
            </span>
          )}
          {flags.startNow && <HourglassIcon size={11} className="absolute top-[2px] right-[3px]" />}
        </span>
      </button>
      {flags.path && <span aria-hidden="true" data-ring={flags.path.role} className={`pointer-events-none absolute rounded-[4px] ${PATH_RING[flags.path.role]}`} />}
      {(flags.selected || flags.highlighted) && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[5px] rounded-[5px] border-2 ${flags.selected ? "border-ink" : "border-dashed border-ink-2"}`}
        />
      )}
      {flags.chip && <ChangeChip key={flags.chip.seq} text={flags.chip.text} />}
    </div>
  );
});
