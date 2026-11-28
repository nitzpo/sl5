// v1 (ec5d9bd) tornado outputs for ONE parameter setting. Prints one JSON line.
//
//   SL5_KNOBS='{"GATE_OFFSET":0.2}'           engine constants (needs apply-knobs.mjs once)
//   SL5_DATA='{"sliders":{"gov_cooperation":1}}'  data / slider perturbations, in memory
//   node scripts/run-ts.mjs scripts/tornado/outputs.ts
//
// Pipeline = the app's (store/derived.ts): budget cap (advancement order), then
// the hard-prerequisite cap, then coverage SL (relevance-weighted) and breach =
// max over the 7 chains. Stories at the test sliders (neutral 0.5s, $2B, rt 0.5,
// then the story's own overrides); baseline and full catalogue at the app's
// default sliders (gov 0.2, vendor 0.3, org 0.3; full catalogue: unlimited budget).
//
// SL5_DATA keys (all optional):
//   sliders:     Partial<Sliders>, forced on every world and story (after overrides)
//   aiShiftMult: every block's adversary_exploitation.ai_oc_shift × m (both AI channels)
//   leadTime:    { all?: m, blocks?: { [id]: m } }  × time_to_deploy_months (999 sentinel kept)
//   cost:        m   × every block's upfront cost (min & max)
//   budgetMult:  m   × every story's budget
//   baseline:    "partial_to_not" | "partial_to_deployed"   (21 partially_deployed baselines)
//   aiShiftByBlock: { [blockId]: m }  that block's ai_oc_shift × m (after aiShiftMult)
//   served:      false  model not served (patient-distillation inert) in every world
//   adversaryOc: default 4
//   scanTo:      last year of the Proactive scan (default 2040)
import fs from "fs";
import path from "path";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates } from "../../src/timelapse/compute-script-state";
import { applyBudgetConstraint } from "../../src/engine/budget";
import { applyDependencyConstraint } from "../../src/engine/dependencies";
import { computeBreachProbabilities } from "../../src/engine/breach";
import { computeCategoryScores, overallSlScore, relevantBlockIds } from "../../src/engine/scoring";
import { baselineStates } from "../../src/engine/baseline";
import type { AttackChain, Block, BlockState, Sliders } from "../../src/engine/types";

const DATA_DIR = path.join(import.meta.dirname, "../../public/data");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf-8"));

interface DataMods {
  sliders?: Partial<Sliders>;
  aiShiftMult?: number;
  leadTime?: { all?: number; blocks?: Record<string, number> };
  cost?: number;
  budgetMult?: number;
  baseline?: "partial_to_not" | "partial_to_deployed";
  adversaryOc?: number;
  scanTo?: number;
  aiShiftByBlock?: Record<string, number>;
  served?: boolean;
}

export function load(mods: DataMods) {
  const blocks: Block[] = fs
    .readdirSync(DATA_DIR)
    .filter((f) => f.startsWith("blocks-") && f.endsWith(".json"))
    .sort()
    .flatMap((f) => read(f));
  const chains: AttackChain[] = read("attack-chains.json");
  for (const b of blocks as any[]) {
    if (mods.aiShiftMult !== undefined && b.adversary_exploitation) b.adversary_exploitation.ai_oc_shift *= mods.aiShiftMult;
    if (mods.aiShiftByBlock && b.id in mods.aiShiftByBlock && b.adversary_exploitation) b.adversary_exploitation.ai_oc_shift *= mods.aiShiftByBlock[b.id];
    const lt = mods.leadTime;
    if (lt) {
      let m = lt.all ?? 1;
      if (lt.blocks && b.id in lt.blocks) m *= lt.blocks[b.id];
      if (m !== 1) {
        const t = b.dimensions.time_to_deploy_months;
        t.min = t.min * m;
        if (t.max < 600) t.max = t.max * m;
      }
    }
    if (mods.cost !== undefined && b.dimensions?.cost?.upfront_millions) {
      const c = b.dimensions.cost.upfront_millions;
      if (c.min !== undefined) c.min *= mods.cost;
      if (c.max !== undefined) c.max *= mods.cost;
    }
    if (mods.baseline === "partial_to_not" && b.current_state?.baseline_state === "partially_deployed") b.current_state.baseline_state = "not_started";
    if (mods.baseline === "partial_to_deployed" && b.current_state?.baseline_state === "partially_deployed") b.current_state.baseline_state = "deployed_x";
  }
  return { blocks, chains };
}

