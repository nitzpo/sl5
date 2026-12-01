import { useCallback, useEffect, useRef, useState } from "react";
import type { Category } from "../../engine/types";
import { CATEGORY_NAMES, CATEGORY_ORDER, STAGE_LABELS, isOperational } from "../../model/names";
import { MATRIX_COLUMNS, constraintFor, type MatrixColumn } from "../../model/catalogue-layout";
import { coverageLevel, coverageShareText, type CategoryCoverage } from "../../model/scoring-mode";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { BlockTile, type TileFlags } from "./BlockTile";
import { BlockCard, HoverTip, TIP_DELAY_MS } from "./BlockCard";
import { useBlockActions } from "./block-actions";
import { pathRoleWords, useCatalogueModel, type CatalogueModel } from "./use-catalogue";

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
      {MATRIX_COLUMNS.map((col) => {
        const c = model.coverage.find((s) => s.stage === col)!;
        return (
          <div key={col} data-col={col} className="min-w-0">
            <div className="flex items-baseline gap-1.5">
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
  const cardId = useUiStore((s) => s.cardId);
  const openCard = useUiStore((s) => s.openCard);
  const highlightIds = useUiStore((s) => s.highlightIds);
  const lastChange = useUiStore((s) => s.lastChange);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const coverageMode = useSimulationStore((s) => s.scoringMode === "coverage");
  const shares = coverageMode ? coverageLevel(model.score).categories : null;
  const root = useRef<HTMLDivElement>(null);
  const [tipId, setTipId] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const onHover = useCallback((id: string | null) => {
    window.clearTimeout(timer.current);
    if (!id) setTipId(null);
    else timer.current = window.setTimeout(() => setTipId(id), TIP_DELAY_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flagsFor = (id: string): TileFlags => {
    // Drawn as built (the effective state): past the budget line or waiting
    // on a prerequisite, a block shows what is actually in place, and the
    // rest of what you set is hatched.
    const state = model.score.effectiveStates[id] ?? blockStates[id] ?? "not_started";
    const constraint = constraintFor(model.score, blockStates, id);
    const mark = model.onPath.get(id);
    return {
      state,
      planned: constraint ? (blockStates[id] ?? "not_started") : null,
      path: mark ? { role: mark.role, words: pathRoleWords(mark.role, mark.steps) } : null,
      dim: !!model.path && !mark && cardId !== id,
      choke: model.choke.get(id) ?? 0,
      startNow: model.startNow.has(id),
      constraint,
      selected: detailId === id || cardId === id,
      highlighted: highlightIds.includes(id),
      chip: lastChange?.blockId === id ? { seq: lastChange.seq, text: lastChange.chip } : null,
      rogueAi: model.rogueAi.get(id) ?? null,
    };
  };

  return (
    <div
      ref={root}
      className="relative min-w-[880px] pt-3 pb-4"
      data-path-shown={model.path ? model.path.approach.id : undefined}
      onClick={(e) => {
        if (!(e.target as Element).closest?.("[data-block-id], [data-testid='block-card']")) openCard(null);
      }}
    >
      <StageHeader model={model} />
      <div className="relative" data-matrix-body>
        {CATEGORY_ORDER.map((cat) => (
          <CategoryRow
            key={cat}
            cat={cat}
            model={model}
            flagsFor={flagsFor}
            actions={actions}
            onHover={onHover}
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
        move. With the easiest attack path shown, each step is marked on the block a defender would act on: the one
        that stops it (solid), else the one that would stop it if built (dashed red), else, when nothing stops it
        outright, the one doing the most (thin red). Blocks already slowing a step get a light grey mark.
      </p>
      <HoverTip id={tipId} container={root} />
      <BlockCard container={root} />
    </div>
  );
}

function CategoryRow({
  cat,
  model,
  flagsFor,
  actions,
  onHover,
  coverage,
}: {
  cat: Category;
  model: CatalogueModel;
  flagsFor: (id: string) => TileFlags;
  actions: ReturnType<typeof useBlockActions>;
  onHover: (id: string | null) => void;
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
            <BlockTile key={b.id} block={b} flags={flagsFor(b.id)} actions={actions} onHover={onHover} />
          ))}
        </div>
      ))}
      <div />
    </div>
  );
}
