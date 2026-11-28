// Tornado outputs for ONE parameter setting. Prints one JSON line.
//
//   SL5_KNOBS='{"DESIGN_TIER_RELIEF":0.5}'  (engine constants; needs apply-knobs.mjs once)
//   SL5_DATA='{"sliders":{"sl_bar":0.1}}'   (data / slider perturbations, applied in memory)
//   node scripts/run-ts.mjs scripts/tornado/outputs.ts
//
// Worlds are exactly scripts/calibration.ts's: the app's default world, model
// served; stories at neutral sliders plus their own overrides; full catalogue at
// the app sliders with an unlimited budget.
//
// SL5_DATA keys (all optional):
//   sliders:      Partial<Sliders>, applied on top of every world AND after each
//                 story's own overrides (forced), unless slidersMode = "base"
//                 (then a story's own override wins).
//   aiShift:      { mult: number, cap?: number }  every RAND vector's ai_shift × mult, then min(cap)
//   aiShiftSet:   { [vectorId]: number }          set individual ai_shift values
//   leadTime:     { research?: m, all?: m, blocks?: { [id]: m } }  × time_to_deploy_months (min & max;
//                 the 999 "research-gated" sentinel max is left alone)
//   baseline:     "deployed_to_partial" | "partial_to_deployed"
//   selfShift:    integer added to every own-model (V-SELF) score, clamped 1..5
//   structuralP:  probability for the V-X structural placeholders (default 1.0)
//   scanTo:       last year of the story scan (default 2040), step 0.25
//   gapStrong:    { [vectorId]: blockId | { block, type? } }  "what if this gap were closed":
//                 that block's link to the vector becomes strong (added if missing),
//                 optionally with a type_override (e.g. "hard_stop")
//   sng:          "strong" | "partial"  the D28 strong_needs_government links: flag removed
//                 (always strong, pre-D28) or downgraded to partial (review verdict, no gov exception)
//   noExitsByEntry: true  drop the D28 exits_by_entry pairing on every approach
//   structuralSet: { [vectorId]: p }  set one structural placeholder's p (V-X-1..5) at every tier
//   served:       false  every world and story with the model NOT served (default: served)
import fs from "fs";
import path from "path";
import { scorePosture, type PostureScore } from "../../src/engine/posture";
import { baselineStates } from "../../src/engine/baseline";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates } from "../../src/timelapse/compute-script-state";
import type { Block, BlockState, Sliders, ThreatModel } from "../../src/engine/types";

const DATA_DIR = path.join(import.meta.dirname, "../../public/data");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf-8"));

interface DataMods {
  sliders?: Partial<Sliders>;
  slidersMode?: "force" | "base";
  aiShift?: { mult: number; cap?: number };
  aiShiftSet?: Record<string, number>;
  leadTime?: { research?: number; all?: number; blocks?: Record<string, number> };
  baseline?: "deployed_to_partial" | "partial_to_deployed";
  selfShift?: number;
  structuralP?: number;
  scanTo?: number;
  gapStrong?: Record<string, string | { block: string; type?: string }>;
  sng?: "strong" | "partial";
  noExitsByEntry?: boolean;
  structuralSet?: Record<string, number>;
  served?: boolean;
}

