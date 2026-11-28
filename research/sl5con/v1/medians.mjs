// Room medians -> v1 engine case -> outputs vs the model's own values.
//   node scripts/tornado/medians.mjs medians.json [--emit c.json]
// Same medians.json format as the v2 script. v1 has no parameter for Q9, Q10, Q12, Q15, QG
// (and none for Q8 short of "don't serve", or for Q7's serving / formal-verification poles);
// those are listed as unmapped. Q1, Q2 are targets.
import fs from "node:fs";
import { outputs } from "./run.mjs";
const CYBER = ["NET-01", "HW-07", "HW-09", "PER-08"]; // zero-day-cascade + remote-ghost exploited blocks
const PERS = ["PER-03", "PER-04", "PER-05"]; // long-game exploited blocks
const LIFT_2028 = 0.68; // mean ai_oc_shift (0.83) × AI capability 2028 (0.82)
const POLE_MAX = { "HW-07": 48, "HW-04": 72, "AI-01": 48, "AI-02": 60, "PHY-01": 48, "PER-04": 24 };
const POLES = { gpu: ["HW-07"], "chip tamper": ["HW-04"], "ai control": ["AI-01", "AI-02"], scif: ["PHY-01"], personnel: ["PER-04"] };
const BINS = {
  Q3: { "still oc3": 0, halfway: 0.68, oc4: 1.0, beyond: 1.5 }, // AI lift by 2028 (model 0.68 = halfway)
  Q4: { "still oc3": 0, halfway: 0.68, oc4: 1.0, beyond: 1.5 },
  Q5: { "attackers much": 0.2, "attackers somewhat": 0.1, equally: 0.05, defenders: 0 }, // defender-side AI erosion coef
  Q6: { 2027: 0.25, 2028: 0.5, 2029: 0.75, 2030: 1.0, later: 1.5 },
  QA: { "<6": 0.1, "6-12": 0.2, "1-2": 0.3, "2-4": 0.6, ">4": 1.0 },
  Q16: { 50: 0.5, 70: 0.7, 90: 0.9, 99: 0.97 }, // resist vs a top-tier attacker (prob asymptote & hard-stop floor)
  Q17: { no: 0, partly: 0.5, yes: 1 },
};
const pick = (q, v) => {
  if (typeof v === "number") return v;
  const s = String(v).toLowerCase();
  for (const [k, val] of Object.entries(BINS[q] ?? {})) if (s.startsWith(String(k).toLowerCase())) return val;
  throw new Error(`${q}: unknown answer "${v}"`);
};
export function toCase(m) {
  const knobs = {}, data = { sliders: {}, aiShiftByBlock: {}, leadTime: { blocks: {} } };
  const notes = [], unmapped = [];
  const lt = (id, x) => (data.leadTime.blocks[id] = (data.leadTime.blocks[id] ?? 1) * x);
  if (m.Q3 !== undefined) { const x = pick("Q3", m.Q3) / LIFT_2028; for (const b of CYBER) data.aiShiftByBlock[b] = x; notes.push(`Q3: ai_oc_shift × ${x.toFixed(2)} on ${CYBER.join("/")}`); }
  if (m.Q4 !== undefined) { const x = pick("Q4", m.Q4) / LIFT_2028; for (const b of PERS) data.aiShiftByBlock[b] = x; notes.push(`Q4: ai_oc_shift × ${x.toFixed(2)} on ${PERS.join("/")}`); }
  if (m.Q5 !== undefined) { knobs.AI_DEGRADATION_COEF = pick("Q5", m.Q5); notes.push(`Q5: defender AI erosion coef = ${knobs.AI_DEGRADATION_COEF} (model 0.1; SL only)`); }
  if (m.Q6 !== undefined) { const x = pick("Q6", m.Q6); lt("PHY-01", x); notes.push(`Q6: PHY-01 lead × ${x}`); }
  if (m.QA !== undefined) { data.leadTime.all = pick("QA", m.QA); notes.push(`QA: all lead times × ${data.leadTime.all}`); }
  if (m.Q7 !== undefined) {
    const ids = POLES[Object.keys(POLES).find((k) => String(m.Q7).toLowerCase().startsWith(k))];
    if (!ids) unmapped.push(`Q7 "${m.Q7}" (no such block in v1)`);
    else for (const id of ids) { const x = Math.max(1, 72 / POLE_MAX[id]); lt(id, x); notes.push(`Q7: ${id} lead × ${x.toFixed(2)}`); }
  }
  if (m.Q8 !== undefined) { if (String(m.Q8).toLowerCase().startsWith("don't serve")) { data.served = false; notes.push("Q8: model not served"); } else unmapped.push(`Q8 "${m.Q8}" (v1 has no serving control)`); }
  if (m.Q16 !== undefined) { const s = pick("Q16", m.Q16); Object.assign(knobs, { PROB_BYPASS_SCALE: 1 - s, PROB_RESIST_FLOOR: Math.min(0.35, s - 0.05), PROB_RESIST_CEIL: Math.max(0.95, s), HARD_STOP_BYPASS_SCALE: Math.max(0, 0.98 - s), HARD_STOP_RESIST_FLOOR: Math.min(s, 0.98) }); notes.push(`Q16: resist vs top tier = ${s} (model: probabilistic 0.40, hard stop 0.86)`); }
  if (m.Q17 !== undefined) { data.sliders.vendor_cooperation = pick("Q17", m.Q17); notes.push(`Q17: vendor_cooperation = ${data.sliders.vendor_cooperation} (forced)`); }
  for (const q of ["Q9", "Q10", "Q12", "Q15", "QG"]) if (m[q] !== undefined) unmapped.push(`${q} "${m[q]}"`);
  for (const k of ["sliders", "aiShiftByBlock"]) if (!Object.keys(data[k]).length) delete data[k];
  if (!Object.keys(data.leadTime.blocks).length) delete data.leadTime.blocks;
  if (!Object.keys(data.leadTime).length) delete data.leadTime;
  return { case: { knobs, data }, notes, unmapped };
}
const pct = (v) => `${(v * 100).toFixed(1)}%`;
async function main() {
  const m = JSON.parse(fs.readFileSync(process.argv[2], "utf-8"));
  const { case: c, notes, unmapped } = toCase(m);
  const ei = process.argv.indexOf("--emit");
  if (ei > 0) fs.writeFileSync(process.argv[ei + 1], JSON.stringify(c, null, 1));
  console.log("Transforms:\n" + notes.map((n) => "- " + n).join("\n") + `\nNo v1 parameter: ${unmapped.join("; ") || "-"}`);
  const [b, r] = await Promise.all([outputs(), outputs(c)]);
  const rows = [
    ["2026 baseline SL (coverage)", (x) => x.base_SL_2026.toFixed(2)], ["2026 baseline breach, OC4", (x) => pct(x.base_P_2026)],
    ["Proactive SL 2028 / 2030", (x) => `${x.proactive_SL_2028.toFixed(2)} / ${x.proactive_SL_2030.toFixed(2)}`],
    ["Proactive breach 2030, OC4 / OC5", (x) => `${pct(x.proactive_P_2030)} / ${pct(x.pro_P_OC5_2030)}`], ["Proactive worst chain 2030", (x) => x.proactive_worst_2030],
    ["Proactive breach < 20% from", (x) => String(x.pro_yr_P_lt20 ?? "never")], ["Reactive breach 2030", (x) => pct(x.reactive_P_2030)],
    ["Full catalogue SL / breach 2030", (x) => `${x.full_SL_2030.toFixed(2)} / ${pct(x.full_P_2030)}`],
  ];
  console.log("\n| Output | Model | Room's parts |\n|---|---|---|");
  for (const [n, fn] of rows) console.log(`| ${n} | ${fn(b)} | ${fn(r)} |`);
  const ws = r.base_P_byOC_2026_notServed;
  const oc = ws.findIndex((p) => p >= 0.5);
  console.log(`\nTargets: Q1 room "${m.Q1 ?? "-"}" vs model: lowest OC with weights breach ≥ 50% in 2026 = OC${oc + 1} [${ws.map(pct).join(", ")}]`);
  console.log(`Q2 room "${m.Q2 ?? "-"}" vs model: OC4 worst chain 2026 = ${r.base_worst_byOC_2026_notServed[3]}`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
