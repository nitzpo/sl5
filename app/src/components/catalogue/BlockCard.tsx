import { useEffect, useMemo, type RefObject } from "react";
import type { Block, BlockState } from "../../engine/types";
import type { PostureScore } from "../../engine/posture";
import { applyBudgetConstraint } from "../../engine/budget";
import { isAtOrBelowBaseline } from "../../engine/baseline";
import { useSimulationStore, STATE_CYCLE } from "../../store/simulation";
import { useScore } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { blockColumn, constraintFor } from "../../model/catalogue-layout";
import {
  CATEGORY_NAMES,
  STAGE_LABELS,
  STATE_WORDS,
  TYPE_NOTES,
  TYPE_WORDS,
  approachName,
  blockName,
  constraintWords,
  firstSentence,
  isOperational,
} from "../../model/names";
import { leadTime, moneyRange } from "../../model/words";
import { typeColor } from "../marks/geometry";
import { useBlockActions } from "./block-actions";
import { placeBeside, useAnchorRect, useBoxSize } from "./use-anchor";

/** The state one step on, or back (clamped, as the store steps). */
function stepped(state: BlockState, direction: 1 | -1): BlockState {
  const i = STATE_CYCLE.indexOf(state);
  return STATE_CYCLE[Math.max(0, Math.min(STATE_CYCLE.length - 1, i + direction))];
}

/** Whether funding a block one more step would land past the budget line,
 * so it would be set but not built. Read before the click, from the same
 * budget rule the engine applies. */
function wouldBePastBudget(id: string): boolean {
  const s = useSimulationStore.getState();
  const block = s.blocks.find((b) => b.id === id);
  const now = s.blockStates[id] ?? "not_started";
  const next = stepped(now, 1);
  if (!block || next === now || isAtOrBelowBaseline(block, next)) return false;
  const startsCosting = isAtOrBelowBaseline(block, now);
  const order = !s.advanceOrder.includes(id) || startsCosting ? [...s.advanceOrder.filter((x) => x !== id), id] : s.advanceOrder;
  const { exceededIds } = applyBudgetConstraint(s.blocks, { ...s.blockStates, [id]: next }, s.sliders.budget_millions, {
    order,
    riskTolerance: s.sliders.risk_tolerance,
  });
  return exceededIds.has(id);
}

/** The approaches a block counters, the ones whose easiest path it sits on
 * now first. */
function countersApproaches(score: PostureScore, id: string): { names: string[]; now: string[] } {
  const rel = score.blockRelevance[id];
  const binding = new Set(rel?.binding ?? []);
  const ids = [...(rel?.approaches ?? [])].sort((a, b) => Number(binding.has(b)) - Number(binding.has(a)));
  return { names: ids.map((a) => approachName(a)), now: ids.filter((a) => binding.has(a)).map((a) => approachName(a)) };
}

