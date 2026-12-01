import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { useSimulationStore } from "../../store/simulation";
import { usePostureInput } from "../../store/derived";
import { SCRIPTS } from "../../timelapse/scripts";
import { storyEvents } from "../../timelapse/events";
import { maxAiShift, slOverYears, storySlSeries, storyYears, RACE_YEARS, type SlSample } from "../../model/race";
import { threatFrontYear } from "../../model/race";
import { bandPosition, sampleAt } from "../../model/timeline";
import { aiAfterTopRateOf, getAiCapability } from "../../engine/ai-curve";
import { bandWord } from "../../engine/threat-sl";
import { servingTriggerYear } from "../../engine/serving";
import { aiWord } from "../../model/words";
import { blockName } from "../../model/names";
import { formatYear } from "../../utils/format";
import { TIMELINE_END, TIMELINE_START } from "../../utils/timeline";
import type { TimeLapseScript } from "../../timelapse/types";

/** Lane geometry, in CSS pixels (the chart is drawn at its real width, so its
 * text is real 12–13px text). */
/** Lane titles sit at the left of the gutter, each lane's scale words at its
 * right, so neither crosses the lines. */
const GUTTER = 236;
const RIGHT = 20;
const LEVEL_H = 80;
const GAP = 8;
const BAND_H = 17;
const ATTACK_H = BAND_H * 3;
const AI_H = 18;
const AXIS_H = 18;
const TOP = 4;
const Y_LEVEL = TOP;
const Y_ATTACK = Y_LEVEL + LEVEL_H + GAP;
const Y_AI = Y_ATTACK + ATTACK_H + GAP;
const Y_AXIS = Y_AI + AI_H;
export const CHART_H = Y_AXIS + AXIS_H;

const BANDS = ["usually fails", "contested", "usually succeeds"] as const;

/**
 * The series: a playing story's level (its plan run to each half-year, in the
 * world it plays in), or, with no story, your posture held as it is, scored at
 * each half-year. Either way one `scorePosture` per sample (about 20), carrying
 * every tier's campaign chance, memoised on everything but the year, so a
 * playback frame or a year scrub costs nothing.
 */
function useTimelineSeries(script: TimeLapseScript | null): { samples: SlSample[]; stale: boolean } {
  const blocks = useSimulationStore((s) => s.blocks);
  const model = useSimulationStore((s) => s.threatModel);
  const sliders = useSimulationStore((s) => s.sliders);
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const story = useMemo(
    () =>
      script
        ? storySlSeries(script, {
            blocks,
            model,
            world: { sliders, modelServedExternally: servesIt, servingTrigger: trigger },
          })
        : null,
    [script, blocks, model, sliders, servesIt, trigger]
  );
  // Your posture: deferred, so a click repaints the catalogue and the rail
  // first. Never while a story plays (its frames change the block states).
  const live = usePostureInput();
  const deferred = useDeferredValue(live);
  const { blockStates, advanceOrder, adversaryOc } = deferred;
  const mine = useMemo(
    () =>
      script
        ? null
        : slOverYears(
            { blocks: deferred.blocks, model: deferred.model, blockStates, advanceOrder, sliders: deferred.sliders, adversaryOc, modelServedExternally: servesIt },
            RACE_YEARS,
            trigger
          ),
    [script, deferred.blocks, deferred.model, blockStates, advanceOrder, deferred.sliders, adversaryOc, servesIt, trigger]
  );
  return { samples: story ?? mine ?? [], stale: !script && (deferred.blockStates !== live.blockStates || deferred.sliders !== live.sliders) };
}

function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && setW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function LaneTitle({ y, title, note }: { y: number; title: string; note?: ReactNode }) {
  return (
    <text x={0} y={y} fontSize={13} fontWeight={600} fill="var(--ink)">
      {title}
      {note && (
        <tspan x={0} dy={16} fontSize={12} fontWeight={400} fill="var(--ink-2)">
          {note}
        </tspan>
      )}
    </text>
  );
}

/**
 * The timeline: your level, the selected attacker tier's chance of a
 * successful campaign against the three band words, and AI capability, on
 * one time axis. Three lanes, one scale each. While a story plays the lines
 * are solid up to now and faint after, its beats sit on the axis and its
 * caption heads the chart; without one it shows your posture held as it is.
 * Click to move the year (or the story) there.
 */
