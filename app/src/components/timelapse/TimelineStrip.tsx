import { useLayoutEffect, useMemo, useRef, useState, type RefObject, type SVGProps } from "react";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { SCRIPTS, STORY_START } from "../../timelapse/scripts";
import { storyEvents } from "../../timelapse/events";
import { maxAiShift, threatFrontYear, type SlSample } from "../../model/race";
import { sampleAt } from "../../model/timeline";
import { servingTriggerYear } from "../../engine/serving";
import { sl5PossibleWords, SL5_POSSIBLE_NOTE } from "../../model/sl5-possible";
import { formatYear } from "../../utils/format";
import { TIMELINE_END } from "../../utils/timeline";
import { useTimelineSeries, useWorldLines } from "./use-timeline-series";
import { StoryWords } from "./StoryWords";

/** Geometry, in CSS pixels: the strip is drawn at its measured width so its
 * text is real 12–13px text. One level is 16px, SL0 on the axis; while a story
 * plays its words take a row above, and a level is 12px, so the strip keeps
 * about the same height and the map doesn't jump. */
const GUTTER = 140;
const RIGHT = 16;
const TOP = 8;
const LEVEL = 16;
const LEVEL_STORY = 12;
const BELOW_AXIS = 22;

/** Text over the lines stays readable: a paper halo behind it. */
const HALO = { paintOrder: "stroke" as const, stroke: "var(--paper)", strokeWidth: 3, strokeLinejoin: "round" as const };

/** `remount`: measure again when the measured element comes back (the strip
 * unfolding on a taller window). */
function useClientWidth(remount: unknown): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // clientWidth, not the bounding box: it stays in the element's own CSS
    // pixels under present mode's zoom, which is what the SVG is drawn in.
    const measure = () => el.clientWidth > 0 && setW(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [remount]);
  return [ref, w];
}

/**
 * The timeline, always on screen under the map (v1's bottom panel, short;
 * one line on a short window, `folded`):
 * your posture's level from now to 2035 as AI lifts the attackers, the stories
 * as faint lines in your world, the threat front, when the top model leaves
 * the public API, and the earliest SL5 if everything started now. While a
 * story plays it shows that story instead, with its words on top. Clicking it
 * opens the full Timeline tab.
 *
 * New lines (a "with this change" ghost, say) are one more `levelLine` call.
 */
