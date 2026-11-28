// Run many named cases (v2) and print one compact row each.
//   node scripts/tornado/cases.mjs scripts/tornado/question-cases.json
// File: { "<name>": { "knobs": {...}, "data": {...} }, ... }  ("base" is added automatically)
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
const cols = [
  ["Base 26", (r) => r.O1_base2026], ["Base 30", (r) => r.O1_base2030], ["Pro 30", (r) => r.O2_pro2030], ["Crash 30", (r) => r.O3_crash2030],
  ["React 30", (r) => r.O4_react2030], ["Full 30", (r) => r.O5_full2030], ["Full fav 30", (r) => r.x.fullFav2030],
  ["Pro SL4 sust", (r) => r.O2_proSL4s], ["Crash→SL4", (r) => r.O3_crashSL4], ["Crash→SL5", (r) => r.O3_crashSL5f],
  ["Crash-2026 SL 30", (r) => r.x.crash26_2030], ["Crash-2026 →SL5", (r) => r.x.crash26_SL5], ["Full OC5 p", (r) => r.O5_fullOC5_2030], ["Own p 30", (r) => r.O6_ownModel2030],
];
const f = (v) => (v === null || v === undefined ? "never" : v > 2000 ? String(v) : v.toFixed(2));
const cases = { base: {}, ...JSON.parse(fs.readFileSync(process.argv[2], "utf-8")) };
const names = Object.keys(cases);
const res = [];
for (let i = 0; i < names.length; i += 6) res.push(...(await Promise.all(names.slice(i, i + 6).map((n) => outputs(cases[n])))));
console.log(`| Case | ${cols.map((c) => c[0]).join(" | ")} |\n|---|${cols.map(() => "---").join("|")}|`);
names.forEach((n, i) => console.log(`| ${n} | ${cols.map((c) => f(c[1](res[i]))).join(" | ")} |`));
