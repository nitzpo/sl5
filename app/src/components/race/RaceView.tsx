import { useDeferredValue, useMemo } from "react";
import type { Block, BlockState } from "../../engine/types";
import { useSimulationStore } from "../../store/simulation";
import { usePostureInput } from "../../store/derived";
import { SCRIPTS } from "../../timelapse/scripts";
import { LONG_LEAD_MONTHS, maxAiShift, slOverYears, storySlSeries, threatFrontYear } from "../../model/race";
import { leadTime, slDecimal } from "../../model/words";
import { buildPaceOf, deployMonthsRange, NO_DEADLINE_MONTHS, schedulableDeployMonths } from "../../utils/decision-windows";
import { servingTriggerYear } from "../../engine/serving";
import { aiAfterTopRateOf } from "../../engine/ai-curve";
import { paceWord } from "../../model/words";
import { OC_LONG, blockName, isOperational } from "../../model/names";
import { TypeBarG } from "../marks/Marks";
import { typeColor } from "../marks/geometry";
import { formatYear } from "../../utils/format";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";

const W = 1060;
const LABEL_W = 250;
/** The lead-time chart runs to the end of the time axis. */
const AXIS_END = TIMELINE_END;
const ROW = 22;

/** What the race's lines read from the posture input: everything but the year. */
const RACE_INPUTS = [
  "blocks",
  "model",
  "blockStates",
  "advanceOrder",
  "sliders",
  "adversaryOc",
  "modelServedExternally",
] as const;

/**
 * The SL strip's lines. ~138 `scorePosture` runs (23 half-years × your posture
 * and five stories, ~150 ms), so they read a deferred copy of the inputs and are
 * memoised on the fields they use: never the year (every sample sets its own),
 * which is what changes on every playback frame and every scrub of the year
 * control. The story lines read your world but not your blocks, so a click
 * redraws only your line.
 */
function useRaceData() {
  const live = usePostureInput();
  // The lines score each year's serving themselves, so they read whether the
  // lab serves its model at all and the trigger, not the selected year's
  // resolved value.
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const liveTrigger = useSimulationStore((s) => s.servingTrigger);
  const input = useMemo(() => ({ ...live, modelServedExternally: servesIt }), [live, servesIt]);
  const deferred = useDeferredValue(input);
  const servingTrigger = useDeferredValue(liveTrigger);
  const { blocks, model, blockStates, advanceOrder, sliders, adversaryOc, modelServedExternally } = deferred;
  const mine = useMemo(
    () => slOverYears({ blocks, model, blockStates, advanceOrder, sliders, adversaryOc, modelServedExternally }, undefined, servingTrigger),
    [blocks, model, blockStates, advanceOrder, sliders, adversaryOc, modelServedExternally, servingTrigger]
  );
  const stories = useMemo(
    () =>
      SCRIPTS.filter((s) => s.type === "scripted").map((script) => ({
        id: script.id,
        name: script.name,
        // Each story's plan in YOUR world, so the lines compare like with like
        // as you change the bar, the AI pace, the build pace or serving.
        // (Played, a story pins the bar, AI pace and serving, as its captions
        // state fixed outcomes; see `storyWorld`.)
        samples: storySlSeries(script, {
          blocks,
          model,
          world: { sliders, modelServedExternally, servingTrigger, adversaryOc },
        }),
      })),
    [blocks, model, sliders, adversaryOc, modelServedExternally, servingTrigger]
  );
  // Behind only if a field the lines read is: a year change alone is not.
  const stale = RACE_INPUTS.some((k) => deferred[k] !== input[k]) || servingTrigger !== liveTrigger;
  return { mine, stories, stale };
}

