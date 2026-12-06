import { useSimulationStore } from "../../store/simulation";
import { useScore } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { STATE_WORDS, blockName, firstSentence } from "../../model/names";
import { moneyRange } from "../../model/words";

/** The status line's own row under the map (so it never covers a hexagon):
 * 22px, 20px on a short window. */
const ROW =
  "flex h-[22px] shrink-0 items-center gap-1.5 overflow-hidden border-t border-rule text-[12px] leading-none whitespace-nowrap [@media(max-height:820px)]:h-[20px]";

/**
 * One fixed line at the bottom of the map area, inside its frame and above
 * the timeline strip: the block under the pointer (or with the keyboard
 * focus) by name, what it is in a line, its cost and its state. With no block
 * pointed at, how to use one. It replaces the tip that floated over the map;
 * the block's details open beside the map on a click.
 */
export function MapStatus() {
  const id = useUiStore((s) => s.hoverId ?? s.focusedId);
  const blocks = useSimulationStore((s) => s.blocks);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const score = useScore();
  const block = id ? blocks.find((b) => b.id === id) : undefined;
  if (!block) {
    return (
      <div className={`${ROW} text-ink-3`} data-testid="map-status">
        <span className="min-w-0 truncate">Point at a block to see it here. Click it for its details beside the map; right-click funds one step.</span>
      </div>
    );
  }
  const planned = blockStates[block.id] ?? "not_started";
  const built = score.effectiveStates[block.id] ?? planned;
  const cost = block.dimensions.cost.upfront_millions;
  return (
    <div className={`${ROW} text-ink-2`} data-testid="map-status" data-block={block.id}>
      <b className="shrink-0 text-[13px] font-semibold text-ink">{blockName(block.id, block.name)}</b>
      <span className="min-w-0 truncate" data-prose>
        · {firstSentence(block.description)}
      </span>
      <span className="shrink-0">
        · {moneyRange(cost.min, cost.max)} · <b className="font-semibold text-ink">{STATE_WORDS[built]}</b>
        {planned !== built && <> (set to {STATE_WORDS[planned].toLowerCase()})</>}
      </span>
    </div>
  );
}
