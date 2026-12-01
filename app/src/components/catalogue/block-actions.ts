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

/** Click advances a block, right-click steps it back, a modifier-click or
 * the detail button opens its drawer. One implementation for both views. */
export function useBlockActions() {
  const stepBlockState = useSimulationStore((s) => s.stepBlockState);
  const openDetail = useUiStore((s) => s.openDetail);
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
    }),
    [stepBlockState, openDetail, noteChange]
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
      else actions.step(id, 1);
    },
    onContextMenu: (e) => {
      e.preventDefault();
      actions.step(id, -1);
    },
    onKeyDown: (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (e.shiftKey || e.altKey) actions.open(id);
        else actions.step(id, 1);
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
