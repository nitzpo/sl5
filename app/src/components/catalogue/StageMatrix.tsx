import type { Category } from "../../engine/types";
import { CATEGORY_NAMES, CATEGORY_ORDER, STAGE_LABELS, approachName, isOperational, vectorName } from "../../model/names";
import { MATRIX_COLUMNS, constraintFor, type MatrixColumn } from "../../model/catalogue-layout";
import { coverageLevel, coverageShareText, type CategoryCoverage } from "../../model/scoring-mode";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { BlockTile, type TileFlags } from "./BlockTile";
import { useBlockActions } from "./block-actions";
import { useCatalogueModel, type CatalogueModel, type PathMark } from "./use-catalogue";

const COLUMN_TITLES: Record<MatrixColumn, string> = {
  entry: STAGE_LABELS.entry,
  reach: STAGE_LABELS.reach,
  exfil: STAGE_LABELS.exfil,
  detect: "Detect & respond",
};
/** Two tiles across in the busy stages, one in the others. */
const SUBCOLS: Record<MatrixColumn, number> = { entry: 2, reach: 2, exfil: 1, detect: 1 };
const GRID = "grid grid-cols-[104px_minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_20px] gap-x-4";

function StageHeader({ model }: { model: CatalogueModel }) {
  return (
    <div className={`${GRID} border-b border-rule-2 pb-2.5`}>
      <div className="flex flex-col justify-end gap-0.5">
        <span className="cap">Stage →</span>
        <span className="cap">Category ↓</span>
      </div>
      {MATRIX_COLUMNS.map((col, i) => {
        const c = model.coverage.find((s) => s.stage === col)!;
        return (
          <div key={col} data-col={col} className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[15px] leading-none text-ink-3">{i + 1}</span>
              <span className="text-[15px] leading-tight font-semibold">{COLUMN_TITLES[col]}</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[13px] leading-tight" title={coverageTitle(col, c.cut)}>
              <span className={`font-medium ${c.weakest ? "text-signal-ink" : "text-ink"}`}>{c.word}</span>
              {c.weakest && <span className="text-[12px] text-signal-ink">· weakest</span>}
            </div>
            <div className="mt-0.5 truncate text-[12px] leading-tight text-ink-2">
              {c.inPlace} of {c.total} deployed
            </div>
          </div>
        );
      })}
      <div data-col="weights" />
    </div>
  );
}

function coverageTitle(col: MatrixColumn, cut: number): string {
  if (col === "detect") return "How often a failed attempt is caught and the campaign stopped";
  return `What the defenses at this stage take off the attacker's easiest option, averaged over the approaches: ${
    cut < 0.15 ? "almost nothing" : cut < 0.4 ? "a little" : cut < 0.7 ? "a good share" : "most of it"
  }`;
}

export function StageMatrix() {
  const model = useCatalogueModel();
  const actions = useBlockActions();
  const detailId = useUiStore((s) => s.detailId);
  const highlightIds = useUiStore((s) => s.highlightIds);
  const lastChange = useUiStore((s) => s.lastChange);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const coverageMode = useSimulationStore((s) => s.scoringMode === "coverage");
  const shares = coverageMode ? coverageLevel(model.score).categories : null;
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const vectorNames = new Map(vectors.map((v) => [v.id, vectorName(v.id, v.name)]));
  const oc = useSimulationStore((s) => s.adversaryOc);

  const flagsFor = (id: string): TileFlags => {
    // Drawn as built (the effective state): past the budget line or waiting
    // on a prerequisite, a block shows what is actually in place.
    const state = model.score.effectiveStates[id] ?? blockStates[id] ?? "not_started";
    const marks = model.onPath.get(id);
    return {
      state,
      path: marks
        ? marks.map((m) => ({
            step: m.step,
            kind: m.anchor.kind,
            title: stepTitle(m, oc, vectorNames.get(m.anchor.vectorId) ?? m.anchor.vectorId, isOperational(model.score.effectiveStates[id])),
          }))
        : null,
      choke: model.choke.get(id) ?? 0,
      startNow: model.startNow.has(id),
      constraint: constraintFor(model.score, blockStates, id),
      selected: detailId === id,
      highlighted: highlightIds.includes(id),
      chip: lastChange?.blockId === id ? { seq: lastChange.seq, text: lastChange.chip } : null,
      rogueAi: model.rogueAi.get(id) ?? null,
    };
  };

  return (
    <div className="relative min-w-[880px] pt-3 pb-4">
      <StageHeader model={model} />
      <div className="relative" data-matrix-body>
        {CATEGORY_ORDER.map((cat) => (
          <CategoryRow
            key={cat}
            cat={cat}
            model={model}
            flagsFor={flagsFor}
            actions={actions}
            coverage={shares?.find((c) => c.category === cat) ?? null}
          />
        ))}
        {/* The model weights: every path ends here. */}
        <div
          className="pointer-events-none absolute top-0 right-0 bottom-0 flex w-[20px] items-center justify-center rounded-[3px] bg-weights"
          aria-hidden="true"
        >
          <span className="-rotate-90 text-[12px] font-medium tracking-[0.08em] whitespace-nowrap text-on-weights">Model weights</span>
        </div>
      </div>
      <p className="mt-3 max-w-[900px] text-[12px] leading-snug text-ink-3">
        A block's column is the stage of the attack vectors it counters strongly (the stage with the most strong
        counters; partial counters break ties, then the later stage). Order inside a cell is fixed, so tiles never
        move. The numbered blocks are where OC{oc}'s easiest attack path, the one in the rail, crosses the catalogue: 1
        get in, 2 reach the weights, 3 get out. Each is the block the engine counts against that step: one that holds
        it, else the one doing the most, else (dashed) the strongest control not yet in force.
      </p>
    </div>
  );
}

