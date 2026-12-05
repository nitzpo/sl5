import type { AttackVector, Block, BlockState, Category, Stage } from "../engine/types";
import { STAGES } from "../engine/types";
import { DETECTION_BLOCKS } from "../engine/vector-model";
import type { ApproachResult, PostureScore } from "../engine/posture";
import { CATEGORY_ORDER, isOperational, type BlockConstraint } from "./names";
import { coverageWord, detectionWord, type CoverageWord } from "./words";

/**
 * Where each block sits in the stage matrix, and the readouts the catalogue
 * draws on top of it. Everything is derived from the data and from
 * `scorePosture`, never from a hand list.
 *
 * THE COLUMN RULE. A block's column is the stage of the vectors it counters
 * strongly: the stage with the most strong counters, ties broken by the most
 * partial counters there, remaining ties going to the later stage (closer to
 * the weights). A block with no strong counter uses its partial counters the
 * same way. The two detection blocks the engine scores at campaign level
 * (`DETECTION_BLOCKS`: security operations, deception) get their own column,
 * "Detect & respond", because that is how the engine uses them.
 */

export type MatrixColumn = Stage | "detect";
export const MATRIX_COLUMNS: readonly MatrixColumn[] = ["entry", "reach", "exfil", "detect"];

export function primaryStage(block: Block, vectorsById: Map<string, AttackVector>): Stage {
  const strong: Record<Stage, number> = { entry: 0, reach: 0, exfil: 0 };
  const partial: Record<Stage, number> = { entry: 0, reach: 0, exfil: 0 };
  for (const c of block.counters ?? []) {
    const v = vectorsById.get(c.vector_id);
    if (!v) continue;
    (c.strength === "strong" ? strong : partial)[v.stage]++;
  }
  let best: Stage = "entry";
  for (const s of STAGES) {
    const a = strong[s] * 1000 + partial[s];
    const b = strong[best] * 1000 + partial[best];
    if (a >= b) best = s; // ">=": ties go to the later stage
  }
  return best;
}

export function blockColumn(block: Block, vectorsById: Map<string, AttackVector>): MatrixColumn {
  if (DETECTION_BLOCKS[block.id] !== undefined) return "detect";
  return primaryStage(block, vectorsById);
}

/** Natural order on ids: prefix, then number ("HW-2" before "HW-10"). */
export function compareIds(a: string, b: string): number {
  const [pa, na] = a.split("-");
  const [pb, nb] = b.split("-");
  return pa.localeCompare(pb) || Number(na) - Number(nb);
}

/** A fixed order inside every cell, so tiles never move when the posture
 * changes: by id. */
export function cellOrder(a: Block, b: Block): number {
  return compareIds(a.id, b.id);
}

export type MatrixCells = Record<Category, Record<MatrixColumn, Block[]>>;

export function matrixCells(blocks: Block[], vectorsById: Map<string, AttackVector>): MatrixCells {
  const cells = {} as MatrixCells;
  for (const cat of CATEGORY_ORDER) cells[cat] = { entry: [], reach: [], exfil: [], detect: [] };
  for (const b of blocks) cells[b.category]?.[blockColumn(b, vectorsById)].push(b);
  for (const cat of CATEGORY_ORDER) for (const col of MATRIX_COLUMNS) cells[cat][col].sort(cellOrder);
  return cells;
}

// ---------------------------------------------------------------------------
// Readouts drawn on the catalogue
// ---------------------------------------------------------------------------

/** The approaches that count toward the SL: the human ones at the adversary
 * tier (only while active) and the lab's own model. */
export function headlineApproaches(score: PostureScore): ApproachResult[] {
  return score.approaches.filter((a) => a.active);
}

/** The leading approach and any close behind it (within a fifth of its
 * success), at most `max`. These get the thick line. Human attackers only:
 * the SL measures them, and the lab's own model is on the rogue-AI meter
 * (its line shows when traced, or with every approach on). */
export function leadingApproaches(score: PostureScore, max = 2): ApproachResult[] {
  const sorted = headlineApproaches(score)
    .filter((a) => a.adversary === "human")
    .sort((a, b) => b.p - a.p);
  if (sorted.length === 0) return [];
  const top = sorted[0].p;
  return sorted.filter((a, i) => i === 0 || a.p >= 0.8 * top).slice(0, max);
}

