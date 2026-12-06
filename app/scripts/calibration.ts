// Regenerates the calibration tables in research/scoring-model.md from the
// shipped engine and data:
//
//   node scripts/run-ts.mjs scripts/calibration.ts
//
// Every number goes through `scorePosture`, the same pipeline the app runs, in
// the app's own default world (`DEFAULT_SLIDERS`).
import fs from "fs";
import path from "path";
import { scorePosture, type PostureScore } from "../src/engine/posture";
import { baselineStates } from "../src/engine/baseline";
import { SCRIPTS } from "../src/timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../src/timelapse/compute-script-state";
import { scheduleOptionsFor, storySliderOverrides } from "../src/timelapse/plan";
import { DEFAULT_SLIDERS } from "../src/engine/defaults";
import type { Block, BlockState, Sliders, ThreatModel } from "../src/engine/types";

const DATA = path.join(import.meta.dirname, "../public/data");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf-8"));
const blocks: Block[] = fs
  .readdirSync(DATA)
  .filter((f) => f.startsWith("blocks-") && f.endsWith(".json"))
  .sort()
  .flatMap((f) => read(f));
const model: ThreatModel = {
  vectors: read("vectors.json"),
  approaches: read("approaches.json"),
  scenarios: read("scenarios.json"),
};

/** The app's opening world (engine/defaults.ts): the standard bar, the
 * default AI pace and AI rising after 2030, builds three-quarters toward slow,
 * $1B of new security money. */
const APP: Sliders = DEFAULT_SLIDERS;
const FAVOURABLE: Sliders = { ...APP, gov_cooperation: 1, vendor_cooperation: 1, org_transformation: 1, budget_millions: 1e6 };
const YEARS = [2026, 2028, 2030, 2035];

const all = (state: BlockState): Record<string, BlockState> => Object.fromEntries(blocks.map((b) => [b.id, state]));
/** The research-required controls (`research_required`), the ones SL5 waits on. */
const RESEARCH = blocks.filter((b) => b.research_required).map((b) => b.id);

interface Row {
  label: string;
  run: (year: number, served: boolean, world: "app" | "favourable") => PostureScore;
}

const STORIES = ["do-nothing", "budget-constrained", "reactive-ciso", "proactive-program", "crash-program"];

const rows: Row[] = [
  {
    label: "Undefended lab",
    run: (year, served, world) =>
      scorePosture({
        blocks,
        model,
        blockStates: all("not_started"),
        year,
        sliders: world === "app" ? APP : FAVOURABLE,
        adversaryOc: 4,
        modelServedExternally: served,
      }),
  },
  {
    label: "2026 baseline",
    run: (year, served, world) =>
      scorePosture({
        blocks,
        model,
        blockStates: baselineStates(blocks),
        year,
        sliders: world === "app" ? APP : FAVOURABLE,
        adversaryOc: 4,
        modelServedExternally: served,
      }),
  },
  ...STORIES.map(
    (id): Row => ({
      label: SCRIPTS.find((s) => s.id === id)!.name,
      run: (year, served, world) => {
        const script = SCRIPTS.find((s) => s.id === id)!;
        // As the app plays it for a reader on the defaults (`storyWorld`):
        // the world, then the story's own sliders over it.
        const sliders = { ...(world === "app" ? APP : FAVOURABLE), ...storySliderOverrides(script, blocks) } as Sliders;
        // The story's schedule in this world: its build pace and government
        // partnership (which shortens construction, B2), as playback has it,
        // and for a threat-ordered plan its start order chosen in this world,
        // served or not (D34).
        const schedule = scheduleOptionsFor(sliders, undefined, { model, modelServedExternally: served });
        return scorePosture({
          blocks,
          model,
          blockStates: computeScriptBlockStates(script, year, blocks, schedule),
          advanceOrder: scriptAdvanceOrder(script, blocks, schedule),
          year,
          sliders,
          adversaryOc: 4,
          modelServedExternally: served,
        });
      },
    })
  ),
  {
    label: "Full catalogue",
    run: (year, served, world) =>
      scorePosture({
        blocks,
        model,
        blockStates: all("mature"),
        year,
        sliders: world === "app" ? { ...APP, budget_millions: 1e6 } : FAVOURABLE,
        adversaryOc: 4,
        modelServedExternally: served,
      }),
  },
  {
    label: "Full catalogue, research controls not built",
    run: (year, served, world) =>
      scorePosture({
        blocks,
        model,
        blockStates: { ...all("mature"), ...Object.fromEntries(RESEARCH.map((id) => [id, "not_started" as BlockState])) },
        year,
        sliders: world === "app" ? { ...APP, budget_millions: 1e6 } : FAVOURABLE,
        adversaryOc: 4,
        modelServedExternally: served,
      }),
  },
];

const f2 = (p: number) => p.toFixed(2);
/** Progress truncated, not rounded: 0.998 of the way is not "1.00". */
const prog = (p: number) => (Math.floor(p * 100) / 100).toFixed(2);

function table(world: "app" | "favourable", served: boolean): string {
  const out: string[] = [];
  out.push("| Posture | Year | OC1 | OC2 | OC3 | OC4 | OC5 | SL | Limited by | Rogue AI, if misaligned |");
  out.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const row of rows) {
    for (const year of YEARS) {
      const s = row.run(year, served, world);
      const held = (p: number) => (p < s.sl.bar ? `**${f2(p)}**` : f2(p));
      const lim = s.sl.limitedBy ? `OC${s.sl.limitedBy.tier} ${s.sl.limitedBy.approach ?? ""}` : "—";
      // The rogue-AI meter is outside the SL (D32): its column comes after the
      // level, if the model is misaligned (it tries), at this year's AC band.
      out.push(
        `| ${year === 2026 ? row.label : ""} | ${year} | ${s.tiers.map((t) => held(t.p)).join(" | ")} | ${s.sl.level} + ${prog(
          s.sl.progress
        )}${s.sl.marginal ? " (marginal)" : ""} | ${lim} | ${f2(s.rogueAi.p)} (AC${s.rogueAi.acBand.toFixed(1)}) |`
      );
    }
  }
  return out.join("\n");
}

export function main() {
  console.log("### A. The app's default world (model served; the app's sliders; stories as the app plays them)\n");
  console.log(table("app", true));
  console.log("\n### B. The app's default world, model not served\n");
  console.log(table("app", false));
  console.log(
    "\n### C. Favourable world (model not served; full government, vendor and organisational cooperation; stories keep their own overrides)\n"
  );
  console.log(table("favourable", false));
  console.log("\n### D. Favourable world, model served (on the public API: distillation is an approach)\n");
  console.log(table("favourable", true));
  for (const year of [2030, 2035]) {
    const at = STORIES.map((id) => {
      const r = rows.find((x) => x.label === SCRIPTS.find((s) => s.id === id)!.name)!.run(year, true, "app");
      return `${SCRIPTS.find((s) => s.id === id)!.name} ${r.sl.value.toFixed(2)}`;
    });
    console.log(`\nStories at ${year} (SL value, served): ${at.join(" · ")}`);
  }
}
