import { useState, type ReactNode } from "react";
import type { PostureScore } from "../../engine/posture";
import type { TermId } from "../../model/glossary";
import { TermDefinitions, TermToggle } from "./TermHelp";
import { useSimulationStore } from "../../store/simulation";
import { useRecommendations, useScore } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { BandCells, ProgressTicks, TypeBar } from "../marks/Marks";
import { CATEGORY_NAMES, OC_NAMES, STAGE_SHORT, approachName, blockName, isOperational, vectorName } from "../../model/names";
import {
  BAR_PRESET_WORDS,
  bandTitle,
  completenessWord,
  leadTime,
  levelSentence,
  misalignmentWord,
  money,
  moneyRange,
  presetFor,
  slTitle,
} from "../../model/words";
import { ownModelVectorIds, rogueAiRole } from "../../model/rogue-ai";
import {
  SCORING_MODES,
  SCORING_MODE_WORDS,
  coverageLevel,
  coverageShareText,
  otherMode,
  type CoverageLevel,
  type ScoringMode,
} from "../../model/scoring-mode";
import { StoryCaption } from "../timelapse/StoryCaption";
import { candidateUpfrontRange } from "../../utils/ciso-recommendations";
import { shownApproach } from "../../model/catalogue-layout";
import { bandWord } from "../../engine/threat-sl";

