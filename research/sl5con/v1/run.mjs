// One-at-a-time sensitivity ("tornado") of the v1 engine (ec5d9bd).
//
//   cd <v1 worktree>/app
//   node scripts/tornado/apply-knobs.mjs          # once (idempotent)
//   node scripts/tornado/run.mjs                  # full tornado -> tornado/out/{results.json,tornado.md}
//   node scripts/tornado/run.mjs --case my.json   # one custom setting vs the base (e.g. a room's medians)
//
// A case file is { "knobs": {...engine constants...}, "data": {...see outputs.ts...} }.
// Knob names: GATE_STEEPNESS, GATE_OFFSET, BYPASS_STEEPNESS, HARD_STOP_BYPASS_SCALE,
// HARD_STOP_RESIST_FLOOR, HARD_STOP_RESIST_CEIL, PROB_BYPASS_SCALE, PROB_RESIST_FLOOR,
// PROB_RESIST_CEIL, DEPTH_FACTOR, CORRELATED_LAYER_WEIGHT, IMPLEMENTING_LAYER_WEIGHT,
// RESIDUAL_RISK, SCORING_CONFIG ({weakest_link_weight, baseline_floor}), STATE_EFFECTIVENESS
// (partial map), HYBRID_STRUCTURAL_SHARE, SUPPORTING_WEIGHT, AI_CURVE ({default_curve}),
// MATURE_MONTHS, INVESTING_FRACTION, AI_DEGRADATION_COEF, ORG_PENALTY, VENDOR_PENALTY, GOV_PENALTY.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const APP_DIR = path.join(import.meta.dirname, "../..");
const OUT_DIR = path.join(import.meta.dirname, "out");

export async function outputs({ knobs = {}, data = {} } = {}) {
  const { stdout } = await run("node", ["scripts/run-ts.mjs", "scripts/tornado/outputs.ts"], {
    cwd: APP_DIR,
    env: { ...process.env, SL5_KNOBS: JSON.stringify(knobs), SL5_DATA: JSON.stringify(data) },
    maxBuffer: 1 << 24,
  });
  const line = stdout.split("\n").find((l) => l.startsWith("@@RESULT "));
  if (!line) throw new Error("no result:\n" + stdout);
  return JSON.parse(line.slice(9));
}

const DEFAULT_CURVE = [[2024, 0], [2025, 0.15], [2026, 0.35], [2027, 0.65], [2028, 0.82], [2029, 0.93], [2030, 1.0]];
const curveAt = (y) => {
  if (y <= 2024) return 0;
  if (y >= 2030) return 1;
  for (let i = 0; i < DEFAULT_CURVE.length - 1; i++) {
    const [y0, c0] = DEFAULT_CURVE[i], [y1, c1] = DEFAULT_CURVE[i + 1];
    if (y >= y0 && y <= y1) return c0 + ((y - y0) / (y1 - y0)) * (c1 - c0);
  }
  return 1;
};
const stretchedCurve = (speed) => {
  const pts = [];
  for (let y = 2024; y <= 2044; y++) pts.push({ year: y, capability: Math.round(curveAt(2024 + (y - 2024) * speed) * 1000) / 1000 });
  return { default_curve: pts };
};
const SLOW_SPEED = (2 + (0.6 - 0.35) / 0.3) / 6;
const hard = (floor) => ({ HARD_STOP_BYPASS_SCALE: 0.98 - floor, HARD_STOP_RESIST_FLOOR: floor });
const prob = (floor) => ({ PROB_BYPASS_SCALE: 1 - floor, PROB_RESIST_FLOOR: Math.min(0.35, floor - 0.05) });

