// The engine's numbers the SL5Con deck quotes, written to
// research/sl5con/model-values.json and labelled with the engine commit:
//
//   node scripts/run-ts.mjs scripts/model-values.ts      (or: npm run model-values)
//
// Rerun it after the numbers are recomputed, from a clean tree, and commit the
// JSON. Every number goes through the engine's own pipeline (`scorePosture`,
// `storySlOutcome`, the schedule's months function), as the app and the deck
// run it; nothing here is computed a second way.
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { scorePosture } from "../src/engine/posture";
import { DEFAULT_BUDGET_MILLIONS, DEFAULT_SLIDERS, BUDGET_RANGE } from "../src/engine/defaults";
import { GAP_HOSTS, GAP_METER, OPERATOR_MANIPULATION_GAP, gapLinkOverrides, type GapId, type GapState } from "../src/engine/overrides";
import { SERVING_NEVER, type ServingTrigger } from "../src/engine/serving";
import type { Block, BlockState, Sliders, ThreatModel } from "../src/engine/types";
import { storySlOutcome } from "../src/model/race";
import { SCRIPTS } from "../src/timelapse/scripts";
import { planCapacity, scheduleMonths, scheduleOptionsFor, storySliderOverrides } from "../src/timelapse/plan";
import { DEFAULT_BUILD_PACE, schedulableDeployMonths } from "../src/utils/decision-windows";

const APP = path.join(import.meta.dirname, "..");
const DATA = path.join(APP, "public/data");
const OUT = path.join(APP, "../research/sl5con/model-values.json");

const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf-8"));
const blocks: Block[] = fs
  .readdirSync(DATA)
  .filter((f) => f.startsWith("blocks-") && f.endsWith(".json"))
  .sort()
  .flatMap((f) => read(f));
const model: ThreatModel = { vectors: read("vectors.json"), approaches: read("approaches.json"), scenarios: read("scenarios.json") };

/** The deck's three stories first, then the rest. */
const DECK_STORIES = ["reactive-ciso", "proactive-program", "crash-program"];
const STORIES = [...DECK_STORIES, ...SCRIPTS.filter((s) => s.type === "scripted" && !DECK_STORIES.includes(s.id)).map((s) => s.id)];
const LEAD_TIME_BLOCKS = ["PHY-01", "PER-01", "PER-04", "HW-01", "HW-02", "HW-07", "NET-05", "SRV-01"];
const YEARS = Array.from({ length: 10 }, (_, i) => 2026 + i); // 2026 … 2035
const TRIGGERS: Record<string, ServingTrigger> = { never: SERVING_NEVER, off2028: { kind: "year", year: 2028 } };
const STATES: GapState[] = ["closed", "research", "open"];

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const git = (args: string) => execSync(`git ${args}`, { cwd: APP, encoding: "utf-8" }).trim();

/** The default world with the budget lifted, so the full catalogue is bought
 * whole: every block mature. */
const FULL_SLIDERS: Sliders = { ...DEFAULT_SLIDERS, budget_millions: 1e6 };
const FULL_STATES: Record<string, BlockState> = Object.fromEntries(blocks.map((b) => [b.id, "mature" as BlockState]));
const full = (year: number, served: boolean, gaps?: Partial<Record<GapId, GapState>>) =>
  scorePosture({
    blocks,
    model,
    blockStates: FULL_STATES,
    year,
    sliders: FULL_SLIDERS,
    adversaryOc: 4,
    modelServedExternally: served,
    overrides: gaps ? { linkOverrides: gapLinkOverrides(gaps) } : undefined,
  });

function fullCatalogue() {
  const series = (served: boolean) =>
    YEARS.map((year) => {
      const s = full(year, served);
      return {
        year,
        sl: r4(s.sl.value),
        level: s.sl.level,
        limitedBy: s.sl.limitedBy ? { tier: s.sl.limitedBy.tier, approach: s.sl.limitedBy.approach } : null,
        rogueAi: { p: r4(s.rogueAi.p), overall: r4(s.rogueAi.overall), band: s.rogueAi.band },
      };
    });
  return {
    what:
      "Every block mature, in the default world (DEFAULT_SLIDERS) with the budget lifted so the whole catalogue is bought; scored through scorePosture. sl is the SL value (level + progress, the slide readout); limitedBy is the tier and approach holding it below the next level; rogueAi is the meter outside the SL (p if misaligned, overall = misalignment x p).",
    publicApi: series(true),
    notServed: series(false),
  };
}

