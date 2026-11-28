// The four D28 gaps: OC5 approach paths of the mature catalogue, each gap closed
// alone, all four, and all-but-one (leave-one-out), in the default world (served)
// and the favourable world (not served, full cooperation).
//   node scripts/run-ts.mjs scripts/tornado/gaps.ts
import { scorePosture } from "../../src/engine/posture";
import { load } from "./outputs";
import type { BlockState, Sliders } from "../../src/engine/types";

const GAPS: Record<string, Record<string, { block: string; type?: string }>> = {
  NET1: { "V-NET-1": { block: "NET-05", type: "hard_stop" } },
  PHYS5: { "V-PHYS-5": { block: "HW-05", type: "hard_stop" } },
  X5: { "V-X-5": { block: "SRV-01", type: "hard_stop" } },
  SELF: { "V-SELF-7": { block: "AI-10", type: "hard_stop" }, "V-SELF-4": { block: "AI-02", type: "hard_stop" } },
};
const APP: Sliders = { ai_timeline: 0.5, gov_cooperation: 0.2, vendor_cooperation: 0.3, budget_millions: 1e6, org_transformation: 0.3, risk_tolerance: 0.5, sl_bar: 0.2, ai_propensity: 0.5 };
const FAV: Sliders = { ...APP, gov_cooperation: 1, vendor_cooperation: 1, org_transformation: 1 };

function run(keys: string[], world: "default" | "fav", year = 2030) {
  const gapStrong = Object.assign({}, ...keys.map((k) => GAPS[k]));
  const { blocks, model } = load({ gapStrong } as any);
  const states = Object.fromEntries(blocks.map((b) => [b.id, "mature" as BlockState]));
  const r = scorePosture({ blocks, model, blockStates: states, year, sliders: world === "fav" ? FAV : APP, adversaryOc: 5, modelServedExternally: world === "default" });
  const aps = r.approaches
    .filter((a) => a.active)
    .map((a) => `${a.id} ${a.p.toFixed(3)} [${a.path.map((s: any) => `${s.vectorId}:${s.p.toFixed(2)}`).join(" ")}]`);
  return { sl: r.sl.value.toFixed(2), oc5: r.tiers[4].p.toFixed(3), own: r.aiInsider.p.toFixed(3), lim: r.tiers[4].easiestApproach, aps };
}

export function main() {
  const sets: [string, string[]][] = [
    ["none", []],
    ...Object.keys(GAPS).map((k) => [`only ${k}`, [k]] as [string, string[]]),
    ["all four", Object.keys(GAPS)],
    ...Object.keys(GAPS).map((k) => [`all but ${k}`, Object.keys(GAPS).filter((x) => x !== k)] as [string, string[]]),
  ];
  for (const world of ["default", "fav"] as const) {
    console.log(`\n## ${world} world, mature catalogue, 2030, OC5 (gap = strong hard stop on host block)`);
    console.log("| Gaps closed | SL | OC5 campaign p | own model p | easiest OC5 approach |\n|---|---|---|---|---|");
    for (const [label, keys] of sets) {
      const r = run(keys, world);
      console.log(`| ${label} | ${r.sl} | ${r.oc5} | ${r.own} | ${r.lim} |`);
    }
    const r0 = run([], world);
    console.log("\nOC5 approach paths, no gaps closed:\n" + r0.aps.map((a) => "- " + a).join("\n"));
    const r4 = run(Object.keys(GAPS), world);
    console.log("OC5 approach paths, all four closed:\n" + r4.aps.map((a) => "- " + a).join("\n"));
  }
}
