// One-at-a-time sensitivity ("tornado") of the v2 engine.
//
//   cd <worktree>/app
//   node scripts/tornado/apply-knobs.mjs          # once (idempotent)
//   node scripts/tornado/run.mjs                  # full tornado -> tornado/out/{results.json,tornado.md}
//   node scripts/tornado/run.mjs --case my.json   # one custom setting vs the base, e.g. a room's medians
//
// A case file is { "knobs": {...engine constants...}, "data": {...see outputs.ts...} }, e.g.
//   { "knobs": { "DEFENDER_AI_SHARE": 0.3, "DETECTION_BLOCKS": { "DET-01": 0.3, "DEC-01": 0.1 } },
//     "data":  { "sliders": { "ai_propensity": 0.3 }, "aiShift": { "mult": 1.2, "cap": 1 } } }
// Knob names: SCORE_TO_P, STRONG_MULTIPLIER, LADDER, DETECTION_BLOCKS, DETECTION_AI_EROSION,
// RESIDUAL_FLOOR_SHARE, GOVERNMENT_RELIEF, DESIGN_TIER_RELIEF, DEFENDER_AI_SHARE,
// RETENTION_BY_TIER ({hard_stop:[5], probabilistic:[5]}), STATE_EFFECTIVENESS (partial map),
// HYBRID_STRUCTURAL_SHARE, AI_CURVE ({default_curve:[{year,capability}]}), MATURE_MONTHS,
// INVESTING_FRACTION.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const APP_DIR = path.join(import.meta.dirname, "../..");
const OUT_DIR = path.join(import.meta.dirname, "out");

async function outputs({ knobs = {}, data = {} } = {}) {
  const { stdout } = await run("node", ["scripts/run-ts.mjs", "scripts/tornado/outputs.ts"], {
    cwd: APP_DIR,
    env: { ...process.env, SL5_KNOBS: JSON.stringify(knobs), SL5_DATA: JSON.stringify(data) },
    maxBuffer: 1 << 24,
  });
  const line = stdout.split("\n").find((l) => l.startsWith("@@RESULT "));
  if (!line) throw new Error("no result:\n" + stdout);
  return JSON.parse(line.slice(9));
}

// ---- helpers for perturbations -------------------------------------------------
const DEFAULT_CURVE = [
  [2024, 0], [2025, 0.15], [2026, 0.35], [2027, 0.65], [2028, 0.82], [2029, 0.93], [2030, 1.0],
];
const curveAt = (y) => {
  if (y <= 2024) return 0;
  if (y >= 2030) return 1;
  for (let i = 0; i < DEFAULT_CURVE.length - 1; i++) {
    const [y0, c0] = DEFAULT_CURVE[i], [y1, c1] = DEFAULT_CURVE[i + 1];
    if (y >= y0 && y <= y1) return c0 + ((y - y0) / (y1 - y0)) * (c1 - c0);
  }
  return 1;
};
/** The default curve with time running at `speed` (1 = default). */
const stretchedCurve = (speed) => {
  const pts = [];
  for (let y = 2024; y <= 2044; y++) pts.push({ year: y, capability: Math.round(curveAt(2024 + (y - 2024) * speed) * 1000) / 1000 });
  return { default_curve: pts };
};
// slow: 2030 capability 0.6 => effective year 2026.833 => speed (2.833/6) ; fast: 1.0 at 2028 => speed 1.5
const SLOW_SPEED = (2 + (0.6 - 0.35) / 0.3) / 6;
const probBand = (floor) => [0.95, ...[1, 2, 3].map((i) => Math.round((0.95 + ((floor - 0.95) * i) / 4) * 1000) / 1000), floor];
const hardBand = (floor) => [0.98, ...[1, 2, 3].map((i) => Math.round((0.98 + ((floor - 0.98) * i) / 4) * 1000) / 1000), floor];

