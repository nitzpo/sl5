import type { AiAfter2030, AiCapabilityCurve } from "./types";

const DEFAULT_CURVE: AiCapabilityCurve = {
  default_curve: [
    { year: 2024, capability: 0.0 },
    { year: 2025, capability: 0.15 },
    { year: 2026, capability: 0.35 },
    { year: 2027, capability: 0.65 },
    { year: 2028, capability: 0.82 },
    { year: 2029, capability: 0.93 },
    { year: 2030, capability: 1.0 },
    // The axis runs to 2035 (utils/timeline.ts). The curve's top is 1.0 in
    // 2030, the top of the simulator's scale. What happens after it is a world
    // setting (`Sliders.ai_after_2030`, below): with "flat" it stays at this
    // point to 2035 and beyond; with "rising" (the default since Nov 2026) it
    // keeps climbing past it at `AI_AFTER_TOP_RATES.rising` a year, and this
    // point is not read.
    { year: 2035, capability: 1.0 },
  ],
  optimistic_multiplier: 0.7,
  pessimistic_multiplier: 1.5,
};

/**
 * AI capability's rise per effective year after the curve's top (1.0 in 2030
 * on the default pace), by the `ai_after_2030` option (B5, Nov 2026):
 *
 * - `rising` (the default): 1/12 a year, half the 2024–30 average rise of
 *   1/6, so 1.08 in 2031, 1.25 in 2033, about 1.42 in 2035. Compute growth of
 *   about 4x a year is feasible to about 2030 and power-bound after it, and
 *   the time horizon of AI agents grows roughly in proportion to compute; that
 *   reading gives 0.4–0.7 of the pre-2030 rate, and half sits inside it. The
 *   rate was fixed before any result was measured.
 * - `flat`: 0, capability stays at the top (the model before Nov 2026).
 *
 * Capability above 1 is "more than the scale's top", not a new tier: the
 * attacker's effective tier stays capped at OC5 (`effectiveTier`), the lift
 * above it counts only as speed (`ABOVE_TOP_SPEED_SHARE` in vector-model.ts),
 * and every use of it that could leave its range is clamped (detection q,
 * `aiDegradation`, the AC band).
 */
export const AI_AFTER_TOP_RATES: Readonly<Record<AiAfter2030, number>> = { rising: 1 / 12, flat: 0 };

/** The option a world without one reads as (`Sliders.ai_after_2030`). */
export const DEFAULT_AI_AFTER_2030: AiAfter2030 = "rising";

export function isAiAfter2030(value: unknown): value is AiAfter2030 {
  return value === "rising" || value === "flat";
}

/** A world's rise per year after the top, from its `ai_after_2030` option
 * (absent or unknown: the default). `EngineOverrides.aiAfterTopRate` wins
 * over it where the engine reads it (`aiCapabilityFor`). */
export function aiAfterTopRateOf(sliders: { ai_after_2030?: unknown } | undefined): number {
  const mode = sliders?.ai_after_2030;
  return AI_AFTER_TOP_RATES[isAiAfter2030(mode) ? mode : DEFAULT_AI_AFTER_2030];
}

/**
 * Interpolate AI capability for a given year, adjusted by the AI timeline slider.
 * Slider: 0 = pessimistic (slower), 0.5 = default, 1 = optimistic (faster).
 *
 * The slider runs the same curve on a faster or slower clock, so each variant
 * reaches the top at its own year (about 2028 optimistic, 2030 default, 2033
 * pessimistic). After that `afterTopRate` says what it does: it rises by that
 * much per effective year (the slider's clock), without bound, from the first
 * point at the top. At 0 (the default here) it is flat from the top: past the
 * last point the capability is the last point's, never extrapolated or
 * wrapped. The engine passes the world's rate (`aiAfterTopRateOf`); a caller
 * that passes none gets the flat curve.
 */
export function getAiCapability(
  year: number,
  aiTimelineSlider: number = 0.5,
  curve: AiCapabilityCurve = DEFAULT_CURVE,
  afterTopRate: number = 0
): number {
  // Adjust the effective year based on slider
  // Optimistic: time moves faster (multiply elapsed years)
  // Pessimistic: time moves slower
  const baseYear = curve.default_curve[0].year;
  const elapsed = year - baseYear;

  let timeMultiplier: number;
  if (aiTimelineSlider >= 0.5) {
    // 0.5→1.0 maps to 1.0→(1/optimistic_multiplier)
    const t = (aiTimelineSlider - 0.5) * 2;
    timeMultiplier = 1.0 + t * (1.0 / curve.optimistic_multiplier - 1.0);
  } else {
    // 0.0→0.5 maps to (1/pessimistic_multiplier)→1.0
    const t = aiTimelineSlider * 2;
    timeMultiplier = 1.0 / curve.pessimistic_multiplier + t * (1.0 - 1.0 / curve.pessimistic_multiplier);
  }

  const effectiveYear = baseYear + elapsed * timeMultiplier;

  // Interpolate on the curve
  const points = curve.default_curve;
  // Past the year the curve first reaches its top, rise linearly at
  // `afterTopRate` per effective year.
  if (afterTopRate > 0) {
    const top = Math.max(...points.map((p) => p.capability));
    const topYear = points.find((p) => p.capability >= top)!.year;
    if (effectiveYear > topYear) return top + afterTopRate * (effectiveYear - topYear);
  }
  if (effectiveYear <= points[0].year) return points[0].capability;
  if (effectiveYear >= points[points.length - 1].year)
    return points[points.length - 1].capability;

  for (let i = 0; i < points.length - 1; i++) {
    if (effectiveYear >= points[i].year && effectiveYear <= points[i + 1].year) {
      const t =
        (effectiveYear - points[i].year) /
        (points[i + 1].year - points[i].year);
      return points[i].capability + t * (points[i + 1].capability - points[i].capability);
    }
  }

  return 0;
}
