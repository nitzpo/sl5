// Run many named cases (v1) and print one compact row each.
//   node scripts/tornado/cases.mjs scripts/tornado/question-cases.json
// File: { "<name>": { "knobs": {...}, "data": {...} }, ... }  ("base" is added automatically)
import fs from "node:fs";
import { outputs } from "./run.mjs";
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const cols = [
  ["Base SL 26", (r) => r.base_SL_2026.toFixed(2)], ["Base p 26 (OC3/OC4, weights)", (r) => `${pct(r.base_P_byOC_2026_notServed[2])}/${pct(r.base_P_byOC_2026_notServed[3])}`],
  ["Base p 30", (r) => pct(r.base_P_2030)], ["Pro SL 28", (r) => r.proactive_SL_2028.toFixed(2)], ["Pro SL 30", (r) => r.proactive_SL_2030.toFixed(2)],
  ["Pro p 30", (r) => pct(r.proactive_P_2030)], ["Pro worst", (r) => r.proactive_worst_2030], ["React p 30", (r) => pct(r.reactive_P_2030)],
  ["Budget p 30", (r) => pct(r.budget_P_2030)], ["Full SL 30", (r) => r.full_SL_2030.toFixed(2)], ["Full p 30", (r) => pct(r.full_P_2030)],
  ["Pro OC5 p 30", (r) => pct(r.pro_P_OC5_2030)], ["Pro p<20% from", (r) => String(r.pro_yr_P_lt20 ?? "never")], ["Pro SL≥3.5 from", (r) => String(r.pro_yr_SL35 ?? "never")],
];
const cases = { base: {}, ...JSON.parse(fs.readFileSync(process.argv[2], "utf-8")) };
const names = Object.keys(cases);
const res = [];
for (let i = 0; i < names.length; i += 6) res.push(...(await Promise.all(names.slice(i, i + 6).map((n) => outputs(cases[n])))));
console.log(`| Case | ${cols.map((c) => c[0]).join(" | ")} |\n|---|${cols.map(() => "---").join("|")}|`);
names.forEach((n, i) => console.log(`| ${n} | ${cols.map((c) => c[1](res[i])).join(" | ")} |`));
