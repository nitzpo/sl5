// One-time, idempotent patch of THIS scratch worktree's engine so that its
// authored module constants can be overridden per process through the env var
// SL5_KNOBS (a JSON object). With SL5_KNOBS unset every constant keeps its
// shipped value (verified: `npm run calibrate` is byte-identical).
//   node scripts/tornado/apply-knobs.mjs
import fs from "node:fs";
import path from "node:path";

const ENGINE = path.join(import.meta.dirname, "../../src/engine");
const KNOBS_TS = `// Scratch-only (tornado analysis): per-process overrides of authored constants.
const raw = (typeof process !== "undefined" && process.env && process.env.SL5_KNOBS) || "{}";
const K: Record<string, unknown> = JSON.parse(raw);
export function knob<T>(name: string, dflt: T): T {
  return Object.prototype.hasOwnProperty.call(K, name) ? (K[name] as T) : dflt;
}
`;
fs.writeFileSync(path.join(ENGINE, "knobs.ts"), KNOBS_TS);

// [file, declaration prefix, knob name, mode]  mode: "replace" | "merge"
const PATCHES = [
  ["vector-model.ts", "export const SCORE_TO_P", "SCORE_TO_P", "replace"],
  ["vector-model.ts", "export const STRONG_MULTIPLIER", "STRONG_MULTIPLIER", "replace"],
  ["vector-model.ts", "export const LADDER", "LADDER", "replace"],
  ["vector-model.ts", "export const DETECTION_BLOCKS", "DETECTION_BLOCKS", "replace"],
  ["vector-model.ts", "export const DETECTION_AI_EROSION", "DETECTION_AI_EROSION", "replace"],
  ["vector-model.ts", "export const RESIDUAL_FLOOR_SHARE", "RESIDUAL_FLOOR_SHARE", "replace"],
  ["vector-model.ts", "export const GOVERNMENT_RELIEF", "GOVERNMENT_RELIEF", "replace"],
  ["vector-model.ts", "export const DESIGN_TIER_RELIEF", "DESIGN_TIER_RELIEF", "replace"],
  ["vector-model.ts", "export const DEFENDER_AI_SHARE", "DEFENDER_AI_SHARE", "replace"],
  ["breach.ts", "export const RETENTION_BY_TIER", "RETENTION_BY_TIER", "merge"],
  ["scoring.ts", "const STATE_EFFECTIVENESS", "STATE_EFFECTIVENESS", "merge"],
  ["scoring.ts", "export const HYBRID_STRUCTURAL_SHARE", "HYBRID_STRUCTURAL_SHARE", "replace"],
  ["ai-curve.ts", "const DEFAULT_CURVE", "AI_CURVE", "merge"],
  ["maturation.ts", "const DEFAULT_MATURE_MONTHS", "MATURE_MONTHS", "replace"],
  ["maturation.ts", "const DEFAULT_INVESTING_FRACTION", "INVESTING_FRACTION", "replace"],
];

const byFile = new Map();
for (const p of PATCHES) byFile.set(p[0], [...(byFile.get(p[0]) ?? []), p]);
for (const [file, patches] of byFile) {
  const fp = path.join(ENGINE, file);
  let lines = fs.readFileSync(fp, "utf-8").split("\n");
  if (lines.some((l) => l.includes('from "./knobs"'))) {
    console.log(`${file}: already patched`);
    continue;
  }
  for (const [, prefix, name, mode] of patches) {
    const start = lines.findIndex((l) => l.startsWith(prefix + ":") || l.startsWith(prefix + " "));
    if (start < 0) throw new Error(`${file}: ${prefix} not found`);
    const exported = prefix.startsWith("export ");
    const ident = prefix.split(" ").pop();
    let end = start;
    if (!lines[start].trimEnd().endsWith(";")) {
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
  console.log(`${file}: patched ${patches.length}`);
}
