import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Block, BlockState, Stage } from "../../engine/types";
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
  STATES,
  STATE_WORDS,
  TYPE_NOTES,
  TYPE_WORDS,
  approachName,
  blockName,
  chokeWords,
  constraintWords,
  deployedByText,
  firstSentence,
  isOperational,
  vectorName,
} from "../../model/names";
import { leadShortenedByGov, leadTime, moneyRange, shareWord, worldLeadTime } from "../../model/words";
import { ownModelVectorIds, rogueAiRole } from "../../model/rogue-ai";
import { TypeBar } from "../marks/Marks";
import { TILE_FILL, typeColor } from "../marks/geometry";
import { useBlockActions } from "../catalogue/block-actions";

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

/** Why the engine counts a block below what the reader set it to, or null. */
function cappedWhy(id: string, score: PostureScore): string | null {
  if (score.budgetExceededIds.has(id)) return "past the budget line, not funded";
  const waiting = score.dependencyUnmetRequires.get(id);
  if (waiting) return `waiting on ${waiting.join(", ")}`;
  return null;
}

/** Requires / Enhances as links: a click switches the panel to that block. */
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

/** The five states as steps: a click sets the block to that state. */
function StateControl({ block, state }: { block: Block; state: BlockState }) {
  const setBlockState = useSimulationStore((s) => s.setBlockState);
  const playing = useSimulationStore((s) => s.playbackActive);
  const idx = STATES.indexOf(state);
  return (
    <div className="grid grid-cols-5 gap-[3px]" role="radiogroup" aria-label="State">
      {STATES.map((s, i) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={i === idx}
          disabled={playing}
          onClick={() => setBlockState(block.id, s)}
          className={`relative h-9 border px-0.5 text-[12px] leading-tight font-semibold [font-stretch:88%] disabled:cursor-default ${
            i === idx ? "border-select bg-select text-on-select" : i < idx ? "border-tint bg-tint text-ink-2" : "border-rule-2 text-ink-2 hover:border-ink-2"
          }`}
        >
          {STATE_WORDS[s]}
        </button>
      ))}
    </div>
  );
}

/** A companion or prerequisite as the engine counts it: its state after the
 * budget and prerequisite caps, with what the reader set beside it when the
 * two differ. A clicked-but-unfunded companion holds nothing up. */
function MiniBlock({
  id,
  blocks,
  clicked,
  score,
  onOpen,
}: {
  id: string;
  blocks: Map<string, Block>;
  clicked: Record<string, BlockState>;
  score: PostureScore;
  onOpen: (id: string) => void;
}) {
  const b = blocks.get(id);
  if (!b) return null;
  const set = clicked[id] ?? "not_started";
  const st = score.effectiveStates[id] ?? set;
  const why = st !== set ? cappedWhy(id, score) : null;
  const fill = TILE_FILL[st];
  return (
    <button type="button" onClick={() => onOpen(id)} className="block w-full py-1 text-left hover:bg-tint">
      <span className="flex items-center gap-2">
        <TypeBar type={b.defense_type} width={5} height={18} />
        <span className="relative h-[14px] w-[22px] shrink-0 overflow-hidden rounded-[2px] border border-ink-3" aria-hidden="true">
          <span className="absolute inset-x-0 bottom-0 bg-ink-2" style={{ height: `${fill * 100}%` }} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{blockName(id, b.name)}</span>
        <span className={`text-right text-[12px] ${isOperational(st) ? "font-semibold text-ink" : "text-ink-2"}`}>{STATE_WORDS[st].toLowerCase()}</span>
      </span>
      {why && (
        <span className="block pl-[43px] text-[12px] leading-snug text-ink-2">
          Set to {STATE_WORDS[set].toLowerCase()}, but {why}
        </span>
      )}
    </button>
  );
}

/** The panel's folds, in order. All start folded; what you open stays open
 * from block to block. */
type FoldId = "what" | "state" | "cost" | "needs" | "requires" | "enhances" | "counters" | "work" | "today" | "questions";

/** One fold of the panel. Its body stays in the page while folded (hidden),
 * so a search, a screen reader's find and the tests still reach its words. */
