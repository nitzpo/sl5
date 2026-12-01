import { useEffect, useMemo, useRef } from "react";
import type { Block, BlockState, Stage } from "../../engine/types";
import { useSimulationStore } from "../../store/simulation";
import { useScore } from "../../store/derived";
import type { PostureScore } from "../../engine/posture";
import { useUiStore } from "../../store/ui";
import { blockColumn } from "../../model/catalogue-layout";
import {
  CATEGORY_NAMES,
  STAGE_LABELS,
  STATES,
  STATE_WORDS,
  TYPE_NOTES,
  TYPE_WORDS,
  approachName,
  chokeWords,
  deployedByText,
  blockName,
  isOperational,
  vectorName,
} from "../../model/names";
import { leadShortenedByGov, leadTime, moneyRange, shareWord, worldLeadTime } from "../../model/words";
import { ownModelVectorIds, rogueAiRole } from "../../model/rogue-ai";
import { TypeBar } from "../marks/Marks";
import { TILE_FILL } from "../marks/geometry";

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

/** Why the engine counts a block below what the reader set it to, or null. */
function cappedWhy(id: string, score: PostureScore): string | null {
  if (score.budgetExceededIds.has(id)) return "past the budget line, not funded";
  const waiting = score.dependencyUnmetRequires.get(id);
  if (waiting) return `waiting on ${waiting.join(", ")}`;
  return null;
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
        <span className="font-plex text-[12px] text-ink-3">{id}</span>
        <span className={`w-[92px] text-right text-[12px] ${isOperational(st) ? "font-semibold text-ink" : "text-ink-2"}`}>{STATE_WORDS[st].toLowerCase()}</span>
      </span>
      {why && (
        <span className="block pl-[43px] text-[12px] leading-snug text-ink-2">
          Set to {STATE_WORDS[set].toLowerCase()}, but {why}
        </span>
      )}
    </button>
  );
}