function Related({ ids, byId, score, onOpen }: { ids: string[]; byId: Map<string, Block>; score: PostureScore; onOpen: (id: string) => void }) {
  if (ids.length === 0) return <span className="text-ink-2">nothing</span>;
  return (
    <span>
      {ids.map((rid, i) => {
        const b = byId.get(rid);
        const built = isOperational(score.effectiveStates[rid]);
        return (
          <span key={rid}>
            {i > 0 && ", "}
            <button
              type="button"
              className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
              onClick={() => onOpen(rid)}
              title={`${blockName(rid, b?.name)}: ${built ? "in place" : "not in place yet"}`}
            >
              {blockName(rid, b?.name)}
            </button>
            <span className="text-ink-2"> ({built ? "in place" : "not yet"})</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * A block's card: what it is, what it costs, how far it is built, what it
 * counters and what it needs, with Fund one step, Step back and Full details.
 * It opens on a click (or Enter) and sits beside the block; a click never
 * spends money by itself. Escape or ✕ closes it.
 */
export function BlockCard({ container, version }: { container: RefObject<HTMLElement | null>; version?: unknown }) {
  const id = useUiStore((s) => s.cardId);
  const openCard = useUiStore((s) => s.openCard);
  const blocks = useSimulationStore((s) => s.blocks);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const playing = useSimulationStore((s) => s.playbackActive);
  const score = useScore();
  const actions = useBlockActions();
  const anchor = useAnchorRect(container, id, version);
  const [ref, size] = useBoxSize();
  const byId = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);
  const vById = useMemo(() => new Map(vectors.map((v) => [v.id, v])), [vectors]);
  const block = id ? byId.get(id) : undefined;

  // Escape closes the card and puts the focus back on its block.
  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      openCard(null);
      container.current?.querySelector<HTMLElement>(`[data-block-id="${id}"] [tabindex], [data-block-id="${id}"][tabindex]`)?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, openCard, container]);
  // The card takes the focus when it opens, so Tab reaches its buttons.
  useEffect(() => {
    if (id) container.current?.querySelector<HTMLElement>('[data-testid="block-card"]')?.focus({ preventScroll: true });
  }, [id, container]);


  if (!block) return null;
  const planned = blockStates[block.id] ?? "not_started";
  const built = score.effectiveStates[block.id] ?? planned;
  const constraint = constraintFor(score, blockStates, block.id);
  const column = blockColumn(block, vById);
  const cost = block.dimensions.cost.upfront_millions;
  const lead = block.dimensions.time_to_deploy_months;
  const counters = countersApproaches(score, block.id);
  const requires = [...block.dependencies.requires, ...(block.dependencies.enabled_by ?? [])].filter((r) => byId.has(r));
  const enhances = block.dependencies.enhances.filter((r) => byId.has(r));
  const pastBudget = !constraint && planned !== "mature" && wouldBePastBudget(block.id);
  const pos = anchor && size ? placeBeside(anchor, size.w, size.h) : null;
  const name = blockName(block.id, block.name);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`${name}: card`}
      data-testid="block-card"
      tabIndex={-1}
      className="absolute z-30 w-[300px] rounded-[4px] border border-rule-2 bg-paper px-3.5 pt-2.5 pb-3 text-[13px] leading-snug text-ink shadow-[0_6px_24px_rgb(0_0_0/0.14)] outline-none"
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-ink-2">
            {CATEGORY_NAMES[block.category]} · {column === "detect" ? "Detect & respond" : STAGE_LABELS[column]}
          </div>
          <div className="mt-0.5 text-[16px] leading-tight font-semibold">{name}</div>
        </div>
        <button
          type="button"
          onClick={() => openCard(null)}
          aria-label="Close the card"
          className="-mt-0.5 -mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] text-[14px] text-ink-2 hover:bg-tint hover:text-ink"
        >
          ✕
        </button>
      </div>
      <p className="mt-1" data-testid="card-what">
        {firstSentence(block.description)}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-2">
        <span className="inline-block h-[10px] w-[10px] shrink-0 rounded-[2px]" style={{ background: typeColor(block.defense_type) }} aria-hidden="true" />
        <span>
          <b className="text-ink">{TYPE_WORDS[block.defense_type]}</b> · {TYPE_NOTES[block.defense_type]}
        </span>
      </p>
      <dl className="mt-2 grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 gap-y-1 border-t border-rule pt-2">
        <dt className="text-ink-2">Cost</dt>
        <dd>{moneyRange(cost.min, cost.max)} upfront</dd>
        <dt className="text-ink-2">Lead time</dt>
        <dd>{leadTime(lead.min, lead.max)}</dd>
        <dt className="text-ink-2">State</dt>
        <dd data-testid="card-state">
          <b>{STATE_WORDS[built]}</b>
          {planned !== built && <span className="text-ink-2"> (set to {STATE_WORDS[planned].toLowerCase()})</span>}
        </dd>
        <dt className="text-ink-2">Counters</dt>
        <dd>
          {counters.names.length ? counters.names.join(", ") : "no human approach"}
          {counters.now.length > 0 && <span className="block text-[12px] text-ink-2">On the easiest path of {counters.now.join(" and ")} now</span>}
        </dd>
        <dt className="text-ink-2">Requires</dt>
        <dd>
          <Related ids={requires} byId={byId} score={score} onOpen={actions.card} />
        </dd>
        <dt className="text-ink-2">Enhances</dt>
        <dd>
          <Related ids={enhances} byId={byId} score={score} onOpen={actions.card} />
        </dd>
      </dl>
      {constraint && <p className="mt-2 text-[12px] text-ink-2">{constraintWords(constraint)}</p>}
      {pastBudget && (
        <p className="mt-2 text-[12px] text-signal-ink" data-testid="card-past-budget">
          Past your budget: one more step would be set, but not built.
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={playing || planned === "mature"}
          onClick={() => actions.step(block.id, 1)}
          title={planned === "mature" ? "Already mature" : `To ${STATE_WORDS[stepped(planned, 1)].toLowerCase()}`}
          className="h-8 rounded-[3px] border border-select bg-select px-2.5 text-[13px] font-semibold text-on-select disabled:cursor-default disabled:opacity-50"
        >
          Fund one step
        </button>
        <button
          type="button"
          disabled={playing || planned === "not_started"}
          onClick={() => actions.step(block.id, -1)}
          title={planned === "not_started" ? "Not started" : `Back to ${STATE_WORDS[stepped(planned, -1)].toLowerCase()}`}
          className="h-8 rounded-[3px] border border-rule-2 px-2.5 text-[13px] hover:border-ink-2 disabled:cursor-default disabled:opacity-50 disabled:hover:border-rule-2"
        >
          Step back
        </button>
        <button
          type="button"
          onClick={() => actions.open(block.id)}
          className="ml-auto h-8 px-1 text-[13px] underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
        >
          Full details
        </button>
      </div>
      {playing && <p className="mt-1.5 text-[12px] text-ink-2">A story is playing: stop it to change blocks.</p>}
    </div>
  );
}

/** How long the pointer rests on a block before its hover tip shows. */
export const TIP_DELAY_MS = 120;

/**
 * The quick hover tip: name, what it is in a line, cost and state. It replaces
 * the browser's slow title; the block's card (a click) has the rest. It sits
 * beside the block, so the lines a hover traces up and down the map stay in
 * view.
 */
export function HoverTip({ id, container, version }: { id: string | null; container: RefObject<HTMLElement | null>; version?: unknown }) {
  const blocks = useSimulationStore((s) => s.blocks);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const cardId = useUiStore((s) => s.cardId);
  const score = useScore();
  const shownId = id && id !== cardId ? id : null;
  const anchor = useAnchorRect(container, shownId, version);
  const [ref, size] = useBoxSize();
  const block = shownId ? blocks.find((b) => b.id === shownId) : undefined;
  if (!block) return null;
  const planned = blockStates[block.id] ?? "not_started";
  const built = score.effectiveStates[block.id] ?? planned;
  const cost = block.dimensions.cost.upfront_millions;
  const pos = anchor && size ? placeBeside(anchor, size.w, size.h, 8) : null;
  return (
    <div
      ref={ref}
      role="tooltip"
      data-testid="hover-tip"
      className="pointer-events-none absolute z-20 w-max max-w-[240px] rounded-[4px] border border-rule-2 bg-paper px-2.5 py-1.5 text-[12px] leading-snug text-ink shadow-[0_4px_14px_rgb(0_0_0/0.12)]"
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" }}
    >
      <div className="text-[13px] font-semibold">{blockName(block.id, block.name)}</div>
      <div className="line-clamp-2 text-ink-2">{firstSentence(block.description, 110)}</div>
      <div className="mt-0.5">
        {moneyRange(cost.min, cost.max)} · <b className="font-semibold">{STATE_WORDS[built]}</b>
        {planned !== built && <span className="text-ink-2"> (set to {STATE_WORDS[planned].toLowerCase()})</span>}
      </div>
      <div className="text-ink-3">Click to read and fund it</div>
    </div>
  );
}
