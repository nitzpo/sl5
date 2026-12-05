import { useMemo, type KeyboardEvent, type MouseEvent } from "react";
import type { PostureScore } from "../../engine/posture";
import { useSimulationStore } from "../../store/simulation";
import { cachedScore, postureInput } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { chipText, diffScores } from "../../model/change";

/**
 * The chip a click leaves at the block, in the words of the rail's Last
 * change line (`model/change.ts`): a new level first ("Now SL3 (was SL2)"),
 * else the lowest band word that moved ("OC3 now contested"), else how the
 * bar moved ("A little closer to SL3"), else "No change" (the rail says why).
 */
export function changeChip(before: PostureScore, after: PostureScore, adversaryOc = 4): string {
  return chipText(diffScores(before, after, adversaryOc));
}

/**
 * What a block does when you use it, in both views:
 *   click (or Enter)   opens its card: what it is, what it costs, and Fund
 *                      one step / Step back / Full details;
 *   right-click        funds it one step, as in v1;
 *   Backspace          steps it back;
 *   Shift-click, or I  opens the full details.
 * A click never spends money by itself.
 */
export function useBlockActions() {
  const stepBlockState = useSimulationStore((s) => s.stepBlockState);
  const openDetail = useUiStore((s) => s.openDetail);
  const openCard = useUiStore((s) => s.openCard);
  const noteChange = useUiStore((s) => s.noteChange);
  return useMemo(
    () => ({
      step(blockId: string, direction: 1 | -1) {
        const sim = useSimulationStore.getState();
        // A story owns the posture while it plays.
        if (sim.playbackActive) return;
        const before = cachedScore(postureInput(sim));
        stepBlockState(blockId, direction);
        const after = cachedScore(postureInput(useSimulationStore.getState()));
        noteChange(blockId, changeChip(before, after, sim.adversaryOc));
      },
      open(blockId: string) {
        openDetail(blockId);
      },
      card(blockId: string | null) {
        openCard(blockId);
      },
    }),
    [stepBlockState, openDetail, openCard, noteChange]
  );
}

/** Shared pointer/keyboard handlers for a block element. */
export function blockHandlers(
  id: string,
  actions: ReturnType<typeof useBlockActions>
): {
  onClick: (e: MouseEvent) => void;
  onContextMenu: (e: MouseEvent) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onMouseDown: (e: MouseEvent) => void;
} {
  return {
    // Shift-click opens the drawer; without this it would also extend a text
    // selection across the neighbouring labels.
    onMouseDown: (e) => {
      if (e.shiftKey) e.preventDefault();
    },
    onClick: (e) => {
      if (e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) actions.open(id);
      else actions.card(id);
    },
    onContextMenu: (e) => {
      e.preventDefault();
      actions.step(id, 1);
    },
    onKeyDown: (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (e.shiftKey || e.altKey) actions.open(id);
        else actions.card(id);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        actions.step(id, -1);
      } else if (e.key === "i" || e.key === "d") {
        e.preventDefault();
        actions.open(id);
      }
    },
  };
}

/** What the keyboard does on a block, for its label. */
export const BLOCK_KEYS = "Enter opens its card, Backspace steps it back, I opens the full details.";
