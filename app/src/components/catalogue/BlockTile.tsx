import { memo } from "react";
import type { Block, BlockState } from "../../engine/types";
import { blockName, STATE_WORDS, TYPE_WORDS } from "../../model/names";
import { TILE_FILL, typeColor, typeFill } from "../marks/geometry";
import { TypeBar } from "../marks/Marks";
import { ChangeChip } from "./ChangeChip";
import { blockHandlers, type useBlockActions } from "./block-actions";
import { ROGUE_AI_WORDS, type RogueAiRole } from "../../model/rogue-ai";

export interface TileFlags {
  state: BlockState;
  /** Path line runs through it (the leading path when `lead`). */
  onPath: "lead" | "other" | null;
  choke: number;
  startNow: boolean;
  /** Not funded, or capped by a missing prerequisite. */
  constrained: "unfunded" | "capped" | null;
  selected: boolean;
  highlighted: boolean;
  chip: { seq: number; text: string | null } | null;
  /** It counters the lab's own model too (or only): said in the label and
   * the hover, not drawn, so the matrix stays quiet. */
  rogueAi: RogueAiRole;
}

/** The tile's text. Drawn twice (over the paper and over the fill) so the
 * fill's edge never cuts a word; on both it is ink, since the fill is a light
 * tint of the defense type. */
function TileFace({ block, flags }: { block: Block; flags: TileFlags }) {
  const name = blockName(block.id, block.name);
  return (
    <span className="flex h-[24px] min-w-0 items-center gap-1.5 pr-1.5 pl-1.5">
      <span className="min-w-0 flex-1 truncate text-[13px] leading-none font-medium text-on-fill [font-stretch:90%] @max-[140px]:[font-stretch:78%]">
        {name}
      </span>
      {flags.choke > 0 && (
        <span className="flex h-[16px] min-w-[16px] shrink-0 items-center justify-center rounded-[2px] border border-signal bg-paper px-[3px] text-[12px] leading-none font-semibold text-signal-ink">
          {flags.choke}
        </span>
      )}
      <span className="hidden shrink-0 font-plex text-[12px] leading-none text-ink-3 @min-[210px]:inline">{block.id}</span>
    </span>
  );
}

/**
 * One block in the stage matrix. The left bar's shape is the defense type;
 * the body fills from the bottom as the block is built. Click advances it,
 * right-click steps back, Shift-click (or the ⋯ button) opens its drawer.
 */
export const BlockTile = memo(function BlockTile({
  block,
  flags,
  actions,
}: {
  block: Block;
  flags: TileFlags;
  actions: ReturnType<typeof useBlockActions>;
}) {
  const fill = TILE_FILL[flags.state];
  const handlers = blockHandlers(block.id, actions);
  const name = blockName(block.id, block.name);
  const rogue = flags.rogueAi ? ROGUE_AI_WORDS[flags.rogueAi] : null;
  const label =
    `${name}, ${block.id}${block.research_required ? ", research required" : ""}${rogue ? `, ${rogue}` : ""}. ` +
    `${TYPE_WORDS[block.defense_type]}, ${STATE_WORDS[flags.state].toLowerCase()}` +
    (flags.constrained === "unfunded" ? ", not funded" : flags.constrained === "capped" ? ", waiting on a prerequisite" : "") +
    (flags.onPath ? ", on an easiest attack path" : "") +
    (flags.choke ? `, on ${flags.choke} approaches' paths` : "") +
    (flags.startNow ? ", long lead: start now" : "") +
    ". Enter advances, Backspace steps back, I opens details.";
  // Built blocks take their type's colour on the edge and as a tint inside.
  const built = flags.state === "deployed" || flags.state === "mature";

  return (
    <div className="group relative @container" data-block-id={block.id}>
      <button
        type="button"
        aria-label={label}
        title={`${block.name} (${block.id})${rogue ? ` · ${rogue}` : ""} — click to advance, right-click to step back, Shift-click for details`}
        className="flex h-[28px] w-full cursor-pointer items-stretch text-left"
        {...handlers}
      >
        <span className="flex w-[9px] shrink-0 items-stretch">
          <TypeBar type={block.defense_type} width={5} height={28} />
        </span>
        <span
          className={`relative min-w-0 flex-1 overflow-hidden rounded-[3px] border bg-paper ${built ? "" : "border-rule-2"} ${
            flags.constrained ? "border-dashed" : ""
          } group-hover:border-ink-2`}
          style={built ? { borderColor: typeColor(block.defense_type) } : undefined}
        >
          <TileFace block={block} flags={flags} />
          {fill > 0 && (
            <span
              aria-hidden="true"
              className="absolute -inset-px"
              style={{ background: typeFill(block.defense_type), clipPath: `inset(${((1 - fill) * 100).toFixed(1)}% 0 0 0)` }}
            >
              <span className="absolute inset-px">
                <TileFace block={block} flags={flags} />
              </span>
              {flags.state === "mature" && (
                <span
                  className="pointer-events-none absolute inset-[3px] rounded-[2px] border"
                  style={{ borderColor: typeColor(block.defense_type) }}
                />
              )}
            </span>
          )}
          {flags.startNow && (
            <span
              aria-hidden="true"
              className="absolute top-0 right-0 h-0 w-0 border-t-[9px] border-l-[9px] border-t-ink-2 border-l-transparent"
            />
          )}
          {flags.onPath && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-px border-signal ${flags.onPath === "lead" ? "border-2" : "border"}`}
            />
          )}
        </span>
      </button>
      {(flags.selected || flags.highlighted) && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[4px] rounded-[4px] border-2 ${flags.selected ? "border-ink" : "border-dashed border-ink-2"}`}
        />
      )}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => actions.open(block.id)}
        className="absolute top-[4px] right-[4px] hidden h-[18px] items-center rounded-[2px] bg-paper px-1 text-[12px] leading-none text-ink outline outline-1 outline-rule-2 group-hover:flex"
      >
        ⋯
      </button>
      {flags.chip && <ChangeChip key={flags.chip.seq} text={flags.chip.text} />}
    </div>
  );
});
