// A story's caption stays on screen until the next one, so the level it
// states has to hold while it is up, not only on the month it appears. The
// first caption of the Proactive Program says "SL2, only just" in 2026 and
// stays up until mid-2027 while AI tips the rail to SL1 in Oct 2026 (the UX
// review, 30 Nov 2026). A level may change in the last months before the next
// caption (that caption is usually about the change), not earlier, except for
// a single month: where a tier sits right on the bar, a programme landing can
// lift the level for a month before AI takes it back.
//
// Each story plays in its own world (`storyWorld`): the pinned bar and AI, its
// own sliders, and for a story budgeted at its plan's cost (the Crash Program)
// that cost, which only the catalogue knows. Until Dec 2026 this test built
// the world from the script's `sliderOverrides` alone, which scored the Crash
// Program at the default $1B budget.
import { describe, it, expect } from "vitest";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../../src/timelapse/compute-script-state";
import { scheduleOptionsFor } from "../../src/timelapse/plan";
import { scorePosture } from "../../src/engine/posture";
import { DEFAULT_SLIDERS } from "../../src/store/simulation";
import { storyWorld } from "../../src/timelapse/story-world";
import { TIMELINE_END, quantizeYear } from "../../src/utils/timeline";
import { loadBlocks, loadModel } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();

/** Months before the next caption in which the level may already change. */
const LEAD_MONTHS = 6;

/** Story id → the years of captions known to outlast their level. Empty since
 * the captions were recomputed in Dec 2026 (`npm run story-trace`); keep it so. */
const KNOWN_STALE: Record<string, number[]> = {};

describe("a story's caption holds while it is on screen", () => {
  for (const s of SCRIPTS.filter((x) => x.type === "scripted")) {
    it(`${s.id}: each level a caption states lasts until shortly before the next caption`, () => {
      const { sliders } = storyWorld(s, { sliders: DEFAULT_SLIDERS }, blocks);
      const opts = scheduleOptionsFor(sliders, undefined, { model, modelServedExternally: true });
      const order = scriptAdvanceOrder(s, blocks, opts);
      const anns = s.annotations ?? [];
      anns.forEach((a, i) => {
        const claim = a.message.match(/\bSL(\d)\b/);
        if (!claim || KNOWN_STALE[s.id]?.includes(a.atYear)) return;
        const until = (anns[i + 1]?.atYear ?? s.endYear ?? TIMELINE_END) - LEAD_MONTHS / 12;
        const off: string[] = [];
        for (let m = 0; a.atYear + m / 12 < until - 1e-9; m++) {
          const year = quantizeYear(a.atYear + m / 12);
          const score = scorePosture({
            blocks,
            model,
            blockStates: computeScriptBlockStates(s, year, blocks, opts),
            advanceOrder: order,
            year,
            sliders,
            adversaryOc: 4,
            modelServedExternally: true,
          });
          if (score.sl.level !== Number(claim[1])) off.push(`${year.toFixed(2)}: SL${score.sl.level}`);
        }
        expect(off.length, `${s.id}, caption of ${a.atYear} (“SL${claim[1]}”) while the rail shows ${off.join(", ")}`).toBeLessThanOrEqual(1);
      });
    });
  }
});