// ---- the perturbation list (low / high; default in `def`) ---------------------
const P = [
  { id: "bar", name: "Bar τ (sl_bar)", def: "0.20", low: ["0.10", { data: { sliders: { sl_bar: 0.1 } } }], high: ["0.33", { data: { sliders: { sl_bar: 0.33 } } }] },
  { id: "dtr", name: "DESIGN_TIER_RELIEF", def: "0.75", low: ["0.5", { knobs: { DESIGN_TIER_RELIEF: 0.5 } }], high: ["1.0", { knobs: { DESIGN_TIER_RELIEF: 1.0 } }] },
  { id: "dai", name: "DEFENDER_AI_SHARE", def: "0.5", low: ["0", { knobs: { DEFENDER_AI_SHARE: 0 } }], high: ["1.0", { knobs: { DEFENDER_AI_SHARE: 1 } }] },
  { id: "shift", name: "attacker ai_shift (cap 1.0 kept)", def: "×1", low: ["×0.5", { data: { aiShift: { mult: 0.5 } } }], high: ["×1.5, cap 1", { data: { aiShift: { mult: 1.5, cap: 1 } } }] },
  { id: "shiftU", name: "attacker ai_shift, cap lifted to 1.5", def: "×1", low: ["×0.5", { data: { aiShift: { mult: 0.5 } } }], high: ["×1.5", { data: { aiShift: { mult: 1.5 } } }] },
  { id: "curve", name: "AI capability curve", def: "1.0 in 2030", low: ["0.6 in 2030", { knobs: { AI_CURVE: stretchedCurve(SLOW_SPEED) } }], high: ["1.0 in 2028", { knobs: { AI_CURVE: stretchedCurve(1.5) } }] },
  { id: "timeline", name: "ai_timeline slider", def: "0.5", low: ["0 (0.82 in 2030)", { data: { sliders: { ai_timeline: 0 } } }], high: ["1 (~0.98 in 2028)", { data: { sliders: { ai_timeline: 1 } } }] },
  { id: "detw", name: "Detection weights (DET-01/DEC-01)", def: "0.4/0.1", low: ["×0.5", { knobs: { DETECTION_BLOCKS: { "DET-01": 0.2, "DEC-01": 0.05 } } }], high: ["×1.5", { knobs: { DETECTION_BLOCKS: { "DET-01": 0.6, "DEC-01": 0.15 } } }] },
  { id: "detai", name: "DETECTION_AI_EROSION", def: "0.4", low: ["0", { knobs: { DETECTION_AI_EROSION: 0 } }], high: ["0.8", { knobs: { DETECTION_AI_EROSION: 0.8 } }] },
  { id: "floor", name: "RESIDUAL_FLOOR_SHARE", def: "0.03", low: ["0.01", { knobs: { RESIDUAL_FLOOR_SHARE: 0.01 } }], high: ["0.10", { knobs: { RESIDUAL_FLOOR_SHARE: 0.1 } }] },
  { id: "p1", name: "SCORE_TO_P[1]", def: "0.02", low: ["0.01", { knobs: { SCORE_TO_P: { 1: 0.01, 2: 0.3, 3: 0.5, 4: 0.7, 5: 0.9 } } }], high: ["0.10", { knobs: { SCORE_TO_P: { 1: 0.1, 2: 0.3, 3: 0.5, 4: 0.7, 5: 0.9 } } }] },
  { id: "p25", name: "SCORE_TO_P[2–5] bin point", def: "midpoints", low: ["lower edges", { knobs: { SCORE_TO_P: { 1: 0.02, 2: 0.2, 3: 0.4, 4: 0.6, 5: 0.8 } } }], high: ["upper edges", { knobs: { SCORE_TO_P: { 1: 0.02, 2: 0.4, 3: 0.6, 4: 0.8, 5: 1.0 } } }] },
  { id: "strong", name: "STRONG_MULTIPLIER", def: "0.3", low: ["0.2", { knobs: { STRONG_MULTIPLIER: 0.2 } }], high: ["0.45", { knobs: { STRONG_MULTIPLIER: 0.45 } }] },
  { id: "ladder", name: "LADDER (partial rungs)", def: "0.8/0.9/0.95", low: ["0.7/0.8/0.9 (stronger)", { knobs: { LADDER: [0.7, 0.8, 0.9] } }], high: ["0.9/0.95/0.98 (weaker)", { knobs: { LADDER: [0.9, 0.95, 0.98] } }] },
  { id: "probfloor", name: "Probabilistic erosion floor (OC5)", def: "0.40", low: ["0.25", { knobs: { RETENTION_BY_TIER: { probabilistic: probBand(0.25) } } }], high: ["0.60", { knobs: { RETENTION_BY_TIER: { probabilistic: probBand(0.6) } } }] },
  { id: "hardfloor", name: "Hard-stop erosion floor (OC5)", def: "0.86", low: ["0.75", { knobs: { RETENTION_BY_TIER: { hard_stop: hardBand(0.75) } } }], high: ["0.95", { knobs: { RETENTION_BY_TIER: { hard_stop: hardBand(0.95) } } }] },
  { id: "hybrid", name: "HYBRID_STRUCTURAL_SHARE", def: "0.5", low: ["0.25", { knobs: { HYBRID_STRUCTURAL_SHARE: 0.25 } }], high: ["0.75", { knobs: { HYBRID_STRUCTURAL_SHARE: 0.75 } }] },
  { id: "deployed", name: "Effectiveness of `deployed`", def: "0.85", low: ["0.70", { knobs: { STATE_EFFECTIVENESS: { deployed: 0.7 } } }], high: ["0.95", { knobs: { STATE_EFFECTIVENESS: { deployed: 0.95 } } }] },
  { id: "implementing", name: "Effectiveness of `implementing`", def: "0.40", low: ["0.25", { knobs: { STATE_EFFECTIVENESS: { implementing: 0.25 } } }], high: ["0.60", { knobs: { STATE_EFFECTIVENESS: { implementing: 0.6 } } }] },
  { id: "prop", name: "ai_propensity", def: "0.5", low: ["0.2", { data: { sliders: { ai_propensity: 0.2 } } }], high: ["0.9", { data: { sliders: { ai_propensity: 0.9 } } }] },
  { id: "selfscore", name: "Own-model vector scores (V-SELF)", def: "as authored", low: ["−1 point", { data: { selfShift: -1 } }], high: ["+1 point", { data: { selfShift: 1 } }] },
  { id: "research", name: "Lead time, 7 research-required blocks", def: "×1", low: ["×0.67", { data: { leadTime: { research: 0.67 } } }], high: ["×1.5", { data: { leadTime: { research: 1.5 } } }] },
  { id: "phy01", name: "Lead time, PHY-01 SCIF facility", def: "18–48 mo", low: ["×0.67", { data: { leadTime: { blocks: { "PHY-01": 0.67 } } } }], high: ["×1.5", { data: { leadTime: { blocks: { "PHY-01": 1.5 } } } }] },
  { id: "allLead", name: "Lead time, all blocks", def: "×1", low: ["×0.67", { data: { leadTime: { all: 0.67 } } }], high: ["×1.5", { data: { leadTime: { all: 1.5 } } }] },
  { id: "mature", name: "Months from deployed to mature", def: "12", low: ["6", { knobs: { MATURE_MONTHS: 6 } }], high: ["24", { knobs: { MATURE_MONTHS: 24 } }] },
  { id: "gov", name: "gov_cooperation (forced in every world/story)", def: "0.2 app / 0.5–0.9 stories", low: ["0", { data: { sliders: { gov_cooperation: 0 } } }], high: ["1", { data: { sliders: { gov_cooperation: 1 } } }] },
  { id: "vendororg", name: "vendor_cooperation + org_transformation (forced)", def: "0.3/0.3 app; 0.5–0.9 stories", low: ["0", { data: { sliders: { vendor_cooperation: 0, org_transformation: 0 } } }], high: ["1", { data: { sliders: { vendor_cooperation: 1, org_transformation: 1 } } }] },
  { id: "govrel", name: "GOVERNMENT_RELIEF", def: "0.5", low: ["0", { knobs: { GOVERNMENT_RELIEF: 0 } }], high: ["1", { knobs: { GOVERNMENT_RELIEF: 1 } }] },
  { id: "baseline", name: "2026 baseline states", def: "6 deployed, 21 partial", low: ["6 deployed→partial", { data: { baseline: "deployed_to_partial" } }], high: ["21 partial→deployed", { data: { baseline: "partial_to_deployed" } }] },
  { id: "structural", name: "Structural placeholders V-X p", def: "1.0", low: ["0.5", { data: { structuralP: 0.5 } }], high: ["0.8", { data: { structuralP: 0.8 } }] },
  // ---- D28 mechanics (new at 9d027aa) ----
  { id: "sng", name: "D28 strong_needs_government (PER-03→V-HUM-1, SC-08→V-SUP-1)", def: "strong × gov_coop", low: ["always strong (pre-D28)", { data: { sng: "strong" } }], high: ["always partial", { data: { sng: "partial" } }] },
  { id: "exits", name: "D28 exits_by_entry (served approach)", def: "on", low: ["removed", { data: { noExitsByEntry: true } }], high: ["on (default)", {}] },
  // ---- the four D28 gaps: "what if this gap were closed?" (strong link on the host block; arrives with it) ----
  { id: "gapNET1", name: "Gap V-NET-1 air-gap bridging closed (NET-05 strong)", def: "partials only", low: ["strong, own type", { data: { gapStrong: { "V-NET-1": "NET-05" } } }], high: ["strong hard stop", { data: { gapStrong: { "V-NET-1": { block: "NET-05", type: "hard_stop" } } } }] },
  { id: "gapPHYS5", name: "Gap V-PHYS-5 HW penetration closed (HW-05 strong)", def: "residual + HW-05 partial", low: ["strong, own type", { data: { gapStrong: { "V-PHYS-5": "HW-05" } } }], high: ["strong hard stop", { data: { gapStrong: { "V-PHYS-5": { block: "HW-05", type: "hard_stop" } } } }] },
  { id: "gapX5", name: "Gap V-X-5 API weight-scale output closed (SRV-01 strong)", def: "partials only", low: ["strong, own type", { data: { gapStrong: { "V-X-5": "SRV-01" } } }], high: ["strong hard stop", { data: { gapStrong: { "V-X-5": { block: "SRV-01", type: "hard_stop" } } } }] },
  { id: "gapSELF", name: "Gap V-SELF-7/V-SELF-4 own model closed (AI-10, AI-02 strong)", def: "partials only", low: ["strong, own type", { data: { gapStrong: { "V-SELF-7": "AI-10", "V-SELF-4": "AI-02" } } }], high: ["strong hard stop", { data: { gapStrong: { "V-SELF-7": { block: "AI-10", type: "hard_stop" }, "V-SELF-4": { block: "AI-02", type: "hard_stop" } } } }] },
  { id: "gapALL", name: "All four gaps closed together", def: "-", low: ["strong, own type", { data: { gapStrong: { "V-NET-1": "NET-05", "V-PHYS-5": "HW-05", "V-X-5": "SRV-01", "V-SELF-7": "AI-10", "V-SELF-4": "AI-02" } } }], high: ["strong hard stop", { data: { gapStrong: { "V-NET-1": { block: "NET-05", type: "hard_stop" }, "V-PHYS-5": { block: "HW-05", type: "hard_stop" }, "V-X-5": { block: "SRV-01", type: "hard_stop" }, "V-SELF-7": { block: "AI-10", type: "hard_stop" }, "V-SELF-4": { block: "AI-02", type: "hard_stop" } } } }] },
];