export function TimelineChart() {
  const active = usePlaybackStore((s) => s.activeScript);
  const setPlaybackT = usePlaybackStore((s) => s.setPlaybackT);
  const pbState = usePlaybackStore((s) => s.state);
  const pause = usePlaybackStore((s) => s.pause);
  const year = useSimulationStore((s) => s.year);
  const setYear = useSimulationStore((s) => s.setYear);
  const oc = useSimulationStore((s) => s.adversaryOc);
  const sliders = useSimulationStore((s) => s.sliders);
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const blocks = useSimulationStore((s) => s.blocks);
  // The script as authored: playback holds a copy with its deployments
  // written out, and the series plans from the original.
  const script = active?.type === "scripted" ? (SCRIPTS.find((s) => s.id === active.id) ?? null) : null;
  const { samples, stale } = useTimelineSeries(script);
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);

  // The world's AI curve, past 2030 too (`ai_after_2030`).
  const afterTop = useSimulationStore((s) => aiAfterTopRateOf(s.sliders));
  const aiAt = (yr: number) => getAiCapability(yr, sliders.ai_timeline, undefined, afterTop);
  const front = useMemo(
    () => threatFrontYear(sliders.ai_timeline, maxAiShift(vectors), undefined, afterTop),
    [sliders.ai_timeline, vectors, afterTop]
  );
  const events = useMemo(() => (active ? storyEvents(active) : []), [active]);
  const nameOf = useMemo(() => new Map(blocks.map((b) => [b.id, blockName(b.id, b.name)])), [blocks]);

  const y0 = script ? (storyYears(script)[0] ?? TIMELINE_START) : TIMELINE_START;
  const y1 = TIMELINE_END;
  const plotW = Math.max(200, width - GUTTER - RIGHT);
  const x = (yr: number) => GUTTER + ((yr - y0) / (y1 - y0)) * plotW;
  const yearAtX = (px: number) => Math.max(y0, Math.min(y1, y0 + ((px - GUTTER) / plotW) * (y1 - y0)));
  const yLevel = (v: number) => Y_LEVEL + (1 - Math.max(0, Math.min(5, v)) / 5) * LEVEL_H;
  const bar = sliders.sl_bar;
  const yAttack = (p: number) => Y_ATTACK + ATTACK_H - (bandPosition(p, bar) / 3) * ATTACK_H;
  // Scaled to the axis's highest value, so capability above 1 after 2030 stays in its band.
  const aiTop = Math.max(1, aiAt(y1));
  const yAi = (c: number) => Y_AI + AI_H - (c / aiTop) * (AI_H - 3);

  const now = Math.max(y0, Math.min(y1, year));
  const at = sampleAt(samples, now);
  const pastOnly = (pts: SlSample[]) => [...pts.filter((s) => s.year <= now)];
  const line = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const levelPts = (pts: SlSample[]) => pts.map((s) => ({ x: x(s.year), y: yLevel(s.value) }));
  const attackPts = (pts: SlSample[]) => pts.filter((s) => s.tierP).map((s) => ({ x: x(s.year), y: yAttack(s.tierP![oc - 1]) }));
  const past = [...pastOnly(samples), { year: now, value: at.value, tierP: at.tierP, level: 0, progress: 0, marginal: false }];
  const story = !!script;

  // AI capability as a filled area, monthly enough to look smooth.
  const aiYears = Array.from({ length: Math.round((y1 - y0) * 4) + 1 }, (_, i) => y0 + i / 4);
  const aiArea =
    `M${x(y0)},${Y_AI + AI_H} ` +
    aiYears.map((yr) => `L${x(yr).toFixed(1)},${yAi(aiAt(yr)).toFixed(1)}`).join(" ") +
    ` L${x(y1)},${Y_AI + AI_H} Z`;

  const leaves = servesIt ? servingTriggerYear(trigger, sliders.ai_timeline) : null;
  const nearest = hover === null ? null : samples.reduce<SlSample | null>((m, s) => (!m || Math.abs(s.year - hover) < Math.abs(m.year - hover) ? s : m), null);
  const yearTicks = Array.from({ length: Math.floor(y1) - Math.ceil(y0) + 1 }, (_, k) => Math.ceil(y0) + k);

  const moveTo = (yr: number) => {
    if (active) {
      const start = active.startYear ?? TIMELINE_START;
      setPlaybackT(Math.max(0, Math.min((active.endYear ?? TIMELINE_END) - start, yr - start)));
    } else {
      setYear(Math.round(yr));
    }
  };

  const summary = story
    ? `${script!.name}: your level, OC${oc}'s chance and AI capability from ${y0} to ${y1}; now ${formatYear(now)}, SL${Math.floor(at.value + 1e-9)}.`
    : `Your posture held as it is: your level, OC${oc}'s chance and AI capability from ${y0} to ${y1}.`;

  return (
    <div className="flex h-full flex-col" data-testid="timeline-chart">
      <div ref={ref} className={`relative min-h-0 flex-1 ${stale ? "opacity-70" : ""}`}>
        <svg
          width={width}
          height={CHART_H}
          className="block cursor-crosshair"
          role="img"
          aria-label={summary}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = e.clientX - r.left;
            setHover(px >= GUTTER ? yearAtX(px) : null);
          }}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = e.clientX - r.left;
            if (px < GUTTER) return;
            if (pbState === "playing") pause();
            moveTo(yearAtX(px));
          }}
        >
          {/* Lane titles. */}
          <LaneTitle y={Y_LEVEL + 13} title="Your level" note={story ? script!.name : "held as it is"} />
          <LaneTitle y={Y_ATTACK + 13} title={`OC${oc}'s chance`} note="of a successful campaign" />
          <LaneTitle y={Y_AI + 14} title="AI capability" />
          <text x={GUTTER - 8} y={Y_AI + 14} textAnchor="end" fontSize={12} fill="var(--ink-2)">
            {aiWord(aiAt(now)).toLowerCase()}
          </text>

          {/* Level lane: SL1–SL5 hairlines. */}
          {[1, 2, 3, 4, 5].map((lv) => (
            <g key={lv}>
              <line x1={GUTTER} y1={yLevel(lv)} x2={GUTTER + plotW} y2={yLevel(lv)} stroke="var(--rule)" />
              <text x={GUTTER - 8} y={yLevel(lv) + 4} textAnchor="end" fontSize={12} fill="var(--ink-2)">
                SL{lv}
              </text>
            </g>
          ))}
          <line x1={GUTTER} y1={Y_LEVEL + LEVEL_H} x2={GUTTER + plotW} y2={Y_LEVEL + LEVEL_H} stroke="var(--rule-2)" />

          {/* Attacker lane: three word bands, the worst at the top. */}
          {BANDS.map((b, i) => {
            const top = Y_ATTACK + ATTACK_H - (i + 1) * BAND_H;
            return (
              <g key={b}>
                <rect x={GUTTER} y={top} width={plotW} height={BAND_H} fill={i === 2 ? "var(--signal-wash)" : i === 1 ? "var(--tint)" : "transparent"} opacity={i === 1 ? 0.6 : 1} />
                <text x={GUTTER - 8} y={top + 12.5} textAnchor="end" fontSize={12} fill={i === 2 ? "var(--signal-ink)" : "var(--ink-2)"}>
                  {b}
                </text>
              </g>
            );
          })}
          <line x1={GUTTER} y1={Y_ATTACK + ATTACK_H} x2={GUTTER + plotW} y2={Y_ATTACK + ATTACK_H} stroke="var(--rule-2)" />

          {/* AI lane. */}
          <path d={aiArea} fill="var(--mid)" opacity={0.45} />
          <line x1={GUTTER} y1={Y_AI + AI_H} x2={GUTTER + plotW} y2={Y_AI + AI_H} stroke="var(--rule-2)" />

          {/* The axis. */}
          {yearTicks.map((yr) => {
            // On a narrow chart, label every other year (and always this one).
            const every = plotW / (y1 - y0) < 46 ? 2 : 1;
            const labelled = (yr - Math.ceil(y0)) % every === 0 || Math.floor(now) === yr;
            const crowded = every === 2 && Math.floor(now) !== yr && Math.abs(yr - Math.floor(now)) === 1;
            return (
              <g key={yr}>
                <line x1={x(yr)} y1={Y_AXIS} x2={x(yr)} y2={Y_AXIS + 4} stroke="var(--ink-3)" />
                {labelled && !crowded && (
                  <text x={x(yr)} y={Y_AXIS + 16} textAnchor={yr === y1 ? "end" : yr === y0 ? "start" : "middle"} fontSize={12} fill={Math.floor(now) === yr ? "var(--ink)" : "var(--ink-2)"} fontWeight={Math.floor(now) === yr ? 600 : 400}>
                    {yr}
                  </text>
                )}
              </g>
            );
          })}

          {/* Threat front and the serving trigger, across the lanes. */}
          {front !== null && front <= y1 && front >= y0 && (
            <g>
              <title>{`Threat front, ${formatYear(Math.round(front * 12) / 12)}: from here AI lifts an attacker on code, credential and ML-stack attacks by a whole tier.`}</title>
              <line x1={x(front)} y1={Y_LEVEL} x2={x(front)} y2={Y_AI + AI_H} stroke="var(--signal)" strokeWidth={1.5} />
              <text x={x(front) + 4} y={Y_LEVEL + LEVEL_H - 5} fontSize={12} fill="var(--signal-ink)">
                threat front
              </text>
            </g>
          )}
          {leaves !== null && leaves <= y1 && leaves >= y0 && (
            <g data-testid="serving-event-timeline">
              <title>{`${formatYear(Math.round(leaves * 12) / 12)}: the top model leaves the public API (an outside trigger, set in Parameters)`}</title>
              <line x1={x(leaves)} y1={Y_LEVEL} x2={x(leaves)} y2={Y_AI + AI_H} stroke="var(--ink-2)" strokeDasharray="2 3" />
              <text x={x(leaves) + 4} y={Y_LEVEL + 12} fontSize={12} fill="var(--ink-2)">
                off the public API
              </text>
            </g>
          )}

          {/* The lines: faint where a story is going, solid where it has been. */}
          {story && (
            <>
              <polyline points={line(levelPts(samples))} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="3 3" />
              <polyline points={line(attackPts(samples))} fill="none" stroke="var(--signal)" strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="3 3" />
            </>
          )}
          <polyline points={line(levelPts(story ? past : samples))} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinejoin="round" />
          <polyline points={line(attackPts(story ? past : samples))} fill="none" stroke="var(--signal)" strokeWidth={2} strokeLinejoin="round" />

          {/* Now. */}
          <line x1={x(now)} y1={Y_LEVEL} x2={x(now)} y2={Y_AXIS} stroke="var(--ink-2)" />
          <circle cx={x(now)} cy={yLevel(at.value)} r={4.5} fill="var(--ink)" stroke="var(--paper)" strokeWidth={2} />
          {at.tierP && <circle cx={x(now)} cy={yAttack(at.tierP[oc - 1])} r={4} fill="var(--signal)" stroke="var(--paper)" strokeWidth={2} />}

          {/* Story events on the axis: beats as triangles, builds as ticks. */}
          {events.map((ev) => {
            const ex = x(ev.year);
            const reached = ev.year <= now + 1e-6;
            const what = ev.message ?? `Starts: ${ev.deployments.map((id) => nameOf.get(id) ?? id).join(", ")}`;
            return (
              <g key={ev.year} data-testid="story-event">
                <title>{`${formatYear(ev.year)}: ${what}`}</title>
                {ev.message ? (
                  <path d={`M${ex - 5} ${Y_AXIS + 1} L${ex + 5} ${Y_AXIS + 1} L${ex} ${Y_AXIS - 7} Z`} fill={reached ? "var(--ink)" : "var(--ink-3)"} />
                ) : (
                  <line x1={ex} y1={Y_AXIS - 5} x2={ex} y2={Y_AXIS} stroke={reached ? "var(--ink)" : "var(--ink-3)"} strokeWidth={1.5} />
                )}
              </g>
            );
          })}

          {/* Hover crosshair. */}
          {hover !== null && (
            <line x1={x(hover)} y1={Y_LEVEL} x2={x(hover)} y2={Y_AXIS} stroke="var(--ink-3)" strokeDasharray="1 2" pointerEvents="none" />
          )}
        </svg>
        {hover !== null && nearest && (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-[3px] border border-rule-2 bg-paper px-2 py-1 text-[12px] leading-snug shadow-sm"
            style={{ left: Math.min(width - 190, Math.max(GUTTER, x(hover) + 10)) }}
            data-testid="timeline-tooltip"
          >
            <div className="font-semibold">{formatYear(nearest.year)}</div>
            <div>
              SL{nearest.level}
              {nearest.marginal ? ", only just" : ""}
            </div>
            {nearest.tierP && (
              <div>
                OC{oc}: {bandWord(nearest.tierP[oc - 1], bar)}
              </div>
            )}
            <div className="text-ink-2">AI: {aiWord(aiAt(nearest.year)).toLowerCase()}</div>
          </div>
        )}
      </div>
    </div>
  );
}