export function load(mods: DataMods) {
  const blocks: Block[] = fs
    .readdirSync(DATA_DIR)
    .filter((f) => f.startsWith("blocks-") && f.endsWith(".json"))
    .sort()
    .flatMap((f) => read(f));
  const model: ThreatModel = { vectors: read("vectors.json"), approaches: read("approaches.json"), scenarios: read("scenarios.json") };

  for (const v of model.vectors as any[]) {
    if (v.source === "rand" && mods.aiShift && typeof v.ai_shift === "number") {
      let s = v.ai_shift * mods.aiShift.mult;
      if (mods.aiShift.cap !== undefined) s = Math.min(mods.aiShift.cap, s);
      v.ai_shift = s;
    }
    if (mods.aiShiftSet && v.id in mods.aiShiftSet) v.ai_shift = mods.aiShiftSet[v.id];
    if (v.source === "authored" && mods.selfShift) {
      for (const k of Object.keys(v.ai_feasibility)) v.ai_feasibility[k] = Math.min(5, Math.max(1, v.ai_feasibility[k] + mods.selfShift));
    }
    if (v.source === "structural" && mods.structuralP !== undefined) {
      for (const k of Object.keys(v.structural_p)) v.structural_p[k] = mods.structuralP;
    }
    if (v.source === "structural" && mods.structuralSet && v.id in mods.structuralSet) {
      for (const k of Object.keys(v.structural_p)) v.structural_p[k] = mods.structuralSet[v.id];
    }
  }
  if (mods.noExitsByEntry) for (const a of model.approaches as any[]) delete a.exits_by_entry;
  for (const [vid, spec] of Object.entries(mods.gapStrong ?? {})) {
    const bid = typeof spec === "string" ? spec : spec.block;
    const type = typeof spec === "string" ? undefined : spec.type;
    const b = (blocks as any[]).find((x) => x.id === bid);
    if (!b) throw new Error("gapStrong: no block " + bid);
    b.counters = b.counters ?? [];
    let c = b.counters.find((x: any) => x.vector_id === vid);
    if (!c) b.counters.push((c = { vector_id: vid, strength: "strong" }));
    c.strength = "strong";
    delete c.strong_needs_government;
    if (type) c.type_override = type;
  }
  if (mods.sng)
    for (const b of blocks as any[])
      for (const c of b.counters ?? [])
        if (c.strong_needs_government) {
          if (mods.sng === "strong") delete c.strong_needs_government;
          else c.strength = "partial";
        }
  for (const b of blocks as any[]) {
    const lt = mods.leadTime;
    if (lt) {
      let m = lt.all ?? 1;
      if (b.research_required && lt.research) m *= lt.research;
      if (lt.blocks && b.id in lt.blocks) m *= lt.blocks[b.id];
      if (m !== 1) {
        const t = b.dimensions.time_to_deploy_months;
        t.min = t.min * m;
        if (t.max < 600) t.max = t.max * m;
      }
    }
    if (mods.baseline === "deployed_to_partial" && b.current_state?.baseline_state === "deployed")
      b.current_state.baseline_state = "partially_deployed";
    if (mods.baseline === "partial_to_deployed" && b.current_state?.baseline_state === "partially_deployed")
      b.current_state.baseline_state = "deployed";
  }
  return { blocks, model };
}