function stories() {
  const out: Record<string, unknown> = {};
  for (const id of STORIES) {
    const byTrigger: Record<string, unknown> = {};
    for (const [name, servingTrigger] of Object.entries(TRIGGERS)) {
      const o = storySlOutcome({ blocks, model, storyId: id, world: { sliders: DEFAULT_SLIDERS, servingTrigger } });
      const at = (year: number) => o.samples.find((s) => s.year === year)!;
      byTrigger[name] = {
        heldFrom: o.heldFrom,
        firstReached: o.firstReached,
        peakSl: r4(o.peakSl),
        peakYear: o.peakYear,
        sl2030: r4(at(2030).value),
        sl2035: r4(at(2035).value),
        rogueAi2030: { p: r4(at(2030).rogueAi!.p), overall: r4(at(2030).rogueAi!.overall) },
        rogueAi2035: { p: r4(at(2035).rogueAi!.p), overall: r4(at(2035).rogueAi!.overall) },
      };
    }
    out[id] = byTrigger;
  }
  return {
    what:
      "storySlOutcome in the default world (DEFAULT_SLIDERS; each story's own sliders win over it), no overrides. never: the top model stays on the public API; off2028: it leaves the API in 2028. heldFrom: the first half-year a level holds to 2035; firstReached: the first half-year it is reached at all; peakSl: the highest SL value, first at peakYear. null: never.",
    triggers: { never: TRIGGERS.never, off2028: TRIGGERS.off2028 },
    byStory: out,
  };
}

function gapPresets() {
  const out: Record<string, unknown> = {};
  for (const gap of Object.keys(GAP_HOSTS) as GapId[]) {
    const meter = GAP_METER[gap];
    const byState: Record<string, unknown> = {};
    for (const state of STATES) {
      const g = { [gap]: state } as Partial<Record<GapId, GapState>>;
      byState[state] =
        meter === "sl"
          ? {
              publicApi: YEARS.map((year) => {
                const s = full(year, true, g);
                return { year, sl: r4(s.sl.value), level: s.sl.level };
              }),
              notServed: YEARS.map((year) => {
                const s = full(year, false, g);
                return { year, sl: r4(s.sl.value), level: s.sl.level };
              }),
            }
          : {
              rogueAi: YEARS.map((year) => {
                const s = full(year, true, g);
                return { year, p: r4(s.rogueAi.p), overall: r4(s.rogueAi.overall), band: s.rogueAi.band };
              }),
            };
    }
    // Which state the shipped map is in: the one that changes no number.
    const shippedState = STATES.find((state) =>
      YEARS.every((year) => {
        const a = full(year, true, { [gap]: state } as Partial<Record<GapId, GapState>>);
        const b = full(year, true);
        return a.sl.value === b.sl.value && a.rogueAi.p === b.rogueAi.p;
      })
    );
    out[gap] = {
      meter,
      hosts: GAP_HOSTS[gap],
      shippedState: shippedState ?? null,
      ...(gap === OPERATOR_MANIPULATION_GAP ? { operatorManipulation: true } : {}),
      ...byState,
    };
  }
  return {
    what:
      "Each gap preset (gapLinkOverrides) in each state on the default-world full catalogue (as fullCatalogue). closed: the host counters the step strongly; research: partially; open: the host's link removed (other controls' links stay). meter sl: human attackers' steps, read on the SL (publicApi and notServed); meter rogueAi: the own model's steps, read on the rogue-AI meter, never the SL. shippedState: the state the shipped map is in.",
    operatorManipulationGap: OPERATOR_MANIPULATION_GAP,
    presets: out,
  };
}

function structuralExitP() {
  const out: Record<string, unknown> = {};
  for (const v of model.vectors.filter((x) => x.source === "structural")) {
    out[v.id] = {
      name: v.name,
      stage: v.stage,
      structural_p: v.structural_p,
      approaches: model.approaches.filter((a) => Object.values(a.stages).some((list) => list.includes(v.id))).map((a) => a.id),
    };
  }
  return {
    what:
      "The structural placeholder steps' base p (vectors.json structural_p: 1.0 at every tier, 'nothing stops this stage until a defense does'). EngineOverrides.structuralExitP replaces it, by vector id, with one p at every tier; counters still apply on top. The deck's Q15 sets V-X-1, V-X-3 and V-X-4.",
    deckQuestion: ["V-X-1", "V-X-3", "V-X-4"],
    defaults: out,
  };
}