function Fold({
  id,
  title,
  aside,
  open,
  onToggle,
  testId,
  children,
}: {
  id: FoldId;
  title: string;
  aside?: ReactNode;
  open: boolean;
  onToggle: (id: FoldId) => void;
  testId?: string;
  children: ReactNode;
}) {
  const bodyId = `block-panel-${id}`;
  return (
    <section className="border-t border-rule" data-fold={id} data-testid={testId}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onToggle(id)}
          className="flex w-full items-baseline justify-between gap-3 py-2 text-left hover:text-ink"
        >
          <span className="text-[13px] font-semibold text-ink">{title}</span>
          <span className="shrink-0 text-[12px] text-ink-2">
            {aside}
            {aside ? " " : ""}
            <span aria-hidden="true">{open ? "▴" : "▾"}</span>
          </span>
        </button>
      </h3>
      <div id={bodyId} hidden={!open} className="pb-3">
        {children}
      </div>
    </section>
  );
}

/** Put the keyboard focus back on a block in the catalogue (the map's
 * hexagon, or a tile's button in By stage). */
function focusBlock(id: string) {
  const host = document.querySelector<HTMLElement>(`[data-block-id="${id}"]`);
  const target = host?.matches("[tabindex]") ? host : host?.querySelector<HTMLElement>("button, [tabindex]");
  target?.focus({ preventScroll: true });
}

/**
 * A block's details, in one panel docked between the map and the rail (at
 * the map region's right edge while the rail is folded), never over the
 * map: the map's area shrinks and the map re-fits beside it. At the top, what
 * the block is, what it costs, how far it is built, what it counters and
 * what it needs, with Fund one step, Step back and Close; under them, folds
 * with the rest: the whole description, the state steps, the costs, the
 * companions, the vectors it counters, where it works and where labs are
 * today. A click on a block opens it (a click never spends money); another
 * block switches it; Escape or Close closes it and puts the focus back on
 * the block.
 */