const SL_KEYS = ["O1_base2026", "O1_base2030", "O2_pro2030", "O3_crash2030", "O4_react2030", "O5_full2026", "O5_full2030"];
const YR_KEYS = ["O2_proSL3s", "O2_proSL4s", "O2_proSL5s", "O3_crashSL4", "O3_crashSL5f"];
const P_KEYS = ["O5_fullOC5_2030", "O6_ownModel2030"];

const f2 = (v) => (v === null || v === undefined ? ">2040" : typeof v === "number" ? (v > 2000 ? String(v) : v.toFixed(2)) : String(v));

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    })
  );
  return out;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const caseIdx = process.argv.indexOf("--case");
  const base = await outputs();
  if (caseIdx > 0) {
    const c = JSON.parse(fs.readFileSync(process.argv[caseIdx + 1], "utf-8"));
    const r = await outputs(c);
    const keys = [...SL_KEYS, ...YR_KEYS, ...P_KEYS];
    console.log("| Output | Base | Case |\n|---|---|---|");
    for (const k of keys) console.log(`| ${k} | ${f2(base[k])} | ${f2(r[k])} |`);
    console.log("\n| Extra | Base | Case |\n|---|---|---|");
    for (const k of Object.keys(r.x)) console.log(`| ${k} | ${JSON.stringify(base.x[k])} | ${JSON.stringify(r.x[k])} |`);
    return;
  }

  const jobs = P.flatMap((p) => [
    { p, side: "low", label: p.low[0], cfg: p.low[1] },
    { p, side: "high", label: p.high[0], cfg: p.high[1] },
  ]);
  const results = await pool(jobs, 6, async (j) => ({ ...j, r: await outputs(j.cfg) }));

  const rows = P.map((p) => {
    const lo = results.find((x) => x.p === p && x.side === "low").r;
    const hi = results.find((x) => x.p === p && x.side === "high").r;
    const dSL = Math.max(...SL_KEYS.flatMap((k) => [Math.abs(lo[k] - base[k]), Math.abs(hi[k] - base[k])]));
    const dSLexR = Math.max(...SL_KEYS.filter((k) => k !== "O4_react2030").flatMap((k) => [Math.abs(lo[k] - base[k]), Math.abs(hi[k] - base[k])]));
    const yr = (v) => (v === null ? 2041 : v);
    const dYr = Math.max(...YR_KEYS.flatMap((k) => [Math.abs(yr(lo[k]) - yr(base[k])), Math.abs(yr(hi[k]) - yr(base[k]))]));
    const dP = Math.max(...P_KEYS.flatMap((k) => [Math.abs(lo[k] - base[k]), Math.abs(hi[k] - base[k])]));
    // which outputs move most (|Δ| ≥ 0.15 SL or ≥ 0.5 yr or ≥ 0.03 p)
    const moved = [
      ...SL_KEYS.filter((k) => Math.max(Math.abs(lo[k] - base[k]), Math.abs(hi[k] - base[k])) >= 0.15),
      ...YR_KEYS.filter((k) => Math.max(Math.abs(yr(lo[k]) - yr(base[k])), Math.abs(yr(hi[k]) - yr(base[k]))) >= 0.5),
      ...P_KEYS.filter((k) => Math.max(Math.abs(lo[k] - base[k]), Math.abs(hi[k] - base[k])) >= 0.03),
    ];
    return { p, lo, hi, dSL, dSLexR, dYr, dP, moved };
  }).sort((a, b) => b.dSL - a.dSL || b.dYr - a.dYr || b.dP - a.dP);

  const cols = [...SL_KEYS, ...YR_KEYS, ...P_KEYS];
  const short = {
    O1_base2026: "Base 26", O1_base2030: "Base 30", O2_pro2030: "Pro 30", O3_crash2030: "Crash 30", O4_react2030: "React 30",
    O5_full2026: "Full 26", O5_full2030: "Full 30", O2_proSL3s: "Pro SL3 sust", O2_proSL4s: "Pro SL4 sust", O2_proSL5s: "Pro SL5 sust",
    O3_crashSL4: "Crash→SL4", O3_crashSL5f: "Crash→SL5", O5_fullOC5_2030: "Full OC5 p 30", O6_ownModel2030: "Own-model p 30",
  };
  const md = [];
  md.push(`| # | Parameter | low / high (default) | ${cols.map((k) => short[k]).join(" | ")} | max abs ΔSL | ΔSL excl. React | max abs Δyr |`);
  md.push(`|---|---|---|${cols.map(() => "---").join("|")}|---|---|---|`);
  md.push(`| | **Base** | | ${cols.map((k) => f2(base[k])).join(" | ")} | | | |`);
  rows.forEach((row, i) => {
    md.push(
      `| ${i + 1} | ${row.p.name} | ${row.p.low[0]} / ${row.p.high[0]} (${row.p.def}) | ${cols
        .map((k) => `${f2(row.lo[k])} / ${f2(row.hi[k])}`)
        .join(" | ")} | ${row.dSL.toFixed(2)} | ${row.dSLexR.toFixed(2)} | ${row.dYr.toFixed(2)} |`
    );
  });
  md.push("");
  md.push("Moved most (|ΔSL| ≥ 0.15, |Δyr| ≥ 0.5, |Δp| ≥ 0.03):");
  rows.forEach((row) => md.push(`- ${row.p.name}: ${row.moved.map((k) => short[k]).join(", ") || "(nothing)"}`));
  md.push("");
  md.push("Extras (low / high): stories-2030 order ok, full-no-research 2030, dips, Crash started 2026 (SL 2030, first SL4), Crash 2035, limitedBy base|pro|crash|full 2030");
  rows.forEach((row) =>
    md.push(
      `- ${row.p.name}: order ${row.lo.x.storyOrderOk}/${row.hi.x.storyOrderOk}; noResearch30 ${f2(row.lo.x.fullNoResearch2030)}/${f2(
        row.hi.x.fullNoResearch2030
      )}; stories30 [${row.lo.x.stories2030.map(f2).join(",")}] / [${row.hi.x.stories2030.map(f2).join(",")}]; dips ${JSON.stringify(
        row.lo.x.proDips.concat(row.lo.x.crashDips)
      )}/${JSON.stringify(row.hi.x.proDips.concat(row.hi.x.crashDips))}; crash26 2030 ${f2(row.lo.x.crash26_2030)}/${f2(row.hi.x.crash26_2030)} →SL4 ${f2(row.lo.x.crash26_SL4)}/${f2(row.hi.x.crash26_SL4)}; crash 2035 ${f2(row.lo.x.crash_2035)}/${f2(row.hi.x.crash_2035)}; lim ${row.lo.x.limBase2030}|${row.lo.x.limPro2030}|${row.lo.x.limCrash2030}|${row.lo.x.limFull2030} / ${row.hi.x.limBase2030}|${row.hi.x.limPro2030}|${row.hi.x.limCrash2030}|${row.hi.x.limFull2030}`
    )
  );
  fs.writeFileSync(path.join(OUT_DIR, "results.json"), JSON.stringify({ base, rows: rows.map((r) => ({ id: r.p.id, name: r.p.name, low: r.p.low[0], high: r.p.high[0], lo: r.lo, hi: r.hi, dSL: r.dSL, dYr: r.dYr, dP: r.dP })) }, null, 1));
  fs.writeFileSync(path.join(OUT_DIR, "tornado.md"), md.join("\n"));
  console.log(md.join("\n"));
  console.log("\nbase extras:", JSON.stringify(base.x));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
