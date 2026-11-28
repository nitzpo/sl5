// v1 (ec5d9bd): one-time, idempotent patch of THIS scratch worktree's engine so
// its authored constants can be overridden per process through env SL5_KNOBS
// (a JSON object). With SL5_KNOBS unset every constant keeps its shipped value.
//   node scripts/tornado/apply-knobs.mjs
import fs from "node:fs";
import path from "node:path";

const ENGINE = path.join(import.meta.dirname, "../../src/engine");
fs.writeFileSync(
  path.join(ENGINE, "knobs.ts"),
  `// Scratch-only (tornado analysis): per-process overrides of authored constants.
const raw = (typeof process !== "undefined" && process.env && process.env.SL5_KNOBS) || "{}";
const K: Record<string, unknown> = JSON.parse(raw);
export function knob<T>(name: string, dflt: T): T {
  return Object.prototype.hasOwnProperty.call(K, name) ? (K[name] as T) : dflt;
}
`
);

// [file, declaration prefix, knob name, mode]
const PATCHES = [
  ["breach.ts", "const DEFAULT_SIGMOID_STEEPNESS", "BYPASS_STEEPNESS", "replace"],
  ["breach.ts", "const GATE_STEEPNESS", "GATE_STEEPNESS", "replace"],
  ["breach.ts", "const GATE_OFFSET", "GATE_OFFSET", "replace"],
  ["breach.ts", "const HARD_STOP_BYPASS_SCALE", "HARD_STOP_BYPASS_SCALE", "replace"],
  ["breach.ts", "const HARD_STOP_RESIST_FLOOR", "HARD_STOP_RESIST_FLOOR", "replace"],
  ["breach.ts", "const HARD_STOP_RESIST_CEIL", "HARD_STOP_RESIST_CEIL", "replace"],
  ["breach.ts", "const PROB_BYPASS_SCALE", "PROB_BYPASS_SCALE", "replace"],
  ["breach.ts", "const PROB_RESIST_FLOOR", "PROB_RESIST_FLOOR", "replace"],
  ["breach.ts", "const PROB_RESIST_CEIL", "PROB_RESIST_CEIL", "replace"],
  ["breach.ts", "const PER_ADDITIONAL_LAYER_FACTOR", "DEPTH_FACTOR", "replace"],
  ["breach.ts", "const CORRELATED_LAYER_WEIGHT", "CORRELATED_LAYER_WEIGHT", "replace"],
  ["breach.ts", "const IMPLEMENTING_LAYER_WEIGHT", "IMPLEMENTING_LAYER_WEIGHT", "replace"],
  ["breach.ts", "const RESIDUAL_RISK", "RESIDUAL_RISK", "replace"],
  ["scoring.ts", "const DEFAULT_CONFIG", "SCORING_CONFIG", "merge"],
  ["scoring.ts", "const STATE_EFFECTIVENESS", "STATE_EFFECTIVENESS", "merge"],
  ["scoring.ts", "export const HYBRID_STRUCTURAL_SHARE", "HYBRID_STRUCTURAL_SHARE", "replace"],
  ["supporting.ts", "export const SUPPORTING_WEIGHT", "SUPPORTING_WEIGHT", "replace"],
  ["ai-curve.ts", "const DEFAULT_CURVE", "AI_CURVE", "merge"],
  ["maturation.ts", "const DEFAULT_MATURE_MONTHS", "MATURE_MONTHS", "replace"],
  ["maturation.ts", "const DEFAULT_INVESTING_FRACTION", "INVESTING_FRACTION", "replace"],
];
// inline numeric constants: [file, exact text, replacement]
const INLINE = [
  ["scoring.ts", "const full = aiShift * aiCap * 0.1;", 'const full = aiShift * aiCap * knob("AI_DEGRADATION_COEF", 0.1);'],
  ["scoring.ts", "const penalty = (1 - orgTransformation) * (1 - readiness / 100) * 0.3;", 'const penalty = (1 - orgTransformation) * (1 - readiness / 100) * knob("ORG_PENALTY", 0.3);'],
  ["scoring.ts", "const penalty = (1 - vendorCooperation) * (dep / 100) * 0.3;", 'const penalty = (1 - vendorCooperation) * (dep / 100) * knob("VENDOR_PENALTY", 0.3);'],
  ["scoring.ts", "const penalty = (1 - govCooperation) * 0.25;", 'const penalty = (1 - govCooperation) * knob("GOV_PENALTY", 0.25);'],
];

const files = new Set([...PATCHES.map((p) => p[0]), ...INLINE.map((p) => p[0])]);
for (const file of files) {
  const fp = path.join(ENGINE, file);
  let src = fs.readFileSync(fp, "utf-8");
  if (src.includes('from "./knobs"')) {
    console.log(`${file}: already patched`);
    continue;
  }
  for (const [, text, repl] of INLINE.filter((p) => p[0] === file)) {
    if (!src.includes(text)) throw new Error(`${file}: inline "${text}" not found`);
    src = src.replace(text, repl);
  }
  let lines = src.split("\n");
  for (const [, prefix, name, mode] of PATCHES.filter((p) => p[0] === file)) {
    const start = lines.findIndex((l) => l.startsWith(prefix + ":") || l.startsWith(prefix + " "));
    if (start < 0) throw new Error(`${file}: ${prefix} not found`);
    const exported = prefix.startsWith("export ");
    const ident = prefix.split(" ").pop();
    let end = start;
    const code = lines[start].replace(/\/\/.*$/, "").trimEnd();
    if (!code.endsWith(";")) {
      end = lines.findIndex((l, i) => i > start && /^};?\s*$/.test(l));
      if (end < 0) throw new Error(`${file}: end of ${ident} not found`);
    }
    lines[start] = lines[start].replace(prefix, `const ${ident}__DEFAULT`);
    const value =
      mode === "merge"
        ? `{ ...${ident}__DEFAULT, ...knob("${name}", {}) } as typeof ${ident}__DEFAULT`
        : `knob("${name}", ${ident}__DEFAULT)`;
    lines.splice(end + 1, 0, `${exported ? "export " : ""}const ${ident} = ${value};`);
  }
  lines.unshift('import { knob } from "./knobs";');
  fs.writeFileSync(fp, lines.join("\n"));
  console.log(`${file}: patched`);
}
