import { useMemo } from "react";
import type { ApproachResult, PostureScore } from "../../engine/posture";
import type { Block } from "../../engine/types";
import { useSimulationStore } from "../../store/simulation";
import { useScore } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import {
  CHOKE_MIN,
  blockColumn,
  chokeCount,
  matrixCells,
  shownApproach,
  stageCoverage,
  stepMarks,
  type MatrixColumn,
  type StepMark,
} from "../../model/catalogue-layout";
import { buildPaceOf, computeDecisionWindows } from "../../utils/decision-windows";
import { STAGE_LABELS } from "../../model/names";
import { ownModelVectorIds, rogueAiRole, type RogueAiRole } from "../../model/rogue-ai";

/** The one path on screen: the rail's, for the header's tier. */
export interface DrawnPath {
  approach: ApproachResult;
  marks: StepMark[];
}

/**
 * How a block is marked on the shown path. One mark per step, on the block a
 * defender would act on (`stepMarks`): it holds the step (held), it would
 * hold it if built (open), or nothing holds the step outright and it does the
 * most (weak). Blocks already slowing a step get a lighter mark (slowing).
 */
export type PathRole = "held" | "open" | "weak" | "slowing";
export interface PathMark {
  role: PathRole;
  /** The steps this block is marked for (its role's steps). */
  steps: StepMark[];
}

export interface CatalogueModel {
  score: PostureScore;
  /** The blocks on show: the whole catalogue. */
  blocks: Block[];
  cells: ReturnType<typeof matrixCells>;
  columnOf: (b: Block) => MatrixColumn;
  coverage: ReturnType<typeof stageCoverage>;
  /** The path on screen (the rail's), when it is shown: the toggle is on or
   * an approach is pinned. */
  path: DrawnPath | null;
  /** Block id → how the shown path marks it. */
  onPath: Map<string, PathMark>;
  /** Block id → choke count (only ≥ CHOKE_MIN). */
  choke: Map<string, number>;
  startNow: Set<string>;
  /** Block id → how it bears on rogue AI (absent: not at all), from its links. */
  rogueAi: Map<string, Exclude<RogueAiRole, null>>;
}

export function useCatalogueModel(): CatalogueModel {
  const score = useScore();
  const allBlocks = useSimulationStore((s) => s.blocks);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const approaches = useSimulationStore((s) => s.threatModel.approaches);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const year = useSimulationStore((s) => s.year);
  const buildPace = useSimulationStore((s) => buildPaceOf(s.sliders));
  const govCooperation = useSimulationStore((s) => s.sliders.gov_cooperation);
  const focus = useUiStore((s) => s.focusApproach);
  const showPath = useUiStore((s) => s.showPath || s.focusApproach !== null);

  const layout = useMemo(() => {
    const vectorsById = new Map(vectors.map((v) => [v.id, v]));
    const columns = new Map(allBlocks.map((b) => [b.id, blockColumn(b, vectorsById)]));
    const columnOf = (b: Block) => columns.get(b.id) ?? "entry";
    const blocks = allBlocks;
    const own = ownModelVectorIds(approaches);
    const rogueAi = new Map<string, Exclude<RogueAiRole, null>>();
    for (const b of blocks) {
      const role = rogueAiRole(b, own);
      if (role) rogueAi.set(b.id, role);
    }
    return { blocks, columnOf, cells: matrixCells(blocks, vectorsById), rogueAi };
  }, [allBlocks, vectors, approaches]);

  const derived = useMemo(() => {
    const { cells, columnOf } = layout;
    const coverage = stageCoverage(score, cells, score.effectiveStates);
    // One path: the one the rail describes, at the selected tier, on request.
    const shown = showPath ? shownApproach(score, focus) : null;
    const path: DrawnPath | null = shown ? { approach: shown, marks: stepMarks(shown, score.catalogue, score.effectiveStates, columnOf) } : null;
    const onPath = new Map<string, PathMark>();
    if (path) {
      for (const m of path.marks) {
        if (!m.markId) continue;
        const prev = onPath.get(m.markId);
        // A block marked for two steps keeps the stronger reading: held, then open.
        const role = prev && prev.role !== "slowing" && rank(prev.role) <= rank(m.kind as PathRole) ? prev.role : (m.kind as PathRole);
        onPath.set(m.markId, { role, steps: [...(prev?.steps ?? []), m] });
      }
      for (const m of path.marks) {
        for (const id of m.slowing) {
          const prev = onPath.get(id);
          if (prev && prev.role !== "slowing") continue;
          onPath.set(id, { role: "slowing", steps: [...(prev?.steps ?? []), m] });
        }
      }
    }
    const choke = new Map<string, number>();
    for (const b of score.catalogue) {
      const n = chokeCount(score, b.id);
      if (n >= CHOKE_MIN) choke.set(b.id, n);
    }
    return { coverage, path, onPath, choke };
  }, [score, layout, focus, showPath]);

  const startNow = useMemo(() => {
    const windows = computeDecisionWindows(layout.blocks, blockStates, year, { buildPace, govCooperation });
    return new Set(windows.filter((w) => w.urgency !== "upcoming").map((w) => w.block.id));
  }, [layout.blocks, blockStates, year, buildPace, govCooperation]);

  return { score, ...layout, ...derived, startNow };
}

const ROLE_RANK: Record<PathRole, number> = { held: 0, open: 1, weak: 2, slowing: 3 };
function rank(role: PathRole): number {
  return ROLE_RANK[role];
}

/** A path mark on a block, in words, for its label. */
export function pathRoleWords(role: PathRole, steps: StepMark[]): string {
  const stages = [...new Set(steps.map((s) => STAGE_LABELS[s.stage].toLowerCase()))].join(" and ");
  const what = `the ${stages} step${steps.length > 1 ? "s" : ""} of the easiest attack path`;
  if (role === "held") return `It stops ${what}`;
  if (role === "open") return `Built, it would stop ${what}`;
  if (role === "weak") return `Nothing stops ${what} outright; this does the most against it`;
  return `It slows ${what}`;
}