export function main() {
  const mods: DataMods = JSON.parse(process.env.SL5_DATA || "{}");
  const { blocks, model } = load(mods);
  const sl = mods.sliders ?? {};
  const force = mods.slidersMode !== "base";

  const APP: Sliders = {
    ai_timeline: 0.5,
    gov_cooperation: 0.2,
    vendor_cooperation: 0.3,
    budget_millions: 200,
    org_transformation: 0.3,
    risk_tolerance: 0.5,
    sl_bar: 0.2,
    ai_propensity: 0.5,
    ...sl,
  };
  const NEUTRAL: Sliders = { ...APP, gov_cooperation: 0.5, vendor_cooperation: 0.5, org_transformation: 0.5, budget_millions: 2000, ...sl };
  const all = (s: BlockState) => Object.fromEntries(blocks.map((b) => [b.id, s])) as Record<string, BlockState>;
  const RESEARCH = blocks.filter((b) => b.research_required).map((b) => b.id);
  const served = mods.served ?? true;

  const base = (year: number) =>
    scorePosture({ blocks, model, blockStates: baselineStates(blocks), year, sliders: APP, adversaryOc: 4, modelServedExternally: served });
  const full = (year: number, noResearch = false) =>
    scorePosture({
      blocks,
      model,
      blockStates: noResearch ? { ...all("mature"), ...Object.fromEntries(RESEARCH.map((id) => [id, "not_started" as BlockState])) } : all("mature"),
      year,
      sliders: { ...APP, budget_millions: 1e6 },
      adversaryOc: 4,
      modelServedExternally: served,
    });
  const story = (id: string, year: number, shift = 0): PostureScore => {
    const orig = SCRIPTS.find((s) => s.id === id)!;
    const script = shift
      ? { ...orig, deployments: (orig.deployments ?? []).map((d) => ({ ...d, startYear: d.startYear + shift })) }
      : orig;
    const sliders = { ...NEUTRAL, ...(script.sliderOverrides ?? {}), ...(force ? sl : {}) } as Sliders;
    return scorePosture({
      blocks,
      model,
      blockStates: computeScriptBlockStates(script, year, blocks),
      advanceOrder: (script.deployments ?? []).map((d) => d.blockId),
      year,
      sliders,
      adversaryOc: 4,
      modelServedExternally: served,
    });
  };

  const scanTo = mods.scanTo ?? 2040;
  const years: number[] = [];
  for (let y = 2024; y <= scanTo + 1e-9; y += 0.25) years.push(Math.round(y * 100) / 100);
  const scan = (id: string, shift = 0) =>
    years.map((y) => {
      const r = story(id, y, shift);
      return { y, level: r.sl.level, value: r.sl.value };
    });
  const firstReach = (s: { y: number; level: number }[], n: number) => s.find((r) => r.level >= n)?.y ?? null;
  const firstSustained = (s: { y: number; level: number }[], n: number) => {
    for (let i = 0; i < s.length; i++) if (s.slice(i).every((r) => r.level >= n)) return s[i].y;
    return null;
  };
  /** Years where the level falls back after having been higher (non-monotone in time). */
  const dips = (s: { y: number; level: number }[]) => {
    const out: string[] = [];
    let best = -1;
    for (const r of s) {
      if (r.level < best) out.push(`${r.y}:SL${r.level}<${best}`);
      best = Math.max(best, r.level);
    }
    return out;
  };

  const pro = scan("proactive-program");
  const crash = scan("crash-program");
  const crash26 = scan("crash-program", 2);
  const lim = (s: PostureScore) => (s.sl.limitedBy ? `OC${s.sl.limitedBy.tier} ${s.sl.limitedBy.approach ?? ""}`.trim() : "-");

  const b26 = base(2026), b30 = base(2030);
  const f26 = full(2026), f30 = full(2030);
  const p30 = story("proactive-program", 2030);
  const r30 = story("reactive-ciso", 2030);
  const c30 = story("crash-program", 2030);
  const stories2030 = ["do-nothing", "budget-constrained", "reactive-ciso", "proactive-program", "crash-program"].map(
    (id) => story(id, 2030).sl.value
  );

  const out = {
    O1_base2026: b26.sl.value,
    O1_base2030: b30.sl.value,
    O2_pro2030: p30.sl.value,
    O2_proSL4: firstReach(pro, 4),
    O2_proSL5: firstReach(pro, 5),
    O3_crashSL5: firstReach(crash, 5),
    O2_proSL3s: firstSustained(pro, 3),
    O2_proSL4s: firstSustained(pro, 4),
    O2_proSL5s: firstSustained(pro, 5),
    O3_crashSL4: firstReach(crash, 4),
    O3_crashSL5f: firstReach(crash, 5),
    O3_crash2030: c30.sl.value,
    O4_react2030: r30.sl.value,
    O5_full2026: f26.sl.value,
    O5_full2030: f30.sl.value,
    O5_fullOC5_2030: f30.tiers[4].p,
    O6_ownModel2030: f30.aiInsider.p,
    // extras
    x: {
      proSL4_sustained: firstSustained(pro, 4),
      proSL5_sustained: firstSustained(pro, 5),
      crashSL5_sustained: firstSustained(crash, 5),
      crash2030: c30.sl.value,
      proDips: dips(pro),
      crashDips: dips(crash),
      fullNoResearch2030: full(2030, true).sl.value,
      fullNoResearch2026: full(2026, true).sl.value,
      stories2030,
      storyOrderOk: stories2030.every((v, i) => i === 0 || v >= stories2030[i - 1]),
      base2026_OC3: b26.tiers[2].p,
      base2026_OC2: b26.tiers[1].p,
      limBase2030: lim(b30),
      limPro2030: lim(p30),
      limFull2030: lim(f30),
      limReact2030: lim(r30),
      fullOC5_2026: f26.tiers[4].p,
      fullOwn2026: f26.aiInsider.p,
      q_full2030: f30.detection.q,
      limCrash2030: lim(c30),
      base26_tierP: b26.tiers.map((t) => Math.round(t.p * 1000) / 1000),
      base26_easiest: b26.tiers.map((t) => t.easiestApproach),
      crash26_2030: story("crash-program", 2030, 2).sl.value,
      crash26_SL4: firstReach(crash26, 4),
      crash26_SL5: firstReach(crash26, 5),
      crash_2032: crash.find((r) => r.y === 2032)?.value,
      crash_2035: crash.find((r) => r.y === 2035)?.value,
      pro_2035: pro.find((r) => r.y === 2035)?.value,
      fullServedOff2030: scorePosture({ blocks, model, blockStates: all("mature"), year: 2030, sliders: { ...APP, budget_millions: 1e6 }, adversaryOc: 4, modelServedExternally: false }).sl.value,
      fullFav2030: scorePosture({ blocks, model, blockStates: all("mature"), year: 2030, sliders: { ...APP, budget_millions: 1e6, gov_cooperation: 1, vendor_cooperation: 1, org_transformation: 1 }, adversaryOc: 4, modelServedExternally: false }).sl.value,
    },
  };
  console.log("@@RESULT " + JSON.stringify(out));
}