/** A rail section. `terms`: the words its "?" defines in place. */
export function Section({ title, aside, terms, children, className = "" }: { title: string; aside?: ReactNode; terms?: readonly TermId[]; children: ReactNode; className?: string }) {
  const [help, setHelp] = useState(false);
  return (
    <section className={`border-t border-rule pt-3 ${className}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <h2 className="cap flex items-center gap-1.5">
          {title}
          {terms && <TermToggle terms={terms} open={help} onToggle={() => setHelp(!help)} />}
        </h2>
        {aside && <span className="text-[12px] text-ink-2">{aside}</span>}
      </div>
      {terms && help && <TermDefinitions terms={terms} />}
      {children}
    </section>
  );
}

/**
 * The scoring method, under "More" (the level block says which method it
 * shows in coverage mode). The same setting as the top of Advanced settings.
 * A story pins attack paths (its captions state threat-relative outcomes), so
 * it is locked while one plays.
 */
function ModeSwitch({ mode }: { mode: ScoringMode }) {
  const setMode = useSimulationStore((s) => s.setScoringMode);
  const playing = useSimulationStore((s) => s.playbackActive);
  return (
    <div className="flex items-center justify-between gap-3" data-testid="rail-mode">
      <span className="cap">Scored by</span>
      <div className="flex gap-[3px]" role="radiogroup" aria-label="Scoring method">
        {SCORING_MODES.map((m) => {
          const on = m === mode;
          const words = SCORING_MODE_WORDS[m];
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={playing}
              title={playing ? "Stories are scored by attack paths; your choice comes back when the story stops" : `${words.label}: ${words.hint}`}
              onClick={() => setMode(m)}
              className={`border px-1.5 py-[2px] text-[12px] leading-tight font-semibold disabled:cursor-not-allowed ${
                on ? "border-select bg-select text-on-select" : "border-rule-2 text-ink-2 enabled:hover:border-ink-2 enabled:hover:text-ink"
              } ${playing && !on ? "opacity-50" : ""}`}
            >
              {words.short}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** "Other method: SL2 by control coverage · higher". One line; the hover says
 * why the two disagree, which is the point of showing it. */
function OtherMethod({ mode, score, coverage }: { mode: ScoringMode; score: PostureScore; coverage: CoverageLevel }) {
  const other = otherMode(mode);
  const here = mode === "paths" ? score.sl.level : coverage.level;
  const there = other === "paths" ? score.sl.level : coverage.level;
  const relation = there > here ? "higher" : there < here ? "lower" : "the same";
  const coverageHigher = coverage.level > score.sl.level;
  const lim = score.sl.limitedBy;
  const open = lim?.approach
    ? `OC${lim.tier} still gets in through ${approachName(lim.approach).toLowerCase()}`
    : "an approach is still open";
  const why =
    coverage.level === score.sl.level
      ? "The two methods agree on this posture."
      : coverageHigher
        ? `Control coverage counts how much of the catalogue is built and ignores which attackers it stops; it rates this posture higher because the controls are broad, but ${open}.`
        : "Control coverage rates this posture lower: it has few controls overall, but the ones it has sit on the paths attackers use.";
  return (
    <p
      className="mt-1 border-t border-rule pt-1 text-[12px] leading-snug text-ink-2"
      data-testid="other-method"
      title={`${why} Switch above to score by ${SCORING_MODE_WORDS[other].by}.`}
    >
      Other method: <b className="text-ink">SL{there}</b> by {SCORING_MODE_WORDS[other].by} · {relation}
    </p>
  );
}

const SL_TERMS: readonly TermId[] = ["sl", "onlyJust"];

function SlBlock({ score, adversaryOc }: { score: PostureScore; adversaryOc: number }) {
  const { sl } = score;
  const lastChange = useUiStore((s) => s.lastChange);
  const [help, setHelp] = useState(false);
  return (
    <div key={lastChange?.seq ?? 0} className={`-mx-2 px-2 pt-1 pb-1 ${lastChange ? "sl5-pulse" : ""}`} data-testid="sl-block">
      <h2 className="cap flex items-center gap-1.5">
        You are <TermToggle terms={SL_TERMS} open={help} onToggle={() => setHelp(!help)} />
      </h2>
      {help && <TermDefinitions terms={SL_TERMS} />}
      <div className="mt-1 flex items-end gap-4">
        <div
          className="flex items-baseline gap-0.5 leading-none"
          title={slTitle(sl.value, sl.marginal)}
          aria-label={`Security level ${sl.level}${sl.marginal ? ", marginal" : ""}`}
          data-testid="sl-level"
        >
          <span className="text-[28px] font-normal text-ink-2">
            SL
          </span>
          <span className="text-[60px] font-light">
            {sl.level}
          </span>
        </div>
        {sl.level < 5 && (
          <div className="flex items-center gap-2 pb-3" title={slTitle(sl.value, sl.marginal)}>
            <ProgressTicks progress={sl.progress} />
            <span className="text-[12px] text-ink-2">toward SL{sl.level + 1}</span>
          </div>
        )}
      </div>
      <p className="mt-2 text-[14px] leading-snug" data-testid="sl-sentence">
        {levelSentence(sl.level, sl.marginal, adversaryOc)}
      </p>
    </div>
  );
}

/** Over budget is never folded away: blocks past the budget line are not
 * built, whatever their state says. One line, and a way to the budget. */
function BudgetWarning({ score }: { score: PostureScore }) {
  const setPanel = useUiStore((s) => s.setPanel);
  const playing = useSimulationStore((s) => s.playbackActive);
  const n = score.budgetExceededIds.size;
  if (n === 0 || playing) return null;
  return (
    <p className="border-l-2 border-signal pl-2 text-[13px] leading-snug" data-testid="budget-warning">
      <b>Over budget:</b> {n} {n === 1 ? "block is" : "blocks are"} past the budget line and not built.{" "}
      <button
        type="button"
        className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
        onClick={() => setPanel("parameters")}
      >
        Budget
      </button>
    </p>
  );
}

/** Everything but the three answers, folded. Collapsed by default; the
 * choice is remembered in this browser. */
function More({ children }: { children: ReactNode }) {
  const open = useUiStore((s) => s.moreOpen);
  const setOpen = useUiStore((s) => s.setMoreOpen);
  return (
    <section className="border-t border-rule pt-2" data-testid="rail-more">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="rail-more-body"
        onClick={() => setOpen(!open)}
        className="flex w-full items-baseline justify-between gap-3 py-1 text-left"
      >
        <span className="text-[14px] font-semibold">More</span>
        <span className="text-[12px] text-ink-2">
          {open ? "Hide" : "Next defense, budget, rogue AI, scoring"} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </span>
      </button>
      {open && (
        <div id="rail-more-body" className="mt-2 flex flex-col gap-4">
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * A public API and SL5: no cap rule, the outcome is still scored (D32, rows
 * 18 and 57), but the rail says what SL5 would take. The byte cap that makes
 * the hardened serving interface secure is also what stops it serving many
 * users, so SL5 with a public API waits on research; taking the top model off
 * the API skips it.
 */
function ServedNote({ score }: { score: PostureScore }) {
  if (!score.approaches.some((a) => a.id === "served" && a.active)) return null;
  return (
    <p
      className="border-l-2 border-rule-2 pl-2 text-[12px] leading-snug text-ink-2"
      data-testid="served-note"
      title="The hardened serving interface stays secure by capping how much each answer can carry, and that cap also stops it serving the public at scale. Doing both needs a control that makes up for it, which is still a research problem. Keeping the top model off the public API avoids the question."
    >
      <b className="text-ink">Served on a public API:</b> SL5 here needs research on serving at public scale (see
      Parameters).
    </p>
  );
}

function coverageSlTitle(value: number): string {
  return `Security level ${value.toFixed(2)} by control coverage: 0.3 × the weakest category + 0.7 × the average, as in v1`;
}

/** The coverage-mode headline: v1's level, programme completeness, shown as a
 * level plus progress like the other mode. */
function CoverageSlBlock({ coverage }: { coverage: CoverageLevel }) {
  const lastChange = useUiStore((s) => s.lastChange);
  const { level, progress, value } = coverage;
  return (
    <div key={lastChange?.seq ?? 0} className={`-mx-2 px-2 pt-1 pb-3 ${lastChange ? "sl5-pulse" : ""}`}>
      <div className="flex items-baseline justify-between">
        <span className="cap">You are</span>
        <span className="text-[12px] text-ink-2">by how much of the catalogue is built</span>
      </div>
      <div className="mt-1 flex items-end gap-4">
        <div
          className="flex items-baseline gap-0.5 leading-none"
          title={coverageSlTitle(value)}
          aria-label={`Security level ${level}, by control coverage`}
          data-testid="sl-level"
        >
          <span className="text-[28px] font-normal text-ink-2">
            SL
          </span>
          <span className="text-[60px] font-light">
            {level}
          </span>
        </div>
        <div className="min-w-0 pb-2">
          <div className="text-[15px] leading-tight font-medium">{completenessWord(value)} coverage</div>
          {level < 5 ? (
            <div className="mt-1.5 flex items-center gap-2" title={coverageSlTitle(value)}>
              <ProgressTicks progress={progress} />
              <span className="text-[12px] text-ink-2">toward SL{level + 1}</span>
            </div>
          ) : (
            <div className="mt-1 text-[12px] text-ink-2">the whole catalogue in place</div>
          )}
          <div className="mt-1 text-[12px] text-ink-2">
            {coverage.inPlace} of {coverage.total} controls in place
          </div>
        </div>
      </div>
    </div>
  );
}

/** Coverage mode's breakdown: each category's share of controls built, and
 * how many are in place. Percentages are allowed here, and only here: they
 * are shares of controls, not probabilities. */
function CoverageList({ coverage }: { coverage: CoverageLevel }) {
  return (
    <Section title="Coverage by category" aside="the v1 method">
      <p className="-mt-0.5 mb-1 text-[12px] leading-snug text-ink-2">
        Counts what you've built in each category. It ignores which attackers the controls stop.
      </p>
      <ol className="flex flex-col" data-testid="coverage-list" data-coverage-share>
        {coverage.categories.map((c) => (
          <li
            key={c.category}
            className="border-b border-rule py-1 last:border-b-0"
            title={`${CATEGORY_NAMES[c.category]}: ${c.score.toFixed(2)} on the 1–5 scale, weighted by how built each control is; strong counters count fully, partial-only ones about a third.${
              c.weakest ? " The weakest category, which the level weighs extra." : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="w-[92px] shrink-0 truncate text-[13px] font-medium">{CATEGORY_NAMES[c.category]}</span>
              <div className="h-[4px] min-w-0 flex-1 bg-tint">
                <div className="h-full rounded-full bg-ink-2" style={{ width: `${c.share * 100}%` }} />
              </div>
              <span className={`w-[118px] shrink-0 text-right text-[13px] font-medium ${c.weakest ? "text-signal-ink" : ""}`}>
                {coverageShareText(c.share)}
              </span>
            </div>
            <div className="pl-[100px] text-[12px] leading-snug text-ink-2">
              {c.inPlace} of {c.total} in place
              {c.weakest && <> · weakest, weighs extra</>}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function TierLadder({ score, adversaryOc }: { score: PostureScore; adversaryOc: number }) {
  const ocName = useSimulationStore((s) => s.ocDefinitions);
  const preset = presetFor(score.sl.bar);
  return (
    <Section
      title="Who gets through"
      terms={["oc", "contested", "bar"]}
      aside={
        <span title={`"Stops" means fewer than ${BAR_PRESET_WORDS[preset].ratio} of an attacker's campaigns succeed`}>
          {BAR_PRESET_WORDS[preset].label.toLowerCase()} bar
        </span>
      }
    >
      <ol className="flex flex-col" data-testid="tier-ladder">
        {score.tiers.map((t) => {
          const current = t.tier === adversaryOc;
          const lineAfter = t.tier === score.sl.level && score.sl.level > 0 && score.sl.level < 5;
          const def = ocName.find((d) => d.level === t.tier);
          return (
            <li key={t.tier} className={lineAfter ? "border-b border-ink-3" : ""}>
              <div
                className={`-mx-2 flex h-[25px] items-center gap-2 px-2 ${current ? "bg-tint" : ""}`}
                title={bandTitle(t.band, t.detail, `OC${t.tier} campaign success`)}
              >
                <span className={`w-[34px] text-[14px] font-medium ${current ? "text-signal-ink" : "text-ink"}`}>
                  OC{t.tier}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-ink-2" title={def?.name}>
                  {OC_NAMES[t.tier]}
                  {current && <span className="sr-only"> (your adversary)</span>}
                </span>
                {/* The cells repeat the band word; below 1200px the rail is
                    narrow, and the tier's name needs the room more. */}
                <span className="contents max-[1199px]:hidden">
                  <BandCells band={t.band} size={12} />
                </span>
                <span
                  className={`w-[118px] text-right text-[13px] font-medium ${t.band === "usually succeeds" ? "text-signal-ink" : "text-ink"}`}
                >
                  {t.band}
                </span>
              </div>
              {lineAfter && (
                <div className="flex justify-end pb-0.5 text-[12px] text-ink-2">your line · SL{score.sl.level} holds above</div>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

/**
 * What still gets through: the selected tier's easiest approach and its path,
 * step by step — the same path the Map and By stage draw when the path is on
 * (`shownApproach`), so the screen never shows two different paths. A story
 * beat can pin one of its scenarios' approaches instead.
 */
function GetsThrough({ score, adversaryOc }: { score: PostureScore; adversaryOc: number }) {
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const scenarios = useSimulationStore((s) => s.threatModel.scenarios);
  const focus = useUiStore((s) => s.focusApproach);
  const setFocus = useUiStore((s) => s.setFocusApproach);
  const playing = useSimulationStore((s) => s.playbackActive);
  const view = useUiStore((s) => s.catalogueView);
  const tab = useUiStore((s) => s.tab);
  const pathOn = useUiStore((s) => s.showPath || s.focusApproach !== null);
  const shown = shownApproach(score, focus);
  if (!shown) {
    return (
      <Section title="What still gets through">
        <p className="text-[14px]">Nothing: no approach is open to OC{adversaryOc}.</p>
      </Section>
    );
  }
  // The tier's band (the ladder) counts every approach an attacker can try;
  // this one alone can sit a band lower, so its own band is only on hover.
  const alone = bandWord(shown.p, score.sl.bar);
  const tierBand = score.tiers[adversaryOc - 1]?.band;
  const story = scenarios.find((s) => s.approach === shown.id);
  const vById = new Map(vectors.map((v) => [v.id, v]));
  const drawn = tab === "catalogue" && pathOn;
  const name = (
    <b className={tierBand === "usually fails" ? "text-ink" : "text-signal-ink"} title={`This approach alone: ${alone}`}>
      {approachName(shown.id, shown.name)}
    </b>
  );
  return (
    <Section
      title="What still gets through"
      terms={["approach", "attackPath", "stage"]}
      aside={
        drawn ? (
          view === "clusters" ? "drawn on the map" : "drawn By stage"
        ) : (
          <button
            type="button"
            className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
            onClick={() => {
              useUiStore.getState().setShowPath(true);
              useUiStore.getState().setCatalogueView("clusters");
            }}
            title="Draw this path on the map: each step marked on the block a defender would act on"
            data-testid="show-path-on-map"
          >
            show it on the map
          </button>
        )
      }
    >
      <p className="text-[15px] leading-snug" data-testid="gets-through">
        {focus === shown.id && (
          <span className="text-ink-2">
            {playing ? "From the story: " : "Picked in Approaches "}
            {!playing && (
              <button type="button" className="underline decoration-rule-2 underline-offset-2 hover:decoration-ink" onClick={() => setFocus(null)}>
                (clear)
              </button>
            )}
            {!playing && ": "}
          </span>
        )}
        {shown.adversary === "ai" ? (
          <>Your own model, if misaligned: its easiest way out is {name}.</>
        ) : tierBand === "usually fails" ? (
          <>
            OC{adversaryOc} usually fails. Its easiest way in would be {name}.
          </>
        ) : (
          <>
            OC{adversaryOc}'s easiest way in is {name}.
          </>
        )}
      </p>
      <ol className="mt-1.5 flex flex-col gap-0.5">
        {shown.path.map((step, i) => {
          const v = vById.get(step.vectorId);
          return (
            <li key={i} className="flex items-baseline gap-2 text-[13px] leading-snug">
              <span className="w-[54px] shrink-0 text-[12px] text-ink-3">{STAGE_SHORT[step.stage]}</span>
              <span className="min-w-0" title={v?.name}>
                {vectorName(step.vectorId, v?.name)}
                {step.counters.length === 0 && <span className="text-ink-2"> · nothing in the way</span>}
                {v?.needs_government && (
                  <span
                    className="ml-1.5 rounded-[2px] border border-rule-2 px-1 text-[12px] whitespace-nowrap"
                    title={v.needs_government_note ?? "No lab can stop this alone; government partnership relieves it"}
                  >
                    needs government
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {story && <p className="mt-1.5 text-[12px] text-ink-2">Told as a scenario in “{story.name}”.</p>}
    </Section>
  );
}

function NextDefense({ mode }: { mode: ScoringMode }) {
  const { analysis, stale } = useRecommendations(3);
  const highlightIds = useUiStore((s) => s.highlightIds);
  const setHighlight = useUiStore((s) => s.setHighlight);
  const openDetail = useUiStore((s) => s.openDetail);
  const setTab = useUiStore((s) => s.setTab);
  const playbackActive = useSimulationStore((s) => s.playbackActive);
  if (playbackActive) {
    return (
      <Section title="Next defense to fund">
        <p className="text-[13px] text-ink-2">Paused while a story plays.</p>
      </Section>
    );
  }
  return (
    <Section
      title="Next defense to fund"
      aside={stale ? "updating…" : analysis ? (mode === "coverage" ? "most coverage per $M" : "engine-ranked") : undefined}
    >
      {!analysis ? (
        <p className="text-[13px] text-ink-2">Ranking…</p>
      ) : analysis.candidates.length === 0 ? (
        <p className="text-[13px] text-ink-2">
          {mode === "coverage"
            ? "Nothing affordable adds coverage. Raise the budget in Parameters."
            : "Nothing affordable moves a tier. Raise the budget in Parameters."}
        </p>
      ) : (
        <ol className={`flex flex-col ${stale ? "opacity-60" : ""}`} data-testid="next-defense">
          {analysis.candidates.map((c) => {
            const ids = c.blockIds;
            const on = ids.every((id) => highlightIds.includes(id));
            const upfront = candidateUpfrontRange(c);
            const lead = c.block.dimensions.time_to_deploy_months;
            const narrows = c.narrowed[0]?.approach.id;
            return (
              <li key={c.block.id} className="border-b border-rule last:border-b-0">
                <div className={`-mx-2 flex items-start gap-2 px-2 py-1.5 ${on ? "bg-tint" : ""}`}>
                  <TypeBar type={c.block.defense_type} width={5} height={30} className="mt-0.5 shrink-0" />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    aria-pressed={on}
                    onClick={() => {
                      setTab("catalogue");
                      setHighlight(on ? [] : ids);
                    }}
                  >
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-[14px] font-medium">{blockName(c.block.id, c.block.name)}</span>
                      <span className="font-plex text-[12px] text-ink-3">{c.block.id}</span>
                    </span>
                    <span className="block text-[12px] leading-snug text-ink-2">
                      {upfront ? moneyRange(upfront.min, upfront.max) : "already funded"} · {leadTime(lead.min, lead.max)}
                      {mode === "coverage" ? (
                        <> · adds to {CATEGORY_NAMES[c.block.category]}</>
                      ) : (
                        narrows && <> · narrows {approachName(narrows)}</>
                      )}
                      {c.prerequisites.length > 0 && <> · with {c.prerequisites.map((b) => b.id).join(", ")}</>}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Details for ${blockName(c.block.id)}`}
                    className="mt-0.5 px-1 font-plex text-[12px] text-ink-2 hover:text-ink"
                    onClick={() => openDetail(c.block.id)}
                  >
                    ⋯
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

/** Programme completeness is the secondary line in paths mode. In coverage
 * mode it is the level itself, so only the budget is left here. */
function CompletenessAndBudget({ score, showCompleteness }: { score: PostureScore; showCompleteness: boolean }) {
  const budget = useSimulationStore((s) => s.sliders.budget_millions);
  const today = score.catalogue;
  const inPlace = today.filter((b) => isOperational(score.effectiveStates[b.id])).length;
  const unfunded = score.budgetExceededIds.size;
  const share = Math.min(1, score.spentMillions / Math.max(1, budget));
  return (
    <section className={`grid gap-5 border-t border-rule pt-3 ${showCompleteness ? "grid-cols-[1fr_1.15fr]" : "grid-cols-1"}`}>
      {showCompleteness && (
        <div title="Programme completeness: how much of today's catalogue is in place, by category. Breadth, not whether any tier holds.">
          <h2 className="cap">Program completeness</h2>
          <div className="mt-2 h-[4px] bg-tint">
            <div className="h-full rounded-full bg-ink-2" style={{ width: `${((score.programCompleteness - 1) / 4) * 100}%` }} />
          </div>
          <div className="mt-1.5 text-[13px] text-ink-2">
            <b className="text-ink">{completenessWord(score.programCompleteness)}</b> · {inPlace} of {today.length} in place
          </div>
        </div>
      )}
      <div>
        <h2 className="cap">Budget</h2>
        <div className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-[22px] leading-none">{money(score.spentMillions)}</span>
          <span className="text-[13px] text-ink-2">of {money(budget)}</span>
        </div>
        <div className="mt-1.5 h-[4px] bg-tint">
          <div className="h-full rounded-full bg-ink-2" style={{ width: `${share * 100}%` }} />
        </div>
        <div className="mt-1 text-[12px] text-ink-2">beyond today's posture</div>
        {unfunded > 0 && (
          <div className="mt-1 text-[12px] text-ink-2">
            <b className="text-ink">{unfunded}</b> {unfunded === 1 ? "block" : "blocks"} past the budget line, not built
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The rogue-AI meter: the lab's own model, misaligned, getting its weights out
 * or running its own jobs on lab compute. Outside the SL, which counts human
 * attackers only. Its main readout assumes the model is misaligned (it then
 * tries); the second line weighs that by how likely it is to be misaligned,
 * the setting in Parameters.
 */
function RogueAiMeter({ score }: { score: PostureScore }) {
  const rogue = score.rogueAi;
  const catalogue = useSimulationStore((s) => s.blocks);
  const approaches = useSimulationStore((s) => s.threatModel.approaches);
  const highlightIds = useUiStore((s) => s.highlightIds);
  const setHighlight = useUiStore((s) => s.setHighlight);
  const setTab = useUiStore((s) => s.setTab);
  const own = ownModelVectorIds(approaches);
  const ids = catalogue.filter((b) => rogueAiRole(b, own)).map((b) => b.id);
  const on = ids.length > 0 && ids.every((id) => highlightIds.includes(id));
  return (
    <div className="border-b border-rule pb-2" data-testid="rogue-ai-meter">
      <div
        className="flex h-[25px] items-center gap-2"
        title={
          bandTitle(rogue.band, rogue.detail, "If your own model is misaligned, it tries to get its weights out or run its own jobs on your compute") +
          ". Outside the SL, which counts human attackers only."
        }
      >
        <span className="min-w-0 flex-1 truncate text-[13px]">
          <b>Rogue AI</b> <span className="text-ink-2">if misaligned</span>
        </span>
        <BandCells band={rogue.band} size={12} />
        <span className={`w-[118px] text-right text-[13px] font-medium ${rogue.band === "usually succeeds" ? "text-signal-ink" : "text-ink"}`}>
          {rogue.band}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2 text-[12px] leading-snug text-ink-2">
        <span
          title={`How likely your model is misaligned (a setting in Parameters): ${misalignmentWord(rogue.misalignment).toLowerCase()}. Weighed by that, this year's chance it gets out or runs its own jobs: ${rogue.overallDetail}.`}
          data-testid="rogue-ai-overall"
        >
          Overall this year: <b className="text-ink">{rogue.overallDetail}</b>
        </span>
        <button
          type="button"
          aria-pressed={on}
          title="Mark the controls that also counter your own model, in the catalogue"
          className="shrink-0 underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
          onClick={() => {
            setTab("catalogue");
            setHighlight(on ? [] : ids);
          }}
        >
          {on ? "unmark controls" : "mark its controls"}
        </button>
      </div>
    </div>
  );
}

function Meters({ score }: { score: PostureScore }) {
  const leak = score.capabilityLeakage;
  const rows: { label: string; note: string; band: PostureScore["integrity"]["band"] | null; title: string }[] = [
    {
      label: "Leakage",
      note: "capability, via API",
      band: leak.active ? leak.band : null,
      title: leak.active
        ? bandTitle(leak.band, leak.detail, "Capability copied through the API, per campaign") +
          `. Copied since 2026: ${leak.cumulative < 0.2 ? "little" : leak.cumulative < 0.6 ? "a partial copy" : "most of the capability"}.`
        : "Off: the model is not served externally",
    },
    {
      label: "Integrity",
      note: "sabotage",
      band: score.integrity.band,
      title: bandTitle(score.integrity.band, score.integrity.detail, "Sabotage by your own model, overall this year"),
    },
  ];
  return (
    <Section title="Outside the SL">
      <RogueAiMeter score={score} />
      <ul className="mt-2 grid grid-cols-2 gap-3">
        {rows.map((r) => (
          <li key={r.label} className="min-w-0" title={r.title}>
            <div className="truncate text-[13px] font-medium">{r.label}</div>
            <div className="text-[12px] text-ink-2">{r.note}</div>
            {r.band ? (
              <div className="mt-1 flex flex-col gap-1">
                <BandCells band={r.band} size={10} />
                <span className="text-[13px] font-semibold">{r.band}</span>
              </div>
            ) : (
              <div className="mt-1 text-[13px] text-ink-2">off: not served</div>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** `present`: present mode keeps the story's box, your level and who gets
 * through, and drops the rest (More included). */
export function VerdictRail({ present = false }: { present?: boolean }) {
  const score = useScore();
  const adversaryOc = useSimulationStore((s) => s.adversaryOc);
  const mode = useSimulationStore((s) => s.scoringMode);
  const coverage = coverageLevel(score);
  // Always on screen: the story's caption while one plays, your level, who
  // gets through, what still gets through (and an over-budget line when it
  // applies). Everything else folds under "More".
  if (present) {
    return (
      <div className="flex flex-col gap-5 pt-4 pb-8" data-testid="verdict-rail" data-scoring-mode={mode} data-present>
        <StoryCaption />
        {mode === "coverage" ? <CoverageSlBlock coverage={coverage} /> : <SlBlock score={score} adversaryOc={adversaryOc} />}
        {mode === "paths" && <TierLadder score={score} adversaryOc={adversaryOc} />}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5 pt-4 pb-8" data-testid="verdict-rail" data-scoring-mode={mode}>
      <StoryCaption />
      {mode === "coverage" ? (
        <>
          <CoverageSlBlock coverage={coverage} />
          <CoverageList coverage={coverage} />
        </>
      ) : (
        <>
          <SlBlock score={score} adversaryOc={adversaryOc} />
          <TierLadder score={score} adversaryOc={adversaryOc} />
          <GetsThrough score={score} adversaryOc={adversaryOc} />
        </>
      )}
      <BudgetWarning score={score} />
      <More>
        <section className="flex flex-col gap-1">
          <ModeSwitch mode={mode} />
          <OtherMethod mode={mode} score={score} coverage={coverage} />
        </section>
        {mode === "paths" && <ServedNote score={score} />}
        <NextDefense mode={mode} />
        <CompletenessAndBudget score={score} showCompleteness={mode === "paths"} />
        <Meters score={score} />
      </More>
    </div>
  );
}
