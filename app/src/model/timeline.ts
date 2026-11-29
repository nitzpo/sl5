import { SUCCEEDS_ABOVE } from "../engine/threat-sl";
import type { SlSample } from "./race";

/**
 * The timeline chart's scales. The attacker's chance is drawn against the
 * three band words, not a percentage axis: each band gets the same height and
 * the line moves through a band in proportion to where the chance sits
 * between the band's edges. Position 0 is certain failure, 3 certain success;
 * the bands' edges are the bar (fails | contested) and SUCCEEDS_ABOVE
 * (contested | succeeds), the same rule as `bandWord`.
 */
export function bandPosition(p: number, bar: number): number {
  const q = Math.max(0, Math.min(1, p));
  if (q < bar) return bar > 0 ? q / bar : 0;
  if (q <= SUCCEEDS_ABOVE) return 1 + (q - bar) / Math.max(1e-9, SUCCEEDS_ABOVE - bar);
  return 2 + (q - SUCCEEDS_ABOVE) / Math.max(1e-9, 1 - SUCCEEDS_ABOVE);
}

/** The sample values at `year`, linearly between the samples around it. */
export function sampleAt(samples: SlSample[], year: number): { value: number; tierP: number[] | undefined } {
  if (samples.length === 0) return { value: 0, tierP: undefined };
  if (year <= samples[0].year) return { value: samples[0].value, tierP: samples[0].tierP };
  const last = samples[samples.length - 1];
  if (year >= last.year) return { value: last.value, tierP: last.tierP };
  const i = samples.findIndex((s) => s.year > year) - 1;
  const a = samples[i];
  const b = samples[i + 1];
  const t = (year - a.year) / (b.year - a.year);
  const tierP = a.tierP && b.tierP ? a.tierP.map((p, k) => p + (b.tierP![k] - p) * t) : a.tierP;
  return { value: a.value + (b.value - a.value) * t, tierP };
}
