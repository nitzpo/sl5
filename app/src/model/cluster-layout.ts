import type { Block, Category, Stage } from "../engine/types";
import { compareIds, type MatrixColumn } from "./catalogue-layout";

/**
 * The map: each category a honeycomb, three above the model weights and
 * three below, in the same six places as before. Inside each cluster the rows
 * run from the outer edge of the map toward the weights, by the stage the
 * block acts at (its By stage column):
 *
 *     get in               ← the map's edge
 *     reach the weights
 *     get them out         ← next to the weights
 *
 * so the closer a block sits to the weights, the later in an attack it acts.
 * The rows line up across the three clusters of a half, so the stages read as
 * three bands mirrored about the weights. The two detection blocks (security
 * operations, deception), which the engine scores at every stage, sit at the
 * end of their cluster's reach rows.
 *
 * Positions come from the catalogue alone (never the posture, the tier or the
 * path toggle), and inside a stage the order is by id, so nothing moves when
 * you click. The viewBox is fixed for a given catalogue; the view scales it
 * to fit.
 */

/** Layout radius (spacing) and drawn radius of a hexagon. */
export const HEX_LAYOUT_R = 46;
export const HEX_R = 42;
const COL_STEP = Math.sqrt(3) * HEX_LAYOUT_R;
const ROW_STEP = 1.5 * HEX_LAYOUT_R;

/** Room on the left for the stage words, and the clusters' width. */
export const MARGIN_L = 34;
const CLUSTERS_W = 1140;
/** Room above the top clusters and below the bottom ones for their names,
 * with a line between a name and the rows for a path's approach name, where
 * the path enters the map. */
const LABEL_H = 64;
const LABEL_GAP = 50;
/** The weights' disc and the hairline ring around it. */
export const WEIGHTS_R = 58;
const WEIGHTS_RING = 12;
/** From the weights' centre to the nearest row: the disc, its ring, and a
 * little air before the hexagons. */
const BAND = HEX_R + 14 + WEIGHTS_R + WEIGHTS_RING;

const TOP: readonly Category[] = ["ai_specific", "network", "machine"];
const BOTTOM: readonly Category[] = ["supply_chain", "personnel", "physical"];
const CENTERS = [MARGIN_L + 190, MARGIN_L + 570, MARGIN_L + 950];

/** Columns per cluster: 3 or 4, whichever leaves fewer empty places (ties
 * go wide), and never more than four rows. */
export function clusterColumns(n: number): number {
  if (n <= 4) return Math.max(1, n);
  let best = 4;
  let bestEmpty = Infinity;
  for (const c of [3, 4]) {
    const rows = Math.ceil(n / c);
    if (rows > 4) continue;
    const empty = rows * c - n;
    if (empty < bestEmpty || (empty === bestEmpty && c > best)) {
      best = c;
      bestEmpty = empty;
    }
  }
  return best;
}

export interface StageBand {
  stage: Stage;
  half: "top" | "bottom";
  /** The band's extent in viewBox units (a row's height around its rows). */
  y1: number;
  y2: number;
}

export interface ClusterLayout {
  pos: Map<string, { x: number; y: number }>;
  clusters: Array<{ category: Category; x0: number; labelY: number; count: number }>;
  /** The stage bands, outside → in for the top half and in → out below. */
  bands: StageBand[];
  weights: { x: number; y: number; r: number; ring: number };
  view: { w: number; h: number };
  /** Where a path enters or leaves the map: just past the outermost rows. */
  edge: { top: number; bottom: number };
}

