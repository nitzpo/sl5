// Room medians -> v2 engine case -> outputs vs the model's own values.
//   node scripts/tornado/medians.mjs medians.json            # print the case and the comparison
//   node scripts/tornado/medians.mjs medians.json --emit c.json   # also write the case (usable with run.mjs --case)
// medians.json: { "Q3": "halfway", "Q12": "90", ... } — a bin label (see BINS) or a raw number
// for the parameter itself. Q1, Q2, Q9 are targets (no parameter): reported against the model.
// QG (hardest gap) is a what-if row, never merged into the calibrated case.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
const run = promisify(execFile);
const APP_DIR = path.join(import.meta.dirname, "../..");
async function outputs({ knobs = {}, data = {} } = {}) {
  const { stdout } = await run("node", ["scripts/run-ts.mjs", "scripts/tornado/outputs.ts"], {
    cwd: APP_DIR, env: { ...process.env, SL5_KNOBS: JSON.stringify(knobs), SL5_DATA: JSON.stringify(data) }, maxBuffer: 1 << 24,
  });
  return JSON.parse(stdout.split("\n").find((l) => l.startsWith("@@RESULT ")).slice(9));
}
const CY1 = ["V-CODE-1", "V-CODE-2", "V-CODE-3", "V-CODE-4", "V-CRED-1", "V-CRED-4", "V-ACS-3", "V-BYP-1", "V-ML-1", "V-ML-2", "V-ML-3", "V-ML-5", "V-SUP-2"];
const CY75 = ["V-CRED-2", "V-CRED-3", "V-BYP-2"];
const HUM = ["V-HUM-1", "V-HUM-2", "V-HUM-3", "V-HUM-4"];
const AICAP_2028 = 0.82;
const GAPS = { "V-NET-1": { block: "NET-05", type: "hard_stop" }, "V-PHYS-5": { block: "HW-05", type: "hard_stop" }, "V-X-5": { block: "SRV-01", type: "hard_stop" }, "V-SELF-7": { block: "AI-10", type: "hard_stop" }, "V-SELF-4": { block: "AI-02", type: "hard_stop" } };
const POLE_MAX = { "HW-07": 48, "HW-04": 72, "SRV-01": 60, "ACA-01": 72, "AI-10": 60, "AI-02": 72, "PHY-01": 48, "PER-04": 24, "PER-01": 24 };
const POLES = { gpu: ["HW-07"], "chip tamper": ["HW-04"], serving: ["SRV-01"], "formal verification": ["ACA-01"], "ai control": ["AI-10", "AI-02"], scif: ["PHY-01"], personnel: ["PER-04", "PER-01"] };
// bin label (lower-case prefix match) -> parameter value. A bin that contains the model's own
// value maps to that value (not the bin midpoint), so "the room agrees" leaves the model unchanged.
export const BINS = {
  Q3: { "still oc3": 0, halfway: 0.5, oc4: 0.82, beyond: 1.5 }, // AI lift (tiers) by 2028, cyber vectors (model 0.82)
  Q4: { "still oc3": 0.205, halfway: 0.5, oc4: 1.0, beyond: 1.5 }, // AI lift by 2028, insider-recruiting vectors (model 0.205)
  Q5: { "attackers much": 0, "attackers somewhat": 0.5, equally: 1.0, defenders: 1.0 }, // DEFENDER_AI_SHARE
  Q6: { 2027: 0.25, 2028: 0.5, 2029: 0.75, 2030: 1.0, later: 1.5 }, // PHY-01 lead × (max 48 mo)
  QA: { "<6": 0.1, "6-12": 0.2, "1-2": 0.3, "2-4": 0.6, ">4": 1.0 }, // all lead times ×
  Q8: { "off-the-shelf": "ots", "known": "eng", "new research": "res", "no clear": "none", "don't serve": "noserve" },
  Q10: { "<10": 0.1, "10-30": 0.4, "30-60": 1.0, ">60": 1.5 }, // detection weights × (model q 0.5)
  Q12: { 50: 0.5, 80: 0.2, 90: 0.1, 99: 0.01 }, // tau = 1 - fail share
  Q15: { "<10": 0.05, "10-50": 0.3, "50-80": 0.65, ">80": 1.0 }, // V-X-1/3/4 structural p (model 1.0)
  Q16: { 50: 0.5, 70: 0.3, 90: 0.1, 99: 0.01 }, // STRONG_MULTIPLIER = 1 - share stopped
  Q17: { no: 0, partly: 0.5, yes: 1 }, // vendor_cooperation (forced)
};
const pick = (q, v) => {
  if (typeof v === "number") return v;
  const s = String(v).toLowerCase();
  for (const [k, val] of Object.entries(BINS[q] ?? {})) if (s.startsWith(String(k).toLowerCase())) return val;
  throw new Error(`${q}: unknown answer "${v}" (bins: ${Object.keys(BINS[q] ?? {}).join(", ")})`);
};
export function toCase(m) {
  const knobs = {}, data = { sliders: {}, aiShiftSet: {}, leadTime: { blocks: {} }, gapStrong: {} };
  const notes = [];
  const lt = (id, x) => (data.leadTime.blocks[id] = (data.leadTime.blocks[id] ?? 1) * x);
  if (m.Q3 !== undefined) { const d = pick("Q3", m.Q3); for (const v of CY1) data.aiShiftSet[v] = d / AICAP_2028; for (const v of CY75) data.aiShiftSet[v] = (0.75 * d) / AICAP_2028; notes.push(`Q3: cyber ai_shift = ${(d / AICAP_2028).toFixed(2)} (model 1.0)`); }
  if (m.Q4 !== undefined) { const d = pick("Q4", m.Q4); for (const v of HUM) data.aiShiftSet[v] = d / AICAP_2028; notes.push(`Q4: V-HUM-1..4 ai_shift = ${(d / AICAP_2028).toFixed(2)} (model 0.25)`); }
  if (m.Q5 !== undefined) { knobs.DEFENDER_AI_SHARE = pick("Q5", m.Q5); if (String(m.Q5).toLowerCase().startsWith("defenders")) knobs.DETECTION_AI_EROSION = 0.2; notes.push(`Q5: DEFENDER_AI_SHARE = ${knobs.DEFENDER_AI_SHARE} (model 0.5)`); }
  if (m.Q6 !== undefined) { const x = pick("Q6", m.Q6); lt("PHY-01", x); notes.push(`Q6: PHY-01 lead × ${x} (model 18–48 mo)`); }
  if (m.QA !== undefined) { data.leadTime.all = pick("QA", m.QA); notes.push(`QA: all lead times × ${data.leadTime.all}`); }
  if (m.Q7 !== undefined) {
    const ids = POLES[Object.keys(POLES).find((k) => String(m.Q7).toLowerCase().startsWith(k))];
    if (!ids) throw new Error(`Q7: unknown pole "${m.Q7}" (${Object.keys(POLES).join(", ")})`);
    for (const id of ids) { const x = Math.max(1, 72 / POLE_MAX[id]); lt(id, x); notes.push(`Q7: ${id} lead × ${x.toFixed(2)} (longest pole = 72 mo)`); }
  }
  if (m.Q8 !== undefined) {
    const k = pick("Q8", m.Q8);
    if (k === "ots") { lt("SRV-01", 0.2); data.gapStrong["V-X-5"] = GAPS["V-X-5"]; }
    if (k === "eng") { lt("SRV-01", 0.4); data.gapStrong["V-X-5"] = GAPS["V-X-5"]; }
    if (k === "res") lt("SRV-01", 0.8);
    if (k === "none") lt("SRV-01", 3);
    if (k === "noserve") data.served = false;
    notes.push(`Q8: serving = ${k}`);
  }
  if (m.Q10 !== undefined) { const x = pick("Q10", m.Q10); knobs.DETECTION_BLOCKS = { "DET-01": 0.4 * x, "DEC-01": 0.1 * x }; notes.push(`Q10: detection × ${x} (mature q = ${(0.5 * x).toFixed(2)}, model 0.5)`); }
  if (m.Q12 !== undefined) { data.sliders.sl_bar = pick("Q12", m.Q12); notes.push(`Q12: tau = ${data.sliders.sl_bar} (model 0.2)`); }
  if (m.Q15 !== undefined) { const p = pick("Q15", m.Q15); data.structuralSet = { "V-X-1": p, "V-X-3": p, "V-X-4": p }; notes.push(`Q15: V-X-1/3/4 p = ${p} (model 1.0)`); }
  if (m.Q16 !== undefined) { knobs.STRONG_MULTIPLIER = pick("Q16", m.Q16); notes.push(`Q16: STRONG_MULTIPLIER = ${knobs.STRONG_MULTIPLIER} (model 0.3)`); }
  if (m.Q17 !== undefined) { data.sliders.vendor_cooperation = pick("Q17", m.Q17); notes.push(`Q17: vendor_cooperation = ${data.sliders.vendor_cooperation} (forced)`); }
  for (const k of ["sliders", "aiShiftSet", "gapStrong"]) if (!Object.keys(data[k]).length) delete data[k];
  if (!Object.keys(data.leadTime.blocks).length) delete data.leadTime.blocks;
  if (!Object.keys(data.leadTime).length) delete data.leadTime;
  return { case: { knobs, data }, notes };
}
const f = (v) => (v === null || v === undefined ? "never" : v > 2000 ? String(v) : v.toFixed(2));
async function main() {
  const m = JSON.parse(fs.readFileSync(process.argv[2], "utf-8"));
  const { case: c, notes } = toCase(m);
  const ei = process.argv.indexOf("--emit");
  if (ei > 0) fs.writeFileSync(process.argv[ei + 1], JSON.stringify(c, null, 1));
  console.log("Transforms:\n" + notes.map((n) => "- " + n).join("\n"));
  const QG_KEYS = { net1: ["V-NET-1"], "air-gap": ["V-NET-1"], phys5: ["V-PHYS-5"], hardware: ["V-PHYS-5"], x5: ["V-X-5"], api: ["V-X-5"], self: ["V-SELF-7", "V-SELF-4"], "own model": ["V-SELF-7", "V-SELF-4"] };
  const hard = m.QG ? QG_KEYS[Object.keys(QG_KEYS).find((k) => String(m.QG).toLowerCase().replace("v-", "").replace("-", "").startsWith(k.replace("-", "")))] : null;
  if (m.QG && !hard) throw new Error(`QG: unknown gap "${m.QG}" (${Object.keys(QG_KEYS).join(", ")})`);
  const qg = hard ? Object.keys(GAPS).filter((v) => !hard.includes(v)) : null;
  const [b, r, g] = await Promise.all([outputs(), outputs(c), qg ? outputs({ knobs: c.knobs, data: { ...c.data, gapStrong: { ...(c.data.gapStrong ?? {}), ...Object.fromEntries(qg.map((v) => [v, GAPS[v]])) } } }) : null]);
  const rows = [
    ["2026 baseline SL", (x) => x.O1_base2026], ["Proactive SL 2030", (x) => x.O2_pro2030], ["Proactive SL4 (sustained) from", (x) => x.O2_proSL4s],
    ["Crash Program SL 2030", (x) => x.O3_crash2030], ["Crash Program first SL4", (x) => x.O3_crashSL4], ["Crash Program first SL5", (x) => x.O3_crashSL5f],
    ["Crash started 2026: SL 2030", (x) => x.x.crash26_2030], ["Crash started 2026: first SL5 (Q9 'gut' compares here)", (x) => x.x.crash26_SL5],
    ["Full catalogue SL 2030", (x) => x.O5_full2030], ["Full catalogue OC5 p 2030", (x) => x.O5_fullOC5_2030], ["Own model p 2030", (x) => x.O6_ownModel2030],
  ];
  console.log(`\n| Output | Model | Room's parts |${g ? ` Room's parts + all gaps but ${m.QG} closed |` : ""}\n|---|---|---|${g ? "---|" : ""}`);
  for (const [n, fn] of rows) console.log(`| ${n} | ${f(fn(b))} | ${f(fn(r))} |${g ? ` ${f(fn(g))} |` : ""}`);
  const tiers = ["$1M crime/insider (OC3)", "$10M state op (OC4)", "$1B superpower (OC5)"];
  const tau = c.data.sliders?.sl_bar ?? 0.2;
  const firstFail = (x) => x.x.base26_tierP.findIndex((p, i) => i >= 2 && p >= tau);
  console.log(`\nTargets: Q1 room "${m.Q1 ?? "-"}" vs model: lowest tier the 2026 baseline fails (p ≥ τ) = ${tiers[firstFail(r) - 2] ?? "none"} [tier p ${r.x.base26_tierP.join(", ")}]`);
  console.log(`Q2 room "${m.Q2 ?? "-"}" vs model: OC4's easiest approach in 2026 = ${r.x.base26_easiest[3]}`);
  console.log(`Q9 room "${m.Q9 ?? "-"}" vs model ("your parts"): ${f(r.x.crash26_SL5)}; model alone: ${f(b.x.crash26_SL5)}`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