export interface StageCoverage {
  stage: MatrixColumn;
  /** Share of the attacker's best option at this stage the defenses remove,
   * averaged over the approaches' easiest paths. Detect: the chance q. */
  cut: number;
  word: CoverageWord | string;
  weakest: boolean;
  /** Blocks in this column, and how many are operational. */
  total: number;
  inPlace: number;
}

/**
 * Each stage header's word. For a stage, every active approach whose easiest
 * path uses a vector there contributes 1 − p/baseP: how much of that vector
 * the defenses on it remove. The weakest stage is the one with the least.
 */
export function stageCoverage(
  score: PostureScore,
  cells: MatrixCells,
  effectiveStates: Record<string, BlockState>
): StageCoverage[] {
  const out: StageCoverage[] = [];
  const counts = (col: MatrixColumn) => {
    const ids = CATEGORY_ORDER.flatMap((c) => cells[c][col]).filter((b) => score.catalogue.includes(b));
    return { total: ids.length, inPlace: ids.filter((b) => isOperational(effectiveStates[b.id])).length };
  };
  for (const stage of STAGES) {
    const cuts: number[] = [];
    for (const a of headlineApproaches(score)) {
      for (const step of a.path) {
        if (step.stage !== stage || step.baseP <= 0) continue;
        cuts.push(1 - step.p / step.baseP);
      }
    }
    const cut = cuts.length ? cuts.reduce((s, x) => s + x, 0) / cuts.length : 1;
    out.push({ stage, cut, word: coverageWord(cut), weakest: false, ...counts(stage) });
  }
  const weakest = out.reduce((m, s) => (s.cut < m.cut ? s : m), out[0]);
  weakest.weakest = true;
  out.push({ stage: "detect", cut: score.detection.q, word: detectionWord(score.detection.q), weakest: false, ...counts("detect") });
  return out;
}

/** How many headline approaches' easiest paths run through a vector this
 * block counters. Three or more makes it a choke point. */
export function chokeCount(score: PostureScore, blockId: string): number {
  const headline = new Set(headlineApproaches(score).map((a) => a.id));
  return (score.blockRelevance[blockId]?.binding ?? []).filter((id) => headline.has(id)).length;
}
export const CHOKE_MIN = 3;

/** Whether a block is held back from the state you set: past the budget line
 * or waiting on a block it needs. The catalogue then draws what is actually
 * built (`effectiveStates`) and says why. */
export function constraintFor(
  score: PostureScore,
  planned: Record<string, BlockState>,
  id: string
): BlockConstraint | null {
  const p = planned[id] ?? "not_started";
  if (score.budgetExceededIds.has(id)) return { kind: "unfunded", planned: p, requires: [] };
  if (score.dependencyUnmetIds.has(id)) return { kind: "capped", planned: p, requires: score.dependencyUnmetRequires.get(id) ?? [] };
  return null;
}

/**
 * The one attack path the screen shows, for the selected adversary tier: the
 * approach a story beat pinned (if it is open at this tier), else the human
 * approach with the highest campaign success. The rail's "what still gets
 * through" and the path drawn on the Map and By stage both read this, so the
 * screen never shows two different paths.
 */
export function shownApproach(score: PostureScore, focus: string | null): ApproachResult | null {
  const active = headlineApproaches(score);
  const focused = focus ? active.find((a) => a.id === focus) : undefined;
  if (focused) return focused;
  return leadingApproaches(score, 1)[0] ?? null;
}

/** How a step of an attack path is marked on the catalogue, from the
 * defender's side: what stops it, or what would. */
export type StepMarkKind =
  /** A strong counter is built: it holds the step (a solid ink ring). */
  | "held"
  /** No strong counter is built; the best one not built yet would hold it
   * (a dashed red ring: build this to close the step). */
  | "open"
  /** No block in the catalogue counters the step strongly; the one in force
   * doing the most gets a thin ring. */
  | "weak"
  /** Nothing counters it at all: no ring. */
  | "bare";

export interface StepMark {
  stage: Stage;
  vectorId: string;
  /** p / baseP: the share of this step the defenses let past. */
  pass: number;
  kind: StepMarkKind;
  /** The block that carries the step's ring, or null (nothing counters it). */
  markId: string | null;
  /** Built strong counters, best first. */
  held: string[];
  /** Strong counters not built yet, the one to build first first. */
  fix: string[];
  /** Blocks in force against the step (the engine applies them), the one
   * doing the most first. They get a lighter mark. */
  slowing: string[];
}

