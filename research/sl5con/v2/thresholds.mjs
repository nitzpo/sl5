// Break-even values: where each top parameter flips a calibration target.
//   node scripts/tornado/thresholds.mjs
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const APP_DIR = path.join(import.meta.dirname, "../..");
async function outputs({ knobs = {}, data = {} } = {}) {
  const { stdout } = await run("node", ["scripts/run-ts.mjs", "scripts/tornado/outputs.ts"], {
    cwd: APP_DIR,
    env: { ...process.env, SL5_KNOBS: JSON.stringify(knobs), SL5_DATA: JSON.stringify(data) },
  });
  return JSON.parse(stdout.split("\n").find((l) => l.startsWith("@@RESULT ")).slice(9));
}

/** Bisection on x in [a, b] for the flip of pred(outputs(cfg(x))); pred(a) assumed true. */
async function flip(cfg, pred, a, b, iters = 9) {
  const pa = pred(await outputs(cfg(a)));
  const pb = pred(await outputs(cfg(b)));
  if (pa === pb) return `no flip in [${a}, ${b}] (pred=${pa})`;
  for (let i = 0; i < iters; i++) {
    const m = (a + b) / 2;
    if (pred(await outputs(cfg(m))) === pa) a = m;
    else b = m;
  }
  return ((a + b) / 2).toFixed(3);
}

const yr = (v) => (v === null ? 2041 : v);
const fullSL4 = (r) => r.O5_full2030 >= 4;
const fullSL5 = (r) => r.O5_full2030 >= 5;
const proSL4by2030 = (r) => r.O2_pro2030 >= 4;
const proSL4sBy = (y) => (r) => yr(r.O2_proSL4s) <= y;
const base26SL2 = (r) => r.O1_base2026 >= 2;
const crashSL4by2030 = (r) => yr(r.O3_crashSL4) <= 2030;
const crashSL5by2030 = (r) => yr(r.O3_crashSL5f) <= 2030;
const crashSL5ever = (r) => r.O3_crashSL5f !== null;
const crash26SL4by2030 = (r) => yr(r.x.crash26_SL4) <= 2030;
const reactSL3 = (r) => r.O4_react2030 >= 3;

const K = (name) => (x) => ({ knobs: { [name]: x } });
const S = (name) => (x) => ({ data: { sliders: { [name]: x } } });
const det = (m) => ({ knobs: { DETECTION_BLOCKS: { "DET-01": 0.4 * m, "DEC-01": 0.1 * m } } });
const ladder = (m) => ({ knobs: { LADDER: [0.8, 0.9, 0.95].map((r) => 1 - (1 - r) * m) } }); // m<1 weaker
const p25 = (s) => ({ knobs: { SCORE_TO_P: { 1: 0.02, 2: 0.3 + s, 3: 0.5 + s, 4: 0.7 + s, 5: Math.min(1, 0.9 + s) } } });
const lead = (m) => ({ data: { leadTime: { all: m } } });
const leadR = (m) => ({ data: { leadTime: { research: m } } });
const vx = (p) => ({ data: { structuralP: p } });
const shift = (m) => ({ data: { aiShift: { mult: m, cap: 1 } } });