export const P = [
  { id: "gateK", name: "Gate steepness", def: "4.0", low: ["2", { knobs: { GATE_STEEPNESS: 2 } }], high: ["8", { knobs: { GATE_STEEPNESS: 8 } }] },
  { id: "gateO", name: "Gate offset", def: "0.45", low: ["0.2", { knobs: { GATE_OFFSET: 0.2 } }], high: ["0.7", { knobs: { GATE_OFFSET: 0.7 } }] },
  { id: "bypK", name: "Bypass sigmoid steepness", def: "1.5", low: ["1.0", { knobs: { BYPASS_STEEPNESS: 1.0 } }], high: ["2.5", { knobs: { BYPASS_STEEPNESS: 2.5 } }] },
  { id: "hard", name: "Hard-stop resist floor (band 0.98→x)", def: "0.86", low: ["0.75", { knobs: hard(0.75) }], high: ["0.95", { knobs: hard(0.95) }] },
  { id: "prob", name: "Probabilistic resist asymptote (0.95→x)", def: "0.40", low: ["0.25", { knobs: prob(0.25) }], high: ["0.55", { knobs: prob(0.55) }] },
  { id: "probCeil", name: "Probabilistic resist ceiling", def: "0.95", low: ["0.90", { knobs: { PROB_RESIST_CEIL: 0.9 } }], high: ["0.99", { knobs: { PROB_RESIST_CEIL: 0.99 } }] },
  { id: "depth", name: "Depth discount per layer", def: "0.85", low: ["0.70", { knobs: { DEPTH_FACTOR: 0.7 } }], high: ["0.95", { knobs: { DEPTH_FACTOR: 0.95 } }] },
  { id: "corr", name: "Correlated-layer weight", def: "0.5", low: ["0.25", { knobs: { CORRELATED_LAYER_WEIGHT: 0.25 } }], high: ["1.0", { knobs: { CORRELATED_LAYER_WEIGHT: 1 } }] },
  { id: "resid", name: "Residual risk floor", def: "0.03", low: ["0.01", { knobs: { RESIDUAL_RISK: 0.01 } }], high: ["0.10", { knobs: { RESIDUAL_RISK: 0.1 } }] },
  { id: "supp", name: "SUPPORTING_WEIGHT", def: "0.34", low: ["0.17", { knobs: { SUPPORTING_WEIGHT: 0.17 } }], high: ["0.50", { knobs: { SUPPORTING_WEIGHT: 0.5 } }] },
  { id: "deployed", name: "Effectiveness of `deployed`", def: "0.85", low: ["0.70", { knobs: { STATE_EFFECTIVENESS: { deployed: 0.7 } } }], high: ["0.95", { knobs: { STATE_EFFECTIVENESS: { deployed: 0.95 } } }] },
  { id: "implementing", name: "Effectiveness of `implementing`", def: "0.40", low: ["0.25", { knobs: { STATE_EFFECTIVENESS: { implementing: 0.25 } } }], high: ["0.60", { knobs: { STATE_EFFECTIVENESS: { implementing: 0.6 } } }] },
  { id: "aishift", name: "ai_oc_shift scale (both channels)", def: "×1", low: ["×0.5", { data: { aiShiftMult: 0.5 } }], high: ["×1.5", { data: { aiShiftMult: 1.5 } }] },
  { id: "aideg", name: "Defender AI erosion coef", def: "0.1", low: ["0.05", { knobs: { AI_DEGRADATION_COEF: 0.05 } }], high: ["0.2", { knobs: { AI_DEGRADATION_COEF: 0.2 } }] },
  { id: "curve", name: "AI capability curve", def: "1.0 in 2030", low: ["0.6 in 2030", { knobs: { AI_CURVE: stretchedCurve(SLOW_SPEED) } }], high: ["1.0 in 2028", { knobs: { AI_CURVE: stretchedCurve(1.5) } }] },
  { id: "timeline", name: "ai_timeline slider", def: "0.5", low: ["0", { data: { sliders: { ai_timeline: 0 } } }], high: ["1", { data: { sliders: { ai_timeline: 1 } } }] },
  { id: "lead", name: "Lead time, all blocks", def: "×1", low: ["×0.67", { data: { leadTime: { all: 0.67 } } }], high: ["×1.5", { data: { leadTime: { all: 1.5 } } }] },
  { id: "phy01", name: "Lead time, PHY-01 facility", def: "18–48 mo", low: ["×0.67", { data: { leadTime: { blocks: { "PHY-01": 0.67 } } } }], high: ["×1.5", { data: { leadTime: { blocks: { "PHY-01": 1.5 } } } }] },
  { id: "cost", name: "Costs, all blocks", def: "×1", low: ["×0.67", { data: { cost: 0.67 } }], high: ["×1.5", { data: { cost: 1.5 } }] },
  { id: "budget", name: "Story budgets", def: "×1", low: ["×0.67", { data: { budgetMult: 0.67 } }], high: ["×1.5", { data: { budgetMult: 1.5 } }] },
  { id: "wl", name: "SL weakest-link weight", def: "0.3", low: ["0", { knobs: { SCORING_CONFIG: { weakest_link_weight: 0 } } }], high: ["0.6", { knobs: { SCORING_CONFIG: { weakest_link_weight: 0.6 } } }] },
  { id: "gov", name: "gov_cooperation (forced)", def: "0.2 app / 0.5–0.7 stories", low: ["0", { data: { sliders: { gov_cooperation: 0 } } }], high: ["1", { data: { sliders: { gov_cooperation: 1 } } }] },
  { id: "vendororg", name: "vendor_cooperation + org_transformation (forced)", def: "0.3/0.3 app", low: ["0", { data: { sliders: { vendor_cooperation: 0, org_transformation: 0 } } }], high: ["1", { data: { sliders: { vendor_cooperation: 1, org_transformation: 1 } } }] },
  { id: "govpen", name: "Gov penalty (personnel/supply chain)", def: "0.25", low: ["0.1", { knobs: { GOV_PENALTY: 0.1 } }], high: ["0.4", { knobs: { GOV_PENALTY: 0.4 } }] },
  { id: "hybrid", name: "HYBRID_STRUCTURAL_SHARE", def: "0.5", low: ["0.25", { knobs: { HYBRID_STRUCTURAL_SHARE: 0.25 } }], high: ["0.75", { knobs: { HYBRID_STRUCTURAL_SHARE: 0.75 } }] },
  { id: "mature", name: "Months deployed→mature", def: "12", low: ["6", { knobs: { MATURE_MONTHS: 6 } }], high: ["24", { knobs: { MATURE_MONTHS: 24 } }] },
  { id: "baseline", name: "2026 baseline (21 partially deployed)", def: "→implementing", low: ["→not started", { data: { baseline: "partial_to_not" } }], high: ["→deployed", { data: { baseline: "partial_to_deployed" } }] },
];