const STATE_RANK: Record<BlockState, number> = { not_started: 0, investing: 1, implementing: 2, deployed: 3, mature: 4 };

/**
 * For each step of an approach's easiest path, the block that carries its
 * mark. The rule points at what a defender can do:
 *   held — a strong counter is built: it holds the step;
 *   open — otherwise the strong counter that would hold it if built (the one
 *          furthest along, then by id);
 *   weak — no strong counter exists in the catalogue: the block in force
 *          doing the most;
 *   bare — nothing counters it.
 * A counter in the step's own column (By stage) is preferred whenever one
 * would do, so the mark sits where the map's stage rows say it acts.
 */
export function stepMarks(
  approach: ApproachResult,
  catalogue: Block[],
  effectiveStates: Record<string, BlockState>,
  columnOf: (b: Block) => MatrixColumn
): StepMark[] {
  return approach.path.map((step) => {
    const inForce = new Map(step.counters.map((c) => [c.blockId, c.effect]));
    const effect = (id: string) => inForce.get(id) ?? 0;
    const all = catalogue.flatMap((b) => {
      const link = b.counters.find((c) => c.vector_id === step.vectorId);
      if (!link) return [];
      const state = effectiveStates[b.id] ?? "not_started";
      return [{ id: b.id, strong: link.strength === "strong", state, same: columnOf(b) === step.stage }];
    });
    const strong = all.filter((x) => x.strong);
    const held = strong
      .filter((x) => isOperational(x.state))
      .sort((a, b) => Number(b.same) - Number(a.same) || effect(b.id) - effect(a.id) || compareIds(a.id, b.id));
    const fix = strong
      .filter((x) => !isOperational(x.state))
      .sort((a, b) => Number(b.same) - Number(a.same) || STATE_RANK[b.state] - STATE_RANK[a.state] || compareIds(a.id, b.id));
    const slowing = all
      .filter((x) => inForce.has(x.id))
      .sort((a, b) => effect(b.id) - effect(a.id) || compareIds(a.id, b.id));
    let kind: StepMarkKind = "bare";
    let markId: string | null = null;
    if (held.length) {
      kind = "held";
      markId = held[0].id;
    } else if (fix.length) {
      kind = "open";
      markId = fix[0].id;
    } else if (slowing.length) {
      kind = "weak";
      markId = [...slowing].sort((a, b) => Number(b.same) - Number(a.same))[0].id;
    }
    return {
      stage: step.stage,
      vectorId: step.vectorId,
      pass: step.baseP > 0 ? step.p / step.baseP : 1,
      kind,
      markId,
      held: held.map((x) => x.id),
      fix: fix.map((x) => x.id),
      slowing: slowing.map((x) => x.id),
    };
  });
}

/** What a block does for one step of a path through it. */
export type StepRole = "holds it" | "would hold it" | "slows it" | "would slow it";

export interface PathThrough {
  approach: ApproachResult;
  roles: { stage: Stage; vectorId: string; role: StepRole }[];
}

/**
 * The ways in (active approaches at the adversary tier) whose easiest path
 * runs through a vector this block counters, and its part in each, the most
 * successful approach first. The map traces these when a block is hovered.
 */
export function pathsThrough(score: PostureScore, block: Block): PathThrough[] {
  const binding = new Set(score.blockRelevance[block.id]?.binding ?? []);
  const built = isOperational(score.effectiveStates[block.id]);
  const out: PathThrough[] = [];
  for (const a of headlineApproaches(score)) {
    if (!binding.has(a.id)) continue;
    const roles: PathThrough["roles"] = [];
    for (const st of a.path) {
      const link = block.counters.find((c) => c.vector_id === st.vectorId);
      if (!link) continue;
      const inForce = st.counters.some((c) => c.blockId === block.id);
      const role: StepRole = link.strength === "strong" ? (built ? "holds it" : "would hold it") : inForce ? "slows it" : "would slow it";
      roles.push({ stage: st.stage, vectorId: st.vectorId, role });
    }
    if (roles.length) out.push({ approach: a, roles });
  }
  return out.sort((x, y) => y.approach.p - x.approach.p);
}