function LeadBar({ block, x0, x1, xMax, xPace, y, landsLate, mayLandLate }: { block: Block; x0: number; x1: number; xMax: number; xPace: number; y: number; landsLate: boolean; mayLandLate: boolean }) {
  const h = 10;
  const rects =
    block.defense_type === "hard_stop"
      ? [{ x: x0, w: x1 - x0 }]
      : Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 6)) }, (_, k) => ({ x: x0 + k * 6, w: 4 }));
  return (
    <g>
      {block.defense_type === "hybrid" ? (
        <>
          <rect x={x0} y={y} width={x1 - x0} height={h / 2} fill={typeColor(block.defense_type)} />
          {Array.from({ length: Math.max(1, Math.floor((x1 - x0) / 6)) }, (_, k) => (
            <rect key={k} x={x0 + k * 6} y={y + h / 2 + 1} width={4} height={h / 2 - 1} fill={typeColor(block.defense_type)} />
          ))}
        </>
      ) : (
        rects.map((r, k) => <rect key={k} x={r.x} y={y} width={Math.max(1, Math.min(r.w, x1 - r.x))} height={h} fill={typeColor(block.defense_type)} />)
      )}
      {xMax > x1 && <rect x={x1 + 0.5} y={y + 0.5} width={xMax - x1 - 1} height={h - 1} fill="none" stroke="var(--ink)" />}
      {/* The build pace: where in the range this world's schedules put it. */}
      <rect x={xPace - 1} y={y - 3} width={2} height={h + 6} fill="var(--ink)" />

      {(landsLate || mayLandLate) && (
        <text
          x={xMax + 150 > W ? xMax - 6 : xMax + 6}
          y={y + 9}
          fontSize={12}
          fill={landsLate ? "var(--signal-ink)" : "var(--ink-2)"}
          fontWeight={landsLate ? 600 : 400}
          textAnchor={xMax + 150 > W ? "end" : "start"}
        >
          {landsLate ? "lands after the front" : "may land after the front"}
        </text>
      )}
    </g>
  );
}

/** The serving trigger on a time axis: the month the top model leaves the
 * public API (a world setting; `engine/serving.ts`). */
function ServingEvent({ x, y1, y2, labelY, year }: { x: number; y1: number; y2: number; labelY: number; year: number }) {
  const flip = x > W - 330;
  const LABEL_W = 172;
  return (
    <g data-testid="serving-event">
      <title>{`${formatYear(Math.round(year * 12) / 12)}: the top model leaves the public API (an outside trigger, set in Parameters)`}</title>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 3" />
      <rect x={flip ? x - 3 - LABEL_W : x + 3} y={labelY - 12} width={LABEL_W} height={16} fill="var(--paper)" />
      <text x={flip ? x - 6 : x + 6} y={labelY} fontSize={12} fontWeight={700} textAnchor={flip ? "end" : "start"} fill="var(--ink)">
        top model off the public API
      </text>
    </g>
  );
}