export function main() {
  const mods: DataMods = JSON.parse(process.env.SL5_DATA || "{}");
  const { blocks, chains } = load(mods);
  const sl = mods.sliders ?? {};
  const OC = mods.adversaryOc ?? 4;
  const relevant = relevantBlockIds(chains, blocks);
  const APP: Sliders = { ai_timeline: 0.5, gov_cooperation: 0.2, vendor_cooperation: 0.3, budget_millions: 200, org_transformation: 0.3, risk_tolerance: 0.5, ...sl };
  const NEUTRAL: Sliders = { ai_timeline: 0.5, gov_cooperation: 0.5, vendor_cooperation: 0.5, budget_millions: 2000, org_transformation: 0.5, risk_tolerance: 0.5 };

  // "deployed_x" is the baseline-perturbation marker: score those blocks as deployed.
  const base0 = () => {
    const st = baselineStates(blocks);
    for (const b of blocks as any[]) if (b.current_state?.baseline_state === "deployed_x") st[b.id] = "deployed";
    return st;
  };
  const SERVED = mods.served ?? true;
  const evalPosture = (raw: Record<string, BlockState>, year: number, sliders: Sliders, order: string[], oc = OC, served = SERVED) => {
    const { effectiveStates: budgeted, spentMillions } = applyBudgetConstraint(blocks, raw, sliders.budget_millions, { order, riskTolerance: sliders.risk_tolerance });
    const { effectiveStates } = applyDependencyConstraint(blocks, budgeted);
    const slv = overallSlScore(computeCategoryScores(blocks, effectiveStates, year, sliders, relevant));
    const probs = computeBreachProbabilities(chains, blocks, effectiveStates, oc, year, sliders, served);
    let worst = "", p = 0;
    for (const [id, v] of Object.entries(probs)) if (v > p) { p = v; worst = id; }
    return { sl: slv, p, worst, spent: spentMillions };
  };
  const baseline = (year: number, oc = OC, served = SERVED) => evalPosture(base0(), year, APP, [], oc, served);
  const allMature = Object.fromEntries(blocks.map((b) => [b.id, "mature" as BlockState]));
  const full = (year: number, oc = OC, sliders: Sliders = { ...APP, budget_millions: 1e6 }) => evalPosture(allMature, year, sliders, blocks.map((b) => b.id), oc);
  const story = (id: string, year: number, oc = OC) => {
    const script = SCRIPTS.find((s) => s.id === id)!;
    const sliders = { ...NEUTRAL, ...(script.sliderOverrides ?? {}), ...sl } as Sliders;
    if (mods.budgetMult !== undefined) sliders.budget_millions *= mods.budgetMult;
    let raw = computeScriptBlockStates(script, year, blocks) as Record<string, BlockState>;
    if (mods.baseline === "partial_to_deployed") {
      const b0 = base0();
      const ORDER = ["not_started", "investing", "implementing", "deployed", "mature"];
      raw = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, ORDER.indexOf(b0[k]) > ORDER.indexOf(v) ? b0[k] : v])) as any;
    }
    return evalPosture(raw, year, sliders, (script.deployments ?? []).map((d) => d.blockId), oc);
  };

  const STORIES = ["do-nothing", "budget-constrained", "reactive-ciso", "proactive-program"];
  const out: Record<string, any> = {};
  for (const y of [2026, 2028, 2030]) {
    const b = baseline(y);
    out[`base_SL_${y}`] = b.sl; out[`base_P_${y}`] = b.p;
    const f = full(y);
    out[`full_SL_${y}`] = f.sl; out[`full_P_${y}`] = f.p;
    for (const id of STORIES) {
      const r = story(id, y);
      const k = id.split("-")[0];
      out[`${k}_SL_${y}`] = r.sl; out[`${k}_P_${y}`] = r.p;
      if (y === 2030) out[`${k}_worst_2030`] = r.worst;
    }
  }
  out.pro_P_OC5_2030 = story("proactive-program", 2030, 5).p;
  out.full_P_OC5_2030 = full(2030, 5).p;
  out.full_P_OC5_2026 = full(2026, 5).p;
  out.base_P_OC5_2026 = baseline(2026, 5).p;
  out.base_P_byOC_2026 = [1, 2, 3, 4, 5].map((oc) => baseline(2026, oc).p);
  out.base_P_byOC_2026_notServed = [1, 2, 3, 4, 5].map((oc) => baseline(2026, oc, false).p);
  out.base_worst_byOC_2026_notServed = [1, 2, 3, 4, 5].map((oc) => baseline(2026, oc, false).worst);
  out.base_worst_byOC_2026 = [1, 2, 3, 4, 5].map((oc) => baseline(2026, oc).worst);
  out.full_worst_2030 = full(2030).worst;
  out.fullPro_SL_2030 = full(2030, OC, { ...NEUTRAL, budget_millions: 1e6, org_transformation: 0.7, vendor_cooperation: 0.6, gov_cooperation: 0.7, ...sl }).sl;
  out.fullPro_P_2030 = full(2030, OC, { ...NEUTRAL, budget_millions: 1e6, org_transformation: 0.7, vendor_cooperation: 0.6, gov_cooperation: 0.7, ...sl }).p;
  out.fullFav_SL_2030 = full(2030, OC, { ...APP, budget_millions: 1e6, gov_cooperation: 1, vendor_cooperation: 1, org_transformation: 1 }).sl;
  // Proactive scan: first year breach < 20% (sustained), first year SL >= 3.5 / 4 / 4.5
  const scanTo = mods.scanTo ?? 2040;
  const years: number[] = [];
  for (let y = 2024; y <= scanTo + 1e-9; y += 0.25) years.push(Math.round(y * 100) / 100);
  const scan = years.map((y) => ({ y, ...story("proactive-program", y) }));
  const firstSust = (pred: (r: any) => boolean) => { for (let i = 0; i < scan.length; i++) if (scan.slice(i).every(pred)) return scan[i].y; return null; };
  out.pro_yr_P_lt20 = firstSust((r) => r.p < 0.2);
  out.pro_yr_SL35 = firstSust((r) => r.sl >= 3.5);
  out.pro_yr_SL45 = firstSust((r) => r.sl >= 4.5);
  out.pro_spent_2030 = story("proactive-program", 2030).spent;
  console.log("@@RESULT " + JSON.stringify(out));
}