export function TimelineStrip({ folded = false }: { folded?: boolean }) {
  const active = usePlaybackStore((s) => s.activeScript);
  const year = useSimulationStore((s) => s.year);
  const sliders = useSimulationStore((s) => s.sliders);
  const servesIt = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const vectors = useSimulationStore((s) => s.threatModel.vectors);
  const setPanel = useUiStore((s) => s.setPanel);
  const present = useUiStore((s) => s.present);
  // The story as authored: playback holds a copy with its deployments written
  // out, and the series plans from the original.
  const script = active?.type === "scripted" ? (SCRIPTS.find((s) => s.id === active.id) ?? null) : null;
  const { samples, stale } = useTimelineSeries(script);
  const { lines } = useWorldLines(!active);
  const [ref, width] = useClientWidth(folded);

  const front = useMemo(() => threatFrontYear(sliders.ai_timeline, maxAiShift(vectors)), [sliders.ai_timeline, vectors]);
  const events = useMemo(() => (active ? storyEvents(active).filter((e) => e.message) : []), [active]);

  const LV = active ? LEVEL_STORY : LEVEL;
  const AXIS = TOP + 5 * LV;
  const y0 = STORY_START;
  const y1 = TIMELINE_END;
  const plotW = Math.max(160, width - GUTTER - RIGHT);
  const x = (yr: number) => GUTTER + ((Math.max(y0, Math.min(y1, yr)) - y0) / (y1 - y0)) * plotW;
  const yLevel = (v: number) => TOP + (5 - Math.max(0, Math.min(5, v))) * LV;
  const pts = (s: SlSample[]) => s.filter((p) => p.year >= y0 - 1e-9).map((p) => `${x(p.year).toFixed(1)},${yLevel(p.value).toFixed(1)}`).join(" ");
  const levelLine = (s: SlSample[], props: SVGProps<SVGPolylineElement>) => <polyline points={pts(s)} fill="none" strokeLinejoin="round" {...props} />;

  const now = Math.max(y0, Math.min(y1, year));
  const at = sampleAt(samples, now);
  const past = [...samples.filter((s) => s.year <= now), { year: now, value: at.value, level: 0, progress: 0, marginal: false }];
  const leaves = servesIt ? servingTriggerYear(trigger, sliders.ai_timeline) : null;
  const sl5 = !active && lines ? lines.sl5.year : undefined;
  const ticks = Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k);
  const every = plotW / (y1 - y0) < 44 ? 2 : 1;
  // The SL5 label is about 430px at 12px; past this it hangs left of its mark.
  const nearRight = (px: number) => px > GUTTER + plotW - 450;

  const summary = active
    ? `${active.name}: its level from ${y0} to ${y1}; now ${formatYear(now)}, SL${Math.floor(at.value + 1e-9)}. Open the full timeline.`
    : `Your level, held as it is, from ${y0} to ${y1}, with the stories in your world${sl5 !== undefined ? `; ${sl5PossibleWords(sl5)}` : ""}. Open the full timeline.`;

  if (folded) {
    // A short window (`use-short-window.ts`): one line, so the map keeps every
    // row of hexagons. The story's words while one plays, else your level in
    // words; a click opens the Timeline tab with the full chart.
    const lv = (yr: number) => `SL${Math.floor(sampleAt(samples, yr).value + 1e-9)}`;
    return (
      <div className="flex min-h-[34px] items-center gap-4 py-1" data-testid="timeline-strip" data-folded="">
        {active ? (
          <div className="flex min-w-0 flex-1 items-center" data-testid="strip-words">
            <StoryWords />
          </div>
        ) : (
          <p className={`min-w-0 flex-1 truncate text-[13px] leading-snug ${stale ? "opacity-70" : ""}`} title={summary}>
            <b className="font-semibold">Your level</b> <span className="text-ink-2">held as it is:</span> {lv(now)} now, {lv(2030)} in 2030,{" "}
            {lv(y1)} in {y1}
            {sl5 !== undefined && <span className="text-ink-2"> · {sl5PossibleWords(sl5)}</span>}
          </p>
        )}
        <button
          type="button"
          onClick={() => setPanel("timeline")}
          className="shrink-0 text-[13px] whitespace-nowrap text-ink-2 underline decoration-rule-2 underline-offset-2 hover:text-ink hover:decoration-ink"
          title="The full timeline: your level, the stories, the threat front"
        >
          Show the timeline ▴
        </button>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-1 pt-1.5 ${present ? "pb-1" : ""}`} data-testid="timeline-strip">
      {active && (
        <div className="flex min-h-[40px] items-start" data-testid="strip-words">
          <StoryWords size={present ? "lg" : "md"} />
        </div>
      )}
      <div
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label={summary}
        title="Open the full timeline"
        className={`group relative cursor-pointer rounded-[3px] outline-offset-2 hover:bg-tint/40 ${stale ? "opacity-70" : ""}`}
        onClick={() => setPanel("timeline")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setPanel("timeline");
          }
        }}
      >
        <svg width={width} height={AXIS + BELOW_AXIS} className="block" aria-hidden="true">
          {/* The gutter: what the line is, and the level scale. */}
          <text x={0} y={TOP + 10} fontSize={13} fontWeight={600} fill="var(--ink)">
            {active ? "The story's level" : "Your level"}
          </text>
          <text x={0} y={TOP + 26} fontSize={12} fill="var(--ink-2)">
            {active ? "solid: so far" : "held as it is"}
          </text>
          {!active && lines && (
            <text x={0} y={TOP + 42} fontSize={12} fill="var(--ink-2)">
              faint: the stories
            </text>
          )}
          <text x={0} y={AXIS - 2} fontSize={12} fill="var(--ink-2)" className="group-hover:underline">
            full timeline ▸
          </text>
          {[1, 2, 3, 4, 5].map((lv) => (
            <g key={lv}>
              <line x1={GUTTER} y1={yLevel(lv)} x2={GUTTER + plotW} y2={yLevel(lv)} stroke="var(--rule)" />
              {/* At 12px a level, every other label. */}
              {(!active || lv % 2 === 1) && (
                <text x={GUTTER - 6} y={yLevel(lv) + 4} textAnchor="end" fontSize={12} fill="var(--ink-2)">
                  SL{lv}
                </text>
              )}
            </g>
          ))}
          <line x1={GUTTER} y1={AXIS} x2={GUTTER + plotW} y2={AXIS} stroke="var(--rule-2)" />
          {ticks.map((yr) => {
            const labelled = (yr - y0) % every === 0 || Math.floor(now) === yr;
            const crowded = every === 2 && Math.floor(now) !== yr && Math.abs(yr - Math.floor(now)) === 1;
            const cur = Math.floor(now) === yr;
            return (
              <g key={yr}>
                <line x1={x(yr)} y1={AXIS} x2={x(yr)} y2={AXIS + 4} stroke="var(--ink-3)" />
                {labelled && !crowded && (
                  <text x={x(yr)} y={AXIS + 16} textAnchor={yr === y1 ? "end" : yr === y0 ? "start" : "middle"} fontSize={12} fill={cur ? "var(--ink)" : "var(--ink-2)"} fontWeight={cur ? 600 : 400}>
                    {yr}
                  </text>
                )}
              </g>
            );
          })}

          {/* Events across the plot: the threat front and the serving trigger. */}
          {front !== null && front >= y0 && front <= y1 && (
            <g data-testid="strip-threat-front">
              <line x1={x(front)} y1={TOP} x2={x(front)} y2={AXIS} stroke="var(--signal)" strokeWidth={1.5} />
              <text x={x(front) + 4} y={AXIS - 4} fontSize={12} fill="var(--signal-ink)" {...HALO}>
                threat front
              </text>
            </g>
          )}
          {leaves !== null && leaves >= y0 && leaves <= y1 && (
            <g data-testid="strip-serving-event">
              <line x1={x(leaves)} y1={TOP} x2={x(leaves)} y2={AXIS} stroke="var(--ink-2)" strokeDasharray="2 3" />
              <text x={x(leaves) + 4} y={AXIS - 18} fontSize={12} fill="var(--ink-2)" {...HALO}>
                off the public API
              </text>
            </g>
          )}

          {/* The lines. */}
          {active ? (
            <>
              {levelLine(samples, { stroke: "var(--ink-3)", strokeWidth: 1.5, strokeDasharray: "3 3" })}
              {levelLine(past, { stroke: "var(--ink)", strokeWidth: 2.5 })}
              {events.map((ev) => {
                const ex = x(ev.year);
                const reached = ev.year <= now + 1e-6;
                return (
                  <path key={ev.year} d={`M${ex - 4} ${AXIS + 1} L${ex + 4} ${AXIS + 1} L${ex} ${AXIS - 5} Z`} fill={reached ? "var(--ink)" : "var(--ink-3)"} />
                );
              })}
            </>
          ) : (
            <>
              {lines?.stories.map((st) => (
                <g key={st.id} data-testid="strip-story-line">
                  {levelLine(st.samples, { stroke: "var(--ink-3)", strokeWidth: 1, strokeOpacity: 0.55 })}
                </g>
              ))}
              {levelLine(samples, { stroke: "var(--ink)", strokeWidth: 2.5 })}
            </>
          )}

          {/* SL5 if everything started now. */}
          {sl5 !== undefined && (
            <g data-testid="strip-sl5">
              <title>{SL5_POSSIBLE_NOTE}</title>
              {sl5 !== null && <path d={`M${x(sl5)} ${TOP - 5} l5 5 l-5 5 l-5 -5 Z`} fill="var(--ink)" />}
              <text
                x={sl5 === null ? GUTTER + plotW : nearRight(x(sl5)) ? x(sl5) - 9 : x(sl5) + 9}
                y={TOP + 13}
                textAnchor={sl5 === null || nearRight(x(sl5)) ? "end" : "start"}
                fontSize={12}
                fill="var(--ink)"
                {...HALO}
              >
                {sl5PossibleWords(sl5)}
              </text>
            </g>
          )}

          {/* Now. */}
          <line x1={x(now)} y1={TOP} x2={x(now)} y2={AXIS} stroke="var(--ink-2)" />
          <circle cx={x(now)} cy={yLevel(at.value)} r={4} fill="var(--ink)" stroke="var(--paper)" strokeWidth={2} />
        </svg>
      </div>
    </div>
  );
}