/** What a step badge means, in words, for the tile's hover. */
function stepTitle(mark: PathMark, oc: number, vector: string, built: boolean): string {
  const stage = STAGE_LABELS[mark.anchor.stage].toLowerCase();
  const head = `Step ${mark.step} (${stage}) of OC${oc}'s easiest attack path, through ${approachName(mark.approach.id, mark.approach.name).toLowerCase()}: ${vector}.`;
  if (mark.anchor.kind === "holds") return `${head} This block holds that step.`;
  if (mark.anchor.kind === "working") return `${head} This block weakens that step but does not stop it.`;
  return built
    ? `${head} This block counters that step but is not in force against this attacker: a gap.`
    : `${head} Nothing built stops that step yet. This is the strongest control against it, not built: a gap.`;
}

function CategoryRow({
  cat,
  model,
  flagsFor,
  actions,
  coverage,
}: {
  cat: Category;
  model: CatalogueModel;
  flagsFor: (id: string) => TileFlags;
  actions: ReturnType<typeof useBlockActions>;
  /** The category's coverage share, shown only in coverage scoring mode. */
  coverage: CategoryCoverage | null;
}) {
  const cells = model.cells[cat];
  const all = MATRIX_COLUMNS.flatMap((c) => cells[c]);
  const today = all;
  const inPlace = today.filter((b) => isOperational(model.score.effectiveStates[b.id])).length;
  const underWay = today.filter((b) => {
    const st = model.score.effectiveStates[b.id] ?? "not_started";
    return st === "investing" || st === "implementing";
  }).length;
  return (
    <div className={`${GRID} border-b border-rule py-3`}>
      <div className="min-w-0 pr-1">
        <div className="text-[15px] leading-tight font-semibold">{CATEGORY_NAMES[cat]}</div>
        {coverage && (
          <div
            className={`mt-0.5 text-[12px] leading-snug font-semibold ${coverage.weakest ? "text-signal-ink" : "text-ink"}`}
            data-coverage-share
            title={`Control coverage: ${CATEGORY_NAMES[cat]} scores ${coverage.score.toFixed(2)} on the 1–5 scale${coverage.weakest ? ", the weakest category" : ""}`}
          >
            {coverageShareText(coverage.share)}
          </div>
        )}
        <div className="mt-0.5 text-[12px] leading-snug text-ink-2">
          {today.length} blocks
          <span className="block">{inPlace} deployed</span>
          <span className="block">{underWay} under way</span>
        </div>
      </div>
      {MATRIX_COLUMNS.map((col) => (
        <div
          key={col}
          className={`relative z-10 grid content-start gap-x-2 gap-y-[6px] ${SUBCOLS[col] === 2 ? "grid-cols-2" : "grid-cols-1"}`}
        >
          {cells[col].map((b) => (
            <BlockTile key={b.id} block={b} flags={flagsFor(b.id)} actions={actions} />
          ))}
        </div>
      ))}
      <div />
    </div>
  );
}