export function BlockPanel() {
  const id = useUiStore((s) => s.detailId);
  const openDetail = useUiStore((s) => s.openDetail);
  const blocks = useSimulationStore((s) => s.blocks);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const approaches = useSimulationStore((s) => s.threatModel.approaches);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const playing = useSimulationStore((s) => s.playbackActive);
  const gov = useSimulationStore((s) => s.sliders.gov_cooperation);
  const score = useScore();
  const actions = useBlockActions();
  const ref = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // Kept while the panel is closed (this component stays mounted), so the
  // folds you opened are open on the next block too.
  const [open, setOpen] = useState<ReadonlySet<FoldId>>(() => new Set());
  const toggle = useCallback(
    (f: FoldId) =>
      setOpen((s) => {
        const next = new Set(s);
        if (next.has(f)) next.delete(f);
        else next.add(f);
        return next;
      }),
    []
  );
  const byId = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);
  const vById = useMemo(() => new Map(vectors.map((v) => [v.id, v])), [vectors]);
  const ownVectors = useMemo(() => ownModelVectorIds(approaches), [approaches]);
  const block = id ? byId.get(id) : undefined;

  const close = useCallback(() => {
    const was = useUiStore.getState().detailId;
    openDetail(null);
    if (was) focusBlock(was);
  }, [openDetail]);

  // Escape closes it, unless a menu or an overlay is open over the app (that
  // closes first).
  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="menu"], [role="dialog"]')) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, close]);
  // On opening, or switching to another block: back to the top, and the
  // focus in the panel, so Tab reaches its buttons.
  useEffect(() => {
    if (!id) return;
    scroller.current?.scrollTo?.({ top: 0 });
    ref.current?.focus({ preventScroll: true });
  }, [id]);

  if (!block) return null;
  const name = blockName(block.id, block.name);
  const planned = blockStates[block.id] ?? "not_started";
  const built = score.effectiveStates[block.id] ?? planned;
  const constraint = constraintFor(score, blockStates, block.id);
  const column = blockColumn(block, vById);
  const cost = block.dimensions.cost.upfront_millions;
  const annual = block.dimensions.cost.annual_ongoing_millions;
  const lead = block.dimensions.time_to_deploy_months;
  const counters = countersApproaches(score, block.id);
  const requiresTop = [...block.dependencies.requires, ...(block.dependencies.enabled_by ?? [])].filter((r) => byId.has(r));
  const requires = block.dependencies.requires.filter((r) => byId.has(r));
  const enhances = block.dependencies.enhances.filter((r) => byId.has(r));
  const comp = block.dependencies.completed_by;
  const pastBudget = !constraint && planned !== "mature" && wouldBePastBudget(block.id);
  const rel = score.blockRelevance[block.id];
  const headline = new Set(score.approaches.filter((a) => a.active).map((a) => a.id));
  const binding = (rel?.binding ?? []).filter((a) => headline.has(a));
  const onPathVectors = new Set(score.approaches.filter((a) => a.active).flatMap((a) => a.path.map((s) => s.vectorId)));
  const rogue = rogueAiRole(block, ownVectors);
  const ownSteps = block.counters.filter((c) => ownVectors.has(c.vector_id)).length;
  const byStage = new Map<Stage, typeof block.counters>();
  for (const c of block.counters) {
    const st = vById.get(c.vector_id)?.stage ?? "entry";
    byStage.set(st, [...(byStage.get(st) ?? []), c]);
  }
  const fold = (f: FoldId) => ({ id: f, open: open.has(f), onToggle: toggle });

  return (
    <aside
      ref={ref}
      tabIndex={-1}
      className="flex w-[360px] shrink-0 flex-col border-l border-rule bg-paper outline-none min-[1600px]:w-[400px]"
      aria-label={`Details: ${name}`}
      data-testid="block-panel"
    >
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto pt-2.5 pr-1 pb-6 pl-4 text-[13px] leading-snug" data-testid="panel-scroll">
        <div className="text-[12px] text-ink-2">
          {CATEGORY_NAMES[block.category]} · {column === "detect" ? "Detect & respond" : STAGE_LABELS[column]} ·{" "}
          <span className="font-plex">{block.id}</span>
        </div>
        <h2 className="mt-0.5 flex items-center gap-2 text-[18px] leading-tight font-semibold">
          <TypeBar type={block.defense_type} width={6} height={22} />
          {name}
        </h2>
        <p className="mt-1" data-testid="panel-what" data-prose>
          {firstSentence(block.description)}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-2">
          <span className="inline-block h-[10px] w-[10px] shrink-0 rounded-[2px]" style={{ background: typeColor(block.defense_type) }} aria-hidden="true" />
          <span>
            <b className="text-ink">{TYPE_WORDS[block.defense_type]}</b> · {TYPE_NOTES[block.defense_type]}
          </span>
        </p>
        {rogue && (
          <p className="mt-0.5 text-[12px] text-ink-2" data-testid="panel-rogue-ai">
            {rogue === "only" ? (
              <>
                <b className="text-ink">Counters rogue AI only</b> · every link is on your own model's steps, so on its own it
                moves the rogue-AI meter, not the SL
              </>
            ) : (
              <>
                <b className="text-ink">Also counters rogue AI</b> · {ownSteps} of your own model's steps, on the rogue-AI meter
                outside the SL
              </>
            )}
          </p>
        )}
        {block.research_required && (
          <p className="mt-0.5 text-[12px] text-ink-2">
            <b className="text-ink">Research required</b> · see “What it is, in full”
          </p>
        )}
        <dl className="mt-2 grid grid-cols-[76px_minmax(0,1fr)] gap-x-2 gap-y-1 border-t border-rule pt-2">
          <dt className="text-ink-2">Cost</dt>
          <dd>{moneyRange(cost.min, cost.max)} upfront</dd>
          <dt className="text-ink-2">Lead time</dt>
          <dd>{worldLeadTime(block, gov)}</dd>
          <dt className="text-ink-2">State</dt>
          <dd data-testid="panel-state">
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
            <Related ids={requiresTop} byId={byId} score={score} onOpen={openDetail} />
          </dd>
          <dt className="text-ink-2">Enhances</dt>
          <dd>
            <Related ids={enhances} byId={byId} score={score} onOpen={openDetail} />
          </dd>
        </dl>
        {constraint && <p className="mt-2 text-[12px] text-ink-2">{constraintWords(constraint)}</p>}
        {pastBudget && (
          <p className="mt-2 text-[12px] text-signal-ink" data-testid="panel-past-budget">
            Past your budget: one more step would be set, but not built.
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={playing || planned === "mature"}
            onClick={() => actions.step(block.id, 1)}
            title={planned === "mature" ? "Already mature" : `To ${STATE_WORDS[stepped(planned, 1)].toLowerCase()}`}
            className="h-8 rounded-[3px] border border-ink bg-ink px-2.5 text-[13px] font-semibold text-paper disabled:cursor-default disabled:opacity-50"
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
            onClick={close}
            title="Close the details (Esc)"
            className="ml-auto h-8 rounded-[3px] border border-rule-2 px-2.5 text-[13px] hover:border-ink-2"
          >
            Close
          </button>
        </div>
        {playing && <p className="mt-1.5 text-[12px] text-ink-2">A story is playing: stop it to change blocks.</p>}

        <div className="mt-3">
          <Fold {...fold("what")} title="What it is, in full" testId="panel-full">
            <p className="text-[13px] leading-relaxed" data-prose>
              {block.description}
            </p>
            <p className="mt-1 text-[12px] text-ink-2">
              <span className="font-plex font-semibold text-ink">{block.id}</span> · {block.name}
            </p>
            {block.reclassified && (
              <p className="mt-1 text-[12px] text-ink-2">
                Reclassified from {TYPE_WORDS[block.reclassified.from].toLowerCase()}: {block.reclassified.why}
              </p>
            )}
            {block.research_required && (
              <div className="mt-2 rounded-[4px] border border-rule-2 p-2.5 text-[13px] leading-snug">
                <b>Research required.</b> <span data-prose>{block.research_note}</span>
              </div>
            )}
          </Fold>

          <Fold {...fold("state")} title="Set its state" aside={STATE_WORDS[planned].toLowerCase()}>
            <StateControl block={block} state={planned} />
            <p className="mt-1 text-[12px] text-ink-2" data-testid="panel-state-hint">
              Click a step to set it there. On the map, a right-click on the block funds one step.
            </p>
            {score.budgetExceededIds.has(block.id) && (
              <p className="mt-1.5 text-[13px]">
                <b>Past the budget line:</b> not funded, so it counts as {STATE_WORDS[built].toLowerCase()}.
              </p>
            )}
            {score.dependencyUnmetIds.has(block.id) && (
              <p className="mt-1.5 text-[13px]">
                <b>Waiting on a prerequisite</b> ({(score.dependencyUnmetRequires.get(block.id) ?? []).join(", ")}): it counts as{" "}
                {STATE_WORDS[built].toLowerCase()} until that is deployed.
              </p>
            )}
          </Fold>

          <Fold {...fold("cost")} title="Cost and lead time">
            <dl className="grid grid-cols-3 gap-3">
              <div>
                <dt className="text-[12px] text-ink-2">Upfront</dt>
                <dd className="mt-0.5 text-[15px] leading-tight font-medium">{moneyRange(cost.min, cost.max)}</dd>
                <dd className="text-[12px] text-ink-2">+ {moneyRange(annual.min, annual.max)} a year</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-2">Lead time</dt>
                <dd className="mt-0.5 text-[15px] leading-tight font-medium">{worldLeadTime(block, gov)}</dd>
                {leadShortenedByGov(block, gov) && (
                  <dd className="text-[12px] text-ink-2" data-testid="panel-lead-gov">
                    with this government partnership; {leadTime(lead.min, lead.max)} without
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-[12px] text-ink-2">On its own</dt>
                <dd className="mt-0.5 text-[15px] leading-tight font-medium">{comp ? shareWord(comp.standalone_share) : "the whole job"}</dd>
              </div>
            </dl>
          </Fold>

          {comp && (
            <Fold
              {...fold("needs")}
              title="Needs these to hold"
              aside={`${comp.blocks.filter((b) => !isOperational(score.effectiveStates[b] ?? blockStates[b])).length} of ${comp.blocks.length} not deployed`}
            >
              {comp.blocks.map((b) => (
                <MiniBlock key={b} id={b} blocks={byId} clicked={blockStates} score={score} onOpen={openDetail} />
              ))}
              <p className="mt-1.5 text-[13px] leading-snug text-ink-2" data-prose>
                {comp.why}
              </p>
            </Fold>
          )}

          {requires.length > 0 && (
            <Fold {...fold("requires")} title="Prerequisites" aside={`${requires.length}`}>
              <p className="text-[12px] text-ink-2">It cannot be deployed before these are.</p>
              {requires.map((b) => (
                <MiniBlock key={b} id={b} blocks={byId} clicked={blockStates} score={score} onOpen={openDetail} />
              ))}
            </Fold>
          )}

          {enhances.length > 0 && (
            <Fold {...fold("enhances")} title="Enhances" aside={`${enhances.length}`} testId="panel-enhances">
              <p className="text-[12px] text-ink-2">It makes these stronger.</p>
              {enhances.map((b) => (
                <MiniBlock key={b} id={b} blocks={byId} clicked={blockStates} score={score} onOpen={openDetail} />
              ))}
            </Fold>
          )}

          <Fold {...fold("counters")} title="Counters, by stage" aside={`${block.counters.length} vectors`}>
            <p className="text-[12px] text-ink-2">
              <b className="text-ink">■</b> strong · <span className="text-ink">□</span> partial · <span className="text-signal-ink">●</span> on an
              easiest path now
            </p>
            {(["entry", "reach", "exfil"] as Stage[]).map((st) =>
              byStage.get(st)?.length ? (
                <div key={st} className="mt-1.5">
                  <div className="text-[12px] text-ink-2">{STAGE_LABELS[st]}</div>
                  <ul>
                    {byStage.get(st)!.map((c) => {
                      const v = vById.get(c.vector_id);
                      return (
                        <li key={c.vector_id} className="flex items-baseline gap-2 text-[13px] leading-snug" title={v?.name ?? c.vector_id}>
                          <span className="w-3 shrink-0 text-center">{c.strength === "strong" ? "■" : "□"}</span>
                          <span className={`min-w-0 flex-1 ${c.strength === "strong" ? "font-semibold" : ""}`}>{vectorName(c.vector_id, v?.name)}</span>
                          {onPathVectors.has(c.vector_id) && (
                            <span className="text-signal-ink" aria-label="on an easiest path now">
                              ●
                            </span>
                          )}
                          <span className="font-plex text-[12px] text-ink-3">{c.vector_id}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null
            )}
          </Fold>

          <Fold {...fold("work")} title="Where it does the work">
            {binding.length > 0 ? (
              <p className="leading-snug">
                On the easiest path of{" "}
                {binding.map((a, i) => (
                  <span key={a}>
                    {i > 0 && (i === binding.length - 1 ? " and " : ", ")}
                    <b>{approachName(a)}</b>
                  </span>
                ))}
                .
              </p>
            ) : (
              <p className="leading-snug text-ink-2">
                Not on any approach's easiest path at this tier right now. It still counters{" "}
                {(rel?.approaches ?? []).map((a) => approachName(a)).join(", ") || "its vectors"}.
              </p>
            )}
            {chokeWords(binding.length) && (
              <p className="mt-1 leading-snug" data-testid="panel-choke">
                {chokeWords(binding.length)}.
              </p>
            )}
          </Fold>

          {/* Research prose from the data, quoted as written (it may cite
              measured figures); the model's own numbers never appear as one. */}
          <Fold {...fold("today")} title="Where labs are today">
            <p className="leading-relaxed" data-prose>
              {block.current_state.summary}
            </p>
            {block.current_state.deployed_by.length > 0 ? (
              <p className="mt-1 text-[12px] text-ink-2" data-testid="panel-deployed-by" data-prose>
                Deployed by: {deployedByText(block.current_state.deployed_by)}.
              </p>
            ) : (
              block.research_required && (
                <p className="mt-1 text-[12px] text-ink-2" data-testid="panel-deployed-by">
                  Deployed by: no one yet. It needs research first.
                </p>
              )
            )}
          </Fold>

          {block.open_questions.length > 0 && (
            <Fold {...fold("questions")} title="Open questions" aside={`${block.open_questions.length}`}>
              <ul className="flex flex-col gap-1.5" data-prose>
                {block.open_questions.map((q, i) => (
                  <li key={i} className="leading-snug">
                    {q.question} <span className="font-plex text-[12px] text-ink-2">[{q.uncertainty_level}]</span>
                  </li>
                ))}
              </ul>
            </Fold>
          )}
        </div>
      </div>
    </aside>
  );
}