export function BlockDrawer() {
  const detailId = useUiStore((s) => s.detailId);
  const openDetail = useUiStore((s) => s.openDetail);
  // Below 1200px the rail folds into the summary bar unless it is opened
  // (App.tsx); the drawer then docks at the window's edge.
  const railFolded = useUiStore((s) => !s.present && !s.railOpen);
  const blocks = useSimulationStore((s) => s.blocks);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const approaches = useSimulationStore((s) => s.threatModel.approaches);
  const blockStates = useSimulationStore((s) => s.blockStates);
  const gov = useSimulationStore((s) => s.sliders.gov_cooperation);
  const score = useScore();
  const closeRef = useRef<HTMLButtonElement>(null);
  const byId = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);
  const vById = useMemo(() => new Map(vectors.map((v) => [v.id, v])), [vectors]);
  const ownVectors = useMemo(() => ownModelVectorIds(approaches), [approaches]);
  const block = detailId ? byId.get(detailId) : undefined;

  useEffect(() => {
    if (!detailId) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openDetail(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailId, openDetail]);

  if (!block) return null;
  const state = blockStates[block.id] ?? "not_started";
  const eff = score.effectiveStates[block.id] ?? state;
  const rel = score.blockRelevance[block.id];
  const column = blockColumn(block, vById);
  const cost = block.dimensions.cost.upfront_millions;
  const annual = block.dimensions.cost.annual_ongoing_millions;
  const lead = block.dimensions.time_to_deploy_months;
  const comp = block.dependencies.completed_by;
  const requires = block.dependencies.requires;
  const enhances = block.dependencies.enhances.filter((id) => byId.has(id));
  const byStage = new Map<Stage, typeof block.counters>();
  for (const c of block.counters) {
    const st = vById.get(c.vector_id)?.stage ?? "entry";
    byStage.set(st, [...(byStage.get(st) ?? []), c]);
  }
  const headline = new Set(score.approaches.filter((a) => a.active).map((a) => a.id));
  const binding = (rel?.binding ?? []).filter((a) => headline.has(a));
  const onPathVectors = new Set(score.approaches.filter((a) => a.active).flatMap((a) => a.path.map((s) => s.vectorId)));
  const rogue = rogueAiRole(block, ownVectors);
  const ownSteps = block.counters.filter((c) => ownVectors.has(c.vector_id)).length;

  return (
    // Docked left of the rail (340px, 392px from 1200px: App.tsx), so the
    // rail's level and ladder stay in view while you change the block; below
    // 1200px with the rail folded, at the edge (the summary bar keeps the level).
    <aside
      className={`absolute top-0 bottom-0 z-40 flex w-[420px] flex-col border-x border-rule-2 bg-paper shadow-[-8px_0_24px_rgb(0_0_0/0.08)] min-[1200px]:right-[392px] min-[1200px]:max-w-[calc(100%-392px)] ${
        railFolded ? "right-0 max-w-full" : "right-[340px] max-w-[calc(100%-340px)]"
      }`}
      aria-label={`Details: ${blockName(block.id, block.name)}`}
      data-testid="block-drawer"
    >
      <div className="flex items-start gap-3 border-b border-rule px-5 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <div className="cap">
            {CATEGORY_NAMES[block.category]} · {column === "detect" ? "Detect & respond" : STAGE_LABELS[column]}
          </div>
          <div className="mt-1.5 flex items-center gap-2.5">
            <TypeBar type={block.defense_type} width={8} height={32} />
            <h2 className="text-[22px] leading-[1.1] font-semibold">{blockName(block.id, block.name)}</h2>
          </div>
          <div className="mt-1 text-[13px] text-ink-2">
            <span className="font-plex font-semibold text-ink">{block.id}</span> · {block.name}
          </div>
          <div className="mt-0.5 text-[13px] text-ink-2">
            <b className="text-ink">{TYPE_WORDS[block.defense_type]}</b> · {TYPE_NOTES[block.defense_type]}
          </div>
          {rogue && (
            <div className="mt-0.5 text-[13px] text-ink-2" data-testid="drawer-rogue-ai">
              {rogue === "only" ? (
                <>
                  <b className="text-ink">Counters rogue AI only</b> · every link is on your own model's steps, so on its
                  own it moves the rogue-AI meter, not the SL
                </>
              ) : (
                <>
                  <b className="text-ink">Also counters rogue AI</b> · {ownSteps} of your own model's steps, on the
                  rogue-AI meter outside the SL
                </>
              )}
            </div>
          )}
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={() => openDetail(null)}
          aria-label="Close details"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-rule-2 text-[15px] hover:border-ink-2"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8">
        <section className="mb-3" data-prose data-testid="drawer-what">
          <h3 className="cap">What it is</h3>
          <p className="mt-1 text-[14px] leading-relaxed">{block.description}</p>
          {block.reclassified && (
            <p className="mt-1 text-[12px] text-ink-2">
              Reclassified from {TYPE_WORDS[block.reclassified.from].toLowerCase()}: {block.reclassified.why}
            </p>
          )}
        </section>
        {block.research_required && (
          <div className="mb-3 rounded-[4px] border border-rule-2 p-2.5 text-[13px] leading-snug">
            <b>Research required.</b> <span data-prose>{block.research_note}</span>
          </div>
        )}

        <div className="mb-1 flex items-baseline justify-between">
          <h3 className="cap">State</h3>
          <span className="text-[12px] text-ink-2">click a step · or right-click the block to fund one</span>
        </div>
        <StateControl block={block} state={state} />
        {score.budgetExceededIds.has(block.id) && (
          <p className="mt-1.5 text-[13px]">
            <b>Past the budget line:</b> not funded, so it counts as {STATE_WORDS[eff].toLowerCase()}.
          </p>
        )}
        {score.dependencyUnmetIds.has(block.id) && (
          <p className="mt-1.5 text-[13px]">
            <b>Waiting on a prerequisite</b> ({(score.dependencyUnmetRequires.get(block.id) ?? []).join(", ")}): it counts as{" "}
            {STATE_WORDS[eff].toLowerCase()} until that is deployed.
          </p>
        )}

        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-rule pt-3">
          <div>
            <dt className="cap">Upfront</dt>
            <dd className="mt-0.5 text-[18px] leading-tight font-medium">{moneyRange(cost.min, cost.max)}</dd>
            <dd className="text-[12px] text-ink-2">+ {moneyRange(annual.min, annual.max)} a year</dd>
          </div>
          <div>
            <dt className="cap">Lead time</dt>
            <dd className="mt-0.5 text-[18px] leading-tight font-medium">{worldLeadTime(block, gov)}</dd>
            {leadShortenedByGov(block, gov) && (
              <dd className="text-[12px] text-ink-2" data-testid="drawer-lead-gov">
                with this government partnership; {leadTime(lead.min, lead.max)} without
              </dd>
            )}
          </div>
          <div>
            <dt className="cap">On its own</dt>
            <dd className="mt-0.5 text-[18px] leading-tight font-medium">{comp ? shareWord(comp.standalone_share) : "the whole job"}</dd>
          </div>
        </dl>

        {comp && (
          <section className="mt-4 border-t border-rule pt-3">
            <div className="flex items-baseline justify-between">
              <h3 className="cap">Needs these to hold</h3>
              <span className="text-[12px] text-ink-2">
                {comp.blocks.filter((id) => !isOperational(score.effectiveStates[id] ?? blockStates[id])).length} of {comp.blocks.length} not yet deployed
              </span>
            </div>
            <div className="mt-1">
              {comp.blocks.map((id) => (
                <MiniBlock key={id} id={id} blocks={byId} clicked={blockStates} score={score} onOpen={openDetail} />
              ))}
            </div>
            <p className="mt-1.5 text-[13px] leading-snug text-ink-2" data-prose>
              {comp.why}
            </p>
          </section>
        )}

        {requires.length > 0 && (
          <section className="mt-4 border-t border-rule pt-3">
            <h3 className="cap">Prerequisites</h3>
            <p className="text-[12px] text-ink-2">It cannot be deployed before these are.</p>
            <div className="mt-1">
              {requires.map((id) => (
                <MiniBlock key={id} id={id} blocks={byId} clicked={blockStates} score={score} onOpen={openDetail} />
              ))}
            </div>
          </section>
        )}

        {enhances.length > 0 && (
          <section className="mt-4 border-t border-rule pt-3" data-testid="drawer-enhances">
            <h3 className="cap">Enhances</h3>
            <p className="text-[12px] text-ink-2">It makes these stronger.</p>
            <div className="mt-1">
              {enhances.map((id) => (
                <MiniBlock key={id} id={id} blocks={byId} clicked={blockStates} score={score} onOpen={openDetail} />
              ))}
            </div>
          </section>
        )}

        <section className="mt-4 border-t border-rule pt-3">
          <div className="flex items-baseline justify-between">
            <h3 className="cap">Counters</h3>
            <span className="text-[12px] text-ink-2">
              <b className="text-ink">■</b> strong · <span className="text-ink">□</span> partial ·{" "}
              <span className="text-signal-ink">●</span> on an easiest path now
            </span>
          </div>
          {(["entry", "reach", "exfil"] as Stage[]).map((st) =>
            byStage.get(st)?.length ? (
              <div key={st} className="mt-1.5">
                <div className="font-plex text-[12px] text-ink-2">{STAGE_LABELS[st]}</div>
                <ul>
                  {byStage.get(st)!.map((c) => {
                    const v = vById.get(c.vector_id);
                    return (
                      <li key={c.vector_id} className="flex items-baseline gap-2 text-[13px] leading-snug" title={v?.name ?? c.vector_id}>
                        <span className="w-3 shrink-0 text-center">{c.strength === "strong" ? "■" : "□"}</span>
                        <span className={`min-w-0 flex-1 ${c.strength === "strong" ? "font-semibold" : ""}`}>
                          {vectorName(c.vector_id, v?.name)}
                        </span>
                        {onPathVectors.has(c.vector_id) && <span className="text-signal-ink" aria-label="on an easiest path now">●</span>}
                        <span className="font-plex text-[12px] text-ink-3">{c.vector_id}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null
          )}
        </section>

        <section className="mt-4 border-t border-rule pt-3">
          <h3 className="cap">Where it does the work</h3>
          {binding.length > 0 ? (
            <p className="mt-1 text-[14px] leading-snug">
              On the easiest path of {binding.map((a, i) => (
                <span key={a}>
                  {i > 0 && (i === binding.length - 1 ? " and " : ", ")}
                  <b>{approachName(a)}</b>
                </span>
              ))}
              .
            </p>
          ) : (
            <p className="mt-1 text-[14px] leading-snug text-ink-2">
              Not on any approach's easiest path at this tier right now. It still counters{" "}
              {(rel?.approaches ?? []).map((a) => approachName(a)).join(", ") || "its vectors"}.
            </p>
          )}
          {chokeWords(binding.length) && (
            <p className="mt-1 text-[14px] leading-snug" data-testid="drawer-choke">
              {chokeWords(binding.length)}.
            </p>
          )}
        </section>

        {/* Research prose from the data, quoted as written (it may cite
            measured figures); the model's own numbers never appear as one. */}
        <section className="mt-4 border-t border-rule pt-3" data-prose>
          <h3 className="cap">Where labs are today</h3>
          <p className="mt-1 text-[13px] leading-relaxed">{block.current_state.summary}</p>
          {block.current_state.deployed_by.length > 0 ? (
            <p className="mt-1 text-[12px] text-ink-2" data-testid="drawer-deployed-by">
              Deployed by: {deployedByText(block.current_state.deployed_by)}.
            </p>
          ) : (
            block.research_required && (
              <p className="mt-1 text-[12px] text-ink-2" data-testid="drawer-deployed-by">
                Deployed by: no one yet. It needs research first.
              </p>
            )
          )}
        </section>

        {block.open_questions.length > 0 && (
          <section className="mt-4 border-t border-rule pt-3" data-prose>
            <h3 className="cap">Open questions</h3>
            <ul className="mt-1 flex flex-col gap-1.5">
              {block.open_questions.map((q, i) => (
                <li key={i} className="text-[13px] leading-snug">
                  {q.question} <span className="font-plex text-[12px] text-ink-2">[{q.uncertainty_level}]</span>
                </li>
              ))}
            </ul>
          </section>
        )}

      </div>
    </aside>
  );
}