function leadTimes() {
  const storySliders = (id: string) => {
    const s = SCRIPTS.find((x) => x.id === id)!;
    return { ...DEFAULT_SLIDERS, ...storySliderOverrides(s, blocks) };
  };
  const out: Record<string, unknown> = {};
  for (const id of LEAD_TIME_BLOCKS) {
    const b = blocks.find((x) => x.id === id);
    if (!b) throw new Error(`model-values: no block ${id}`);
    const { min, max } = b.dimensions.time_to_deploy_months;
    out[id] = {
      name: b.name,
      minMonths: min,
      maxMonths: max,
      researchRequired: !!b.research_required,
      govAccelerable: !!b.gov_accelerable,
      atDefaultBuildPace: r4(schedulableDeployMonths(b, undefined, DEFAULT_BUILD_PACE, 0)),
      inDefaultWorld: r4(scheduleMonths(b, scheduleOptionsFor(DEFAULT_SLIDERS))),
      inStories: Object.fromEntries(DECK_STORIES.map((sid) => [sid, r4(scheduleMonths(b, scheduleOptionsFor(storySliders(sid))))])),
    };
  }
  return {
    what:
      "Months from a programme's start to deployed. minMonths/maxMonths: the data's range (time_to_deploy_months). atDefaultBuildPace: min + 0.75 x (max - min), no government help. inDefaultWorld: the schedule's months in the default world (its government partnership, 0.2, shortens gov-accelerable builds). inStories: in each story's own world. EngineOverrides.leadTimeMonths replaces all of these.",
    defaultBuildPace: DEFAULT_BUILD_PACE,
    blocks: out,
  };
}

function waveCapacities() {
  const out: Record<string, number> = {};
  for (const s of SCRIPTS) if (s.plan) out[s.id] = planCapacity(s.plan);
  return {
    what:
      "Programmes in build at once on each planned story's deployment track (its plan's waveCapacity). EngineOverrides.waveCapacity replaces every one; waveCapacityScale multiplies each (rounded, at least 1), and waveCapacity wins when both are given.",
    byStory: out,
  };
}

function budget() {
  const byStory: Record<string, number | null> = {};
  for (const s of SCRIPTS) if (s.type === "scripted") byStory[s.id] = storySliderOverrides(s, blocks).budget_millions ?? null;
  return {
    what:
      "New security money in $M, a total over 2026-2030. defaultMillions: the default world's (DEFAULT_SLIDERS.budget_millions). byStory: each story's own (null: the reader's); the Crash Program's is what its whole plan costs, computed from the data.",
    defaultMillions: DEFAULT_BUDGET_MILLIONS,
    range: { minMillions: BUDGET_RANGE.minMillions, stepMillions: BUDGET_RANGE.stepMillions },
    byStory,
  };
}

export function main() {
  const commit = git("rev-parse HEAD");
  const dirty = git("status --porcelain -- src public/data scripts") !== "";
  const values = {
    generatedBy: "app/scripts/model-values.ts (node scripts/run-ts.mjs scripts/model-values.ts, from app/)",
    engineCommit: commit,
    engineCommitSubject: git("log -1 --format=%s"),
    engineCommitDate: git("log -1 --format=%cs"),
    uncommittedEngineChanges: dirty,
    defaultWorld: { sliders: DEFAULT_SLIDERS, adversaryOcForReadouts: 4 },
    fullCatalogue: fullCatalogue(),
    stories: stories(),
    gapPresets: gapPresets(),
    structuralExitP: structuralExitP(),
    leadTimes: leadTimes(),
    waveCapacity: waveCapacities(),
    budget: budget(),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(values, null, 2) + "\n");
  console.log(`wrote ${path.relative(path.join(APP, ".."), OUT)} at ${commit.slice(0, 7)}${dirty ? " (with uncommitted engine changes)" : ""}`);
}