export function clusterLayout(blocks: Block[], columnOf: (b: Block) => MatrixColumn): ClusterLayout {
  const cols = new Map<Category, number>();
  for (const c of [...TOP, ...BOTTOM]) cols.set(c, clusterColumns(blocks.filter((b) => b.category === c).length));
  // A stage's members in a category; detection blocks count as reach and go
  // last in it.
  const group = (cat: Category, stage: Stage) =>
    blocks
      .filter((b) => b.category === cat && (columnOf(b) === stage || (stage === "reach" && columnOf(b) === "detect")))
      .sort((a, b) => Number(columnOf(a) === "detect") - Number(columnOf(b) === "detect") || compareIds(a.id, b.id));
  const rowsFor = (cats: readonly Category[], stage: Stage) =>
    Math.max(1, ...cats.map((c) => Math.ceil(group(c, stage).length / cols.get(c)!)));
  // Rows, outside → in, for the top half; the bottom mirrors it (in → out).
  const topStripes = (["entry", "reach", "exfil"] as const).map((s) => ({ stage: s, rows: rowsFor(TOP, s) }));
  const botStripes = (["exfil", "reach", "entry"] as const).map((s) => ({ stage: s, rows: rowsFor(BOTTOM, s) }));
  const topRows = topStripes.reduce((n, s) => n + s.rows, 0);
  const botRows = botStripes.reduce((n, s) => n + s.rows, 0);
  const y0 = LABEL_H + HEX_R; // the first (outermost) top row
  const W = { x: CENTERS[1], y: y0 + (topRows - 1) * ROW_STEP + BAND, r: WEIGHTS_R, ring: WEIGHTS_RING };
  const yb0 = W.y + BAND; // the first bottom row, next to the weights
  const pos = new Map<string, { x: number; y: number }>();
  const bands: StageBand[] = [];

  const place = (cats: readonly Category[], stripes: { stage: Stage; rows: number }[], yStart: number, half: "top" | "bottom") => {
    let row = 0;
    for (const s of stripes) {
      const rowYs = Array.from({ length: s.rows }, (_, i) => yStart + (row + i) * ROW_STEP);
      bands.push({ stage: s.stage, half, y1: rowYs[0] - ROW_STEP / 2, y2: rowYs[rowYs.length - 1] + ROW_STEP / 2 });
      cats.forEach((cat, ci) => {
        const n = cols.get(cat)!;
        const members = group(cat, s.stage);
        const x0 = CENTERS[ci] - (n * COL_STEP + COL_STEP / 2) / 2;
        // Fill the rows nearest the weights first, so a cluster has no holes
        // inside it; a short stage leaves the outer edge ragged.
        const innerFirst = Array.from({ length: s.rows }, (_, i) => (half === "top" ? s.rows - 1 - i : i));
        members.forEach((b, i) => {
          const line = Math.floor(i / n);
          const r = innerFirst[line];
          const inRow = Math.min(n, members.length - line * n);
          // A partial row is centred by whole steps, so it keeps the
          // honeycomb's alternating offset.
          const pad = Math.floor((n - inRow) / 2) * COL_STEP;
          const offset = (row + r) % 2 === 1 ? COL_STEP / 2 : 0;
          pos.set(b.id, { x: x0 + COL_STEP / 2 + (i % n) * COL_STEP + offset + pad, y: rowYs[r] });
        });
      });
      row += s.rows;
    }
  };
  place(TOP, topStripes, y0, "top");
  place(BOTTOM, botStripes, yb0, "bottom");

  const lastBottomY = yb0 + (botRows - 1) * ROW_STEP;
  const labelX = (cat: Category, i: number) => {
    const n = cols.get(cat)!;
    return CENTERS[i] - (n * COL_STEP + COL_STEP / 2) / 2 + COL_STEP / 2 - HEX_R;
  };
  const clusters: ClusterLayout["clusters"] = [
    ...TOP.map((c, i) => ({ category: c, x0: labelX(c, i), labelY: y0 - HEX_R - LABEL_GAP + 18, count: blocks.filter((b) => b.category === c).length })),
    ...BOTTOM.map((c, i) => ({ category: c, x0: labelX(c, i), labelY: lastBottomY + HEX_R + LABEL_GAP, count: blocks.filter((b) => b.category === c).length })),
  ];
  return {
    pos,
    clusters,
    bands,
    weights: W,
    view: { w: MARGIN_L + CLUSTERS_W, h: lastBottomY + HEX_R + LABEL_H },
    edge: { top: y0 - HEX_R - 10, bottom: lastBottomY + HEX_R + 10 },
  };
}