const SL_KEYS = ["base_SL_2026", "base_SL_2030", "proactive_SL_2028", "proactive_SL_2030", "reactive_SL_2030", "full_SL_2030"];
const P_KEYS = ["base_P_2026", "base_P_2030", "proactive_P_2028", "proactive_P_2030", "reactive_P_2030", "budget_P_2030", "full_P_2030", "pro_P_OC5_2030", "full_P_OC5_2030"];
const YR_KEYS = ["pro_yr_P_lt20", "pro_yr_SL35"];
const short = {
  base_SL_2026: "Base SL 26", base_SL_2030: "Base SL 30", proactive_SL_2028: "Pro SL 28", proactive_SL_2030: "Pro SL 30",
  reactive_SL_2030: "React SL 30", full_SL_2030: "Full SL 30", base_P_2026: "Base p 26", base_P_2030: "Base p 30",
  proactive_P_2028: "Pro p 28", proactive_P_2030: "Pro p 30", reactive_P_2030: "React p 30", budget_P_2030: "Budget p 30",
  full_P_2030: "Full p 30", pro_P_OC5_2030: "Pro OC5 p 30", full_P_OC5_2030: "Full OC5 p 30", pro_yr_P_lt20: "Pro p<20% from",
  pro_yr_SL35: "Pro SL≥3.5 from",
};
const fmt = (k, v) => (v === null || v === undefined ? ">2040" : v > 2000 ? String(v) : k.includes("_P_") ? `${(v * 100).toFixed(1)}%` : v.toFixed(2));

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const caseIdx = process.argv.indexOf("--case");
  const base = await outputs();
  const keys = [...SL_KEYS, ...P_KEYS, ...YR_KEYS];
  if (caseIdx > 0) {
    const c = JSON.parse(fs.readFileSync(process.argv[caseIdx + 1], "utf-8"));
    const r = await outputs(c);
    console.log("| Output | Base | Case |\n|---|---|---|");
    for (const k of Object.keys(base)) console.log(`| ${k} | ${typeof base[k] === "number" ? fmt(k, base[k]) : JSON.stringify(base[k])} | ${typeof r[k] === "number" ? fmt(k, r[k]) : JSON.stringify(r[k])} |`);
    return;
  }
  const jobs = P.flatMap((p) => [{ p, side: "low", cfg: p.low[1] }, { p, side: "high", cfg: p.high[1] }]);
  const results = await pool(jobs, 6, async (j) => ({ ...j, r: await outputs(j.cfg) }));
  const yr = (v) => (v === null ? 2041 : v);
  const rows = P.map((p) => {
    const lo = results.find((x) => x.p === p && x.side === "low").r;
    const hi = results.find((x) => x.p === p && x.side === "high").r;
    const d = (ks, f = (v) => v) => Math.max(...ks.flatMap((k) => [Math.abs(f(lo[k]) - f(base[k])), Math.abs(f(hi[k]) - f(base[k]))]));
    return { p, lo, hi, dP: d(P_KEYS), dSL: d(SL_KEYS), dYr: d(YR_KEYS, yr) };
  }).sort((a, b) => b.dP - a.dP || b.dSL - a.dSL);
  const slRank = [...rows].sort((a, b) => b.dSL - a.dSL).map((r) => r.p.id);
  const md = [];
  md.push(`| # | Parameter | low / high (default) | ${keys.map((k) => short[k]).join(" | ")} | max abs Δp (pp) | max abs ΔSL | SL rank | max abs Δyr |`);
  md.push(`|---|---|---|${keys.map(() => "---").join("|")}|---|---|---|---|`);
  md.push(`| | **Base** | | ${keys.map((k) => fmt(k, base[k])).join(" | ")} | | | | |`);
  rows.forEach((row, i) =>
    md.push(`| ${i + 1} | ${row.p.name} | ${row.p.low[0]} / ${row.p.high[0]} (${row.p.def}) | ${keys.map((k) => `${fmt(k, row.lo[k])} / ${fmt(k, row.hi[k])}`).join(" | ")} | ${(row.dP * 100).toFixed(1)} | ${row.dSL.toFixed(2)} | ${slRank.indexOf(row.p.id) + 1} | ${row.dYr.toFixed(2)} |`)
  );
  md.push("");
  md.push("Worst chain 2030 (low / high): proactive | reactive | full; baseline 2026 p by OC1..5");
  rows.forEach((row) => md.push(`- ${row.p.name}: ${row.lo.proactive_worst_2030}|${row.lo.reactive_worst_2030}|${row.lo.full_worst_2030} / ${row.hi.proactive_worst_2030}|${row.hi.reactive_worst_2030}|${row.hi.full_worst_2030}; base26 byOC [${row.lo.base_P_byOC_2026.map((v) => (v * 100).toFixed(0)).join(",")}] / [${row.hi.base_P_byOC_2026.map((v) => (v * 100).toFixed(0)).join(",")}]; fullPro SL30 ${row.lo.fullPro_SL_2030.toFixed(2)}/${row.hi.fullPro_SL_2030.toFixed(2)}; pro spent ${row.lo.pro_spent_2030.toFixed(0)}/${row.hi.pro_spent_2030.toFixed(0)}`));
  fs.writeFileSync(path.join(OUT_DIR, "results.json"), JSON.stringify({ base, rows: rows.map((r) => ({ id: r.p.id, name: r.p.name, low: r.p.low[0], high: r.p.high[0], lo: r.lo, hi: r.hi, dP: r.dP, dSL: r.dSL, dYr: r.dYr })) }, null, 1));
  fs.writeFileSync(path.join(OUT_DIR, "tornado.md"), md.join("\n"));
  console.log(md.join("\n"));
  console.log("\nbase:", JSON.stringify(base));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
