import { useMemo } from "react";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { useSimulationStore } from "../../store/simulation";
import { SCRIPTS } from "../../timelapse/scripts";
import { maxAiShift, storySlSeries, threatFrontYear } from "../../model/race";
import { servingTriggerYear } from "../../engine/serving";
import { formatYear } from "../../utils/format";
import { TIMELINE_END } from "../../utils/timeline";

const W = 1060;
const H = 118;
const LEFT = 44;
const RIGHT = 70;
const TOP = 8;
const BOTTOM = 20;

/**
 * The playing story's security level over the years, under the catalogue: the
 * line drawn solid up to the playhead and faint after it, so you watch the
 * level climb as the blocks land above. Scored in the world the story plays
 * in (the store holds it while a story runs), so it agrees with the rail.
 */
export function StoryTrack() {
  const active = usePlaybackStore((s) => s.activeScript);
  const blocks = useSimulationStore((s) => s.blocks);
  const model = useSimulationStore((s) => s.threatModel);
  const sliders = useSimulationStore((s) => s.sliders);
  const served = useSimulationStore((s) => s.modelServedExternally);
  const trigger = useSimulationStore((s) => s.servingTrigger);
  const year = useSimulationStore((s) => s.year);

  // The script as authored: playback holds a copy with its deployments written
  // out, and storySlSeries plans from the original.
  const script =
    active?.type === "scripted"
      ? (SCRIPTS.find((s) => s.id === active.id) ?? null)
      : null;
  const samples = useMemo(
    () =>
      script
        ? storySlSeries(script, {
            blocks,
            model,
            world: {
              sliders,
              modelServedExternally: served,
              servingTrigger: trigger,
            },
          })
        : [],
    [script, blocks, model, sliders, served, trigger],
  );
  const front = useMemo(
    () => threatFrontYear(sliders.ai_timeline, maxAiShift(model.vectors)),
    [sliders.ai_timeline, model.vectors],
  );

  if (!script || samples.length < 2) return null;

  const y0 = samples[0].year;
  const x = (y: number) =>
    LEFT + ((y - y0) / (TIMELINE_END - y0)) * (W - LEFT - RIGHT);
  const sy = (v: number) =>
    TOP + (1 - Math.max(0, Math.min(5, v)) / 5) * (H - TOP - BOTTOM);
  const pt = (s: { year: number; value: number }) =>
    `${x(s.year).toFixed(1)},${sy(s.value).toFixed(1)}`;

  // The level now: interpolate between the half-year samples around the playhead.
  const now = Math.max(y0, Math.min(TIMELINE_END, year));
  const i = Math.max(0, samples.findIndex((s) => s.year > now) - 1);
  const a = samples[Math.min(i, samples.length - 1)];
  const b = samples[Math.min(i + 1, samples.length - 1)];
  const t = b.year > a.year ? (now - a.year) / (b.year - a.year) : 0;
  const valueNow = a.value + (b.value - a.value) * Math.max(0, Math.min(1, t));
  const past = [
    ...samples.filter((s) => s.year <= now),
    { year: now, value: valueNow },
  ];
  const leaves = served
    ? servingTriggerYear(trigger, sliders.ai_timeline)
    : null;

  return (
    <div
      className="shrink-0 border-t border-ink pt-1.5"
      aria-label={`${script.name}: security level over time`}
    >
      <div className="flex items-baseline justify-between">
        <span className="cap">Security level over time · {script.name}</span>
        <span className="text-[12px] text-ink-2">
          {formatYear(now)}: <b className="text-ink">SL{valueNow.toFixed(1)}</b>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full"
        role="img"
        aria-label={`Security level from ${y0} to ${TIMELINE_END}; now SL${valueNow.toFixed(1)}`}
      >
        {[1, 2, 3, 4, 5].map((lv) => (
          <g key={lv}>
            <line
              x1={LEFT}
              y1={sy(lv)}
              x2={W - RIGHT}
              y2={sy(lv)}
              stroke="var(--rule)"
            />
            <text
              x={LEFT - 6}
              y={sy(lv) + 4}
              textAnchor="end"
              fontSize={11}
              className="font-plex"
              fill="var(--ink-2)"
            >
              SL{lv}
            </text>
          </g>
        ))}
        {Array.from(
          { length: TIMELINE_END - Math.ceil(y0) + 1 },
          (_, k) => Math.ceil(y0) + k,
        ).map((yr) => (
          <text
            key={yr}
            x={x(yr)}
            y={H - 5}
            textAnchor="middle"
            fontSize={11}
            className="font-plex"
            fill="var(--ink-3)"
          >
            {yr}
          </text>
        ))}
        {front !== null && front <= TIMELINE_END && (
          <g>
            <line
              x1={x(Math.max(y0, front))}
              y1={TOP}
              x2={x(Math.max(y0, front))}
              y2={H - BOTTOM}
              stroke="var(--signal)"
              strokeWidth={1.5}
            />
            <text
              x={x(Math.max(y0, front)) + 4}
              y={TOP + 10}
              fontSize={11}
              className="font-plex"
              fill="var(--signal-ink)"
            >
              threat front
            </text>
          </g>
        )}
        {leaves !== null && leaves <= TIMELINE_END && leaves >= y0 && (
          <g>
            <line
              x1={x(leaves)}
              y1={TOP}
              x2={x(leaves)}
              y2={H - BOTTOM}
              stroke="var(--ink)"
              strokeDasharray="1 3"
            />
            <text
              x={x(leaves) + 4}
              y={H - BOTTOM - 4}
              fontSize={11}
              className="font-plex"
              fill="var(--ink-2)"
            >
              off the public API
            </text>
          </g>
        )}
        {/* Where the story goes, faint; where it has been, solid. */}
        <polyline
          points={samples.map(pt).join(" ")}
          fill="none"
          stroke="var(--ink-3)"
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />
        <polyline
          points={past.map(pt).join(" ")}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <line
          x1={x(now)}
          y1={TOP}
          x2={x(now)}
          y2={H - BOTTOM}
          stroke="var(--ink)"
          strokeDasharray="2 3"
        />
        <circle cx={x(now)} cy={sy(valueNow)} r={4.5} fill="var(--ink)" />
        {samples.map((s) => (
          <circle
            key={s.year}
            cx={x(s.year)}
            cy={sy(s.value)}
            r={6}
            fill="transparent"
          >
            <title>{`${formatYear(s.year)}: SL${s.level}${s.marginal ? " (marginal)" : ""} — ${s.value.toFixed(2)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