export function RaceView() {
  const blocks = useSimulationStore((s) => s.blocks);
  const states = useSimulationStore((s) => s.blockStates);
  const year = useSimulationStore((s) => s.year);
  const oc = useSimulationStore((s) => s.adversaryOc);
  const aiTimeline = useSimulationStore((s) => s.sliders.ai_timeline);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const pace = useSimulationStore((s) => buildPaceOf(s.sliders));
  const gov = useSimulationStore((s) => s.sliders.gov_cooperation);
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const { mine, stories, stale } = useRaceData();
  // Each bar's range in this world: the schedules' own months, which a
  // government partnership shortens for construction-type builds (B2).
  const range = (b: Block) => deployMonthsRange(b, gov);

  const afterTop = useSimulationStore((s) => aiAfterTopRateOf(s.sliders));
  const front = useMemo(
    () => threatFrontYear(aiTimeline, maxAiShift(vectors), undefined, afterTop),
    [aiTimeline, vectors, afterTop]
  );
  // The serving trigger as an event on the timeline: the month the top model
  // leaves the public API (none if it never does, or is never served).
  const leaves = servesIt ? servingTriggerYear(trigger, aiTimeline) : null;
  const start = Math.round(year * 12) / 12;
  const axis0 = Math.min(Math.floor(start), TIMELINE_START + 2);
  const x = (y: number) => LABEL_W + ((y - axis0) / (AXIS_END - axis0)) * (W - LABEL_W - 120);

  const longLead = blocks
    .filter((b) => !isOperational(states[b.id] as BlockState))
    .filter((b) => (states[b.id] ?? "not_started") !== "implementing")
    .filter((b) => range(b).max >= LONG_LEAD_MONTHS)
    .sort((a, b) => range(b).max - range(a).max)
    .slice(0, 14);
  const late = longLead.filter((b) => {
    const { min } = range(b);
    return front !== null && start + min / 12 > front + 1e-6;
  });
  const maybe = longLead.filter((b) => {
    const { max } = range(b);
    return front !== null && !late.includes(b) && start + Math.min(max, NO_DEADLINE_MONTHS) / 12 > front + 1e-6;
  });
  const chartH = 34 + longLead.length * ROW + 24;
  const frontX = front !== null ? Math.max(x(axis0), Math.min(x(AXIS_END), x(front))) : null;

  // SL strip.
  const S_W = W;
  const S_H = 150;
  const sx = (y: number) => LABEL_W + ((y - TIMELINE_START) / (TIMELINE_END - TIMELINE_START)) * (S_W - LABEL_W - 120);
  const sy = (v: number) => 12 + (1 - v / 5) * (S_H - 36);
  const minePts = mine.map((s) => `${sx(s.year).toFixed(1)},${sy(s.value).toFixed(1)}`).join(" ");
  // Story labels at the right edge, nudged apart so none overlap (14 units).
  const labelY = (() => {
    const order = stories.map((st, i) => ({ i, y: sy(st.samples[st.samples.length - 1].value) + 4 })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < order.length; k++) order[k].y = Math.max(order[k].y, order[k - 1].y + 14);
    const out: number[] = [];
    for (const o of order) out[o.i] = o.y;
    return out;
  })();

  return (
    <div className="pt-4 pb-6" data-testid="race-view">
      <div className="flex items-baseline justify-between gap-6">
        <h2 className="text-[22px] leading-tight font-semibold">The race</h2>
        <span className="text-[13px] text-ink-2">
          {oc >= 5 ? (
            <>
              OC5 is the top tier: AI only makes it faster in this simulator. Threat front shown: OC4 + AI = OC5
              {front !== null ? ` from ${formatYear(Math.round(front * 12) / 12)}` : ", not before 2036 on this AI timeline"}
            </>
          ) : (
            <>
              Threat front: OC{oc} + AI = OC{oc + 1} on code, credential and ML-stack attacks
              {front !== null ? ` from ${formatYear(Math.round(front * 12) / 12)}` : ", not before 2036 on this AI timeline"}
            </>
          )}
        </span>
      </div>
      <p className="mt-1 max-w-[780px] text-[13px] leading-snug text-ink-2">
        Long-lead defenses you have not started, as bars from today to operational (solid to the fastest estimate,
        outline to the slowest, the tick at this world's build pace: {paceWord(pace).toLowerCase()}; shape = type).{" "}
        {oc >= 5
          ? `OC5 is the top of RAND's scale, so AI gives it no new attack steps here. It gets a quarter of the lower tiers' lift as speed, which wears defenses down a little faster (our judgement, not RAND's), and like every tier it gets harder to catch as AI improves. The front is when AI lifts ${OC_LONG[4].toLowerCase()} (OC4) far enough on the most AI-sensitive attack vectors to count as OC5.`
          : `The front is when AI lifts ${OC_LONG[oc].toLowerCase()} far enough on the most AI-sensitive attack vectors to count as the next tier up.`}
      </p>
      {(late.length > 0 || maybe.length > 0) && (
        <p className="mt-2 text-[16px] font-semibold">
          {late.length > 0 && (
            <span className="text-signal-ink">
              {late.length === longLead.length ? `All ${late.length}` : `${late.length} of ${longLead.length}`} land after the front.{" "}
            </span>
          )}
          {maybe.length > 0 && (
            <span>
              {maybe.length} more {maybe.length === 1 ? "lands" : "land"} after it if {maybe.length === 1 ? "it runs" : "they run"} long.
            </span>
          )}
        </p>
      )}
      {late.length === 0 && maybe.length === 0 && longLead.length > 0 && (
        <p className="mt-2 text-[16px] font-semibold">Started now, every one of them lands before the front.</p>
      )}

      <svg viewBox={`0 0 ${W} ${chartH}`} className="mt-3 w-full" role="img" aria-label="Long-lead defenses against the threat front">
        {frontX !== null && <rect x={frontX} y={22} width={x(AXIS_END) - frontX} height={chartH - 46} fill="var(--signal-wash)" />}
        {Array.from({ length: AXIS_END - axis0 + 1 }, (_, i) => axis0 + i).map((y) => (
          <g key={y}>
            <line x1={x(y)} y1={22} x2={x(y)} y2={chartH - 24} stroke="var(--rule)" />
            <text x={x(y)} y={chartH - 8} textAnchor="middle" fontSize={12} className="font-plex" fill={y === Math.floor(start) ? "var(--ink)" : "var(--ink-3)"} fontWeight={y === Math.floor(start) ? 600 : 400}>
              {y}
            </text>
          </g>
        ))}
        <line x1={x(start)} y1={6} x2={x(start)} y2={chartH - 24} stroke="var(--ink)" strokeWidth={1.5} />
        <text x={x(start) - 5} y={16} textAnchor="end" fontSize={12} fontWeight={600} className="font-plex" fill="var(--ink)">
          start now
        </text>
        {frontX !== null && (
          <>
            <line x1={frontX} y1={6} x2={frontX} y2={chartH - 24} stroke="var(--signal)" strokeWidth={2.5} />
            <text x={frontX + 5} y={16} fontSize={12} fontWeight={700} className="font-plex" fill="var(--signal-ink)">
              threat front
            </text>
          </>
        )}
        {leaves !== null && leaves > axis0 && leaves <= AXIS_END && (
          <ServingEvent x={x(leaves)} y1={22} y2={chartH - 24} labelY={chartH - 28} year={leaves} />
        )}
        {longLead.map((b, i) => {
          const y = 34 + i * ROW;
          const { min, max } = range(b);
          const openEnded = max >= NO_DEADLINE_MONTHS;
          const x0 = x(start);
          const x1 = x(Math.min(AXIS_END, start + min / 12));
          const xMax = openEnded ? x(AXIS_END) : x(Math.min(AXIS_END, start + max / 12));
          const landsLate = front !== null && start + min / 12 > front + 1e-6;
          const mayLandLate = !landsLate && front !== null && (openEnded || start + max / 12 > front + 1e-6);
          const paced = schedulableDeployMonths(b, undefined, pace, gov);
          const xPace = x(Math.min(AXIS_END, start + paced / 12));
          return (
            <g key={b.id}>
              <title>{`${b.name} (${b.id}) — ${leadTime(Math.round(min), Math.round(max))}; ${formatYear(Math.round((start + paced / 12) * 12) / 12)} at this build pace${b.gov_accelerable && gov > 0 ? " and government partnership" : ""}`}</title>
              <TypeBarG type={b.defense_type} x={0} y={y - 1} w={5} h={14} />
              <text x={12} y={y + 10} fontSize={12} className="font-plex" fill="var(--ink-2)">
                {b.id}
              </text>
              <text x={70} y={y + 10} fontSize={13} fontWeight={600} fill="var(--ink)" style={{ fontStretch: "92%" }}>
                {blockName(b.id, b.name)}
                {(states[b.id] ?? "not_started") === "investing" ? " · under way" : ""}
              </text>
              <LeadBar block={b} x0={x0} x1={x1} xMax={xMax} xPace={xPace} y={y + 1} landsLate={landsLate} mayLandLate={mayLandLate} />
            </g>
          );
        })}
      </svg>

      <div className="mt-6 flex items-baseline justify-between border-t border-rule pt-3">
        <h3 className="cap">Your posture over time, held as it is</h3>
        <span className="text-[12px] text-ink-2">{stale ? "updating…" : "thin lines: the 1-minute stories"}</span>
      </div>
      <svg viewBox={`0 0 ${S_W} ${S_H}`} className="mt-2 w-full" role="img" aria-label="Security level over the years for the current posture">
        {[1, 2, 3, 4, 5].map((lv) => (
          <g key={lv}>
            <line x1={LABEL_W} y1={sy(lv)} x2={S_W - 120} y2={sy(lv)} stroke="var(--rule)" />
            <text x={LABEL_W - 8} y={sy(lv) + 4} textAnchor="end" fontSize={12} className="font-plex" fill="var(--ink-2)">
              SL{lv}
            </text>
          </g>
        ))}
        {Array.from({ length: TIMELINE_END - TIMELINE_START + 1 }, (_, i) => TIMELINE_START + i).map((y) => (
          <text key={y} x={sx(y)} y={S_H - 6} textAnchor="middle" fontSize={12} className="font-plex" fill="var(--ink-3)">
            {y}
          </text>
        ))}
        {stories.map((st, i) => (
          <g key={st.id}>
            <polyline points={st.samples.map((s) => `${sx(s.year).toFixed(1)},${sy(s.value).toFixed(1)}`).join(" ")} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
            <text x={sx(TIMELINE_END) + 8} y={labelY[i]} fontSize={12} fill="var(--ink-2)">
              {st.name}
            </text>
          </g>
        ))}
        <polyline points={minePts} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />
        {mine.map((s) => (
          <circle key={s.year} cx={sx(s.year)} cy={sy(s.value)} r={2.5} fill="var(--ink)">
            <title>{`${formatYear(s.year)}: SL${s.level}${s.marginal ? " (marginal)" : ""} — ${slDecimal(s.value)}`}</title>
          </circle>
        ))}
        <line x1={sx(start)} y1={8} x2={sx(start)} y2={S_H - 22} stroke="var(--ink)" strokeDasharray="2 3" />
        {leaves !== null && leaves <= TIMELINE_END && (
          <ServingEvent x={sx(leaves)} y1={8} y2={S_H - 22} labelY={S_H - 26} year={leaves} />
        )}
        <text x={12} y={sy(2.5)} fontSize={13} fontWeight={700} fill="var(--ink)">
          Your posture
        </text>
      </svg>
    </div>
  );
}