const checks = [
  ["sl_bar: full catalogue SL4 (2030) from", S("sl_bar"), fullSL4, 0.33, 0.2],
  ["sl_bar: full catalogue SL5 (2030) from", S("sl_bar"), fullSL5, 0.33, 0.2],
  ["sl_bar: Crash SL5 by 2030 from", S("sl_bar"), crashSL5by2030, 0.33, 0.2],
  ["sl_bar: Proactive SL4 by 2030 from", S("sl_bar"), proSL4by2030, 0.33, 0.2],
  ["sl_bar: baseline 2026 SL2 down to", S("sl_bar"), base26SL2, 0.33, 0.1],
  ["sl_bar: Crash SL4 by 2030 down to", S("sl_bar"), crashSL4by2030, 0.2, 0.1],
  ["STRONG_MULTIPLIER: Crash SL4 by 2030 up to", K("STRONG_MULTIPLIER"), crashSL4by2030, 0.2, 0.45],
  ["STRONG_MULTIPLIER: full SL4 (2030) below", K("STRONG_MULTIPLIER"), fullSL4, 0.15, 0.3],
  ["STRONG_MULTIPLIER: Crash SL5 ever below", K("STRONG_MULTIPLIER"), crashSL5ever, 0.05, 0.3],
  ["detection weight ×: Crash SL4 by 2030 down to", det, crashSL4by2030, 1.5, 0.5],
  ["detection weight ×: full SL4 (2030) from", det, fullSL4, 1.5, 1.0],
  ["detection weight ×: Proactive SL4 by 2030 from", det, proSL4by2030, 2.0, 1.0],
  ["detection weight ×: Crash SL5 ever from", det, crashSL5ever, 2.0, 1.0],
  ["detection weight ×: baseline 2026 SL2 down to", det, base26SL2, 1.5, 0.3],
  ["ladder gap × (1=default, <1 weaker): Crash SL4 by 2030 down to", ladder, crashSL4by2030, 1.5, 0.5],
  ["ladder gap ×: full SL4 (2030) from", ladder, fullSL4, 1.5, 1.0],
  ["ladder gap ×: Crash SL5 ever from", ladder, crashSL5ever, 1.5, 1.0],
  ["SCORE_TO_P[2-5] shift: Crash SL4 by 2030 up to", p25, crashSL4by2030, -0.1, 0.1],
  ["SCORE_TO_P[2-5] shift: baseline 2026 SL2 up to", p25, base26SL2, -0.1, 0.1],
  ["SCORE_TO_P[2-5] shift: full SL4 (2030) below", p25, fullSL4, -0.1, 0.0],
  ["V-X structural p: full SL4 (2030) below", vx, fullSL4, 0.5, 1.0],
  ["V-X structural p: baseline 2026 SL3 below", vx, (r) => r.O1_base2026 >= 3, 0.3, 1.0],
  ["all lead times ×: Proactive SL4 (sustained) by 2030 up to", lead, proSL4sBy(2030), 0.3, 1.0],
  ["all lead times ×: Crash SL4 by 2030 up to", lead, crashSL4by2030, 0.67, 1.5],
  ["all lead times ×: Crash-from-2026 SL4 by 2030 up to", lead, crash26SL4by2030, 0.3, 1.0],
  ["research lead times ×: Crash SL4 by 2030 up to", leadR, crashSL4by2030, 0.5, 1.5],
  ["research lead times ×: Crash-from-2026 SL4 by 2030 up to", leadR, crash26SL4by2030, 0.2, 1.0],
  ["attacker ai_shift ×: Crash SL4 by 2030 up to", shift, crashSL4by2030, 0.5, 1.5],
  ["attacker ai_shift ×: full SL4 (2030) below", shift, fullSL4, 0.5, 1.0],
  ["DEFENDER_AI_SHARE: Crash SL4 by 2030 from", K("DEFENDER_AI_SHARE"), crashSL4by2030, 1, 0],
  ["DEFENDER_AI_SHARE: Reactive SL3 (2030) from", K("DEFENDER_AI_SHARE"), reactSL3, 1, 0.5],
  ["DETECTION_AI_EROSION: Crash SL4 by 2030 up to", K("DETECTION_AI_EROSION"), crashSL4by2030, 0, 0.8],
  ["DESIGN_TIER_RELIEF: Crash SL4 by 2030 down to", K("DESIGN_TIER_RELIEF"), crashSL4by2030, 1, 0.4],
  ["gov_cooperation (forced): Crash SL4 by 2030 from", S("gov_cooperation"), crashSL4by2030, 1, 0],
  ["vendor+org (forced): Crash SL4 by 2030 from", (x) => ({ data: { sliders: { vendor_cooperation: x, org_transformation: x } } }), crashSL4by2030, 1, 0],
  ["deployed eff: baseline 2026 SL2 down to", (x) => ({ knobs: { STATE_EFFECTIVENESS: { deployed: x } } }), base26SL2, 0.95, 0.6],
  ["deployed eff: Crash SL4 by 2030 down to", (x) => ({ knobs: { STATE_EFFECTIVENESS: { deployed: x } } }), crashSL4by2030, 0.95, 0.6],
  ["ai_propensity: Crash 2030 limited by own model above", S("ai_propensity"), (r) => r.x.limCrash2030 !== "OC5 ai_insider", 0.2, 1.0],
];

for (const [label, cfg, pred, a, b] of checks) console.log(`${label}: ${await flip(cfg, pred, a, b)}`);
