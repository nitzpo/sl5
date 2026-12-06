// Each story's arc, month by month, as playback shows it to a reader on the
// defaults, and every caption checked against it:
//
//   node scripts/run-ts.mjs scripts/story-trace.ts [story-id] [--months]
//
// Use it to rewrite the captions in src/timelapse/scripts.ts after the numbers
// move (a data change, a recalibration). It prints, per story:
//
// - the plan: research track, what the budget leaves out, the cost;
// - the arc: every month where the level, "only just", a tier's band or the
//   limiting tier and its way in changes, with what lands that month
//   (`--months`: every month);
// - each caption with the rail at its year (level, bands, each contested tier's
//   way in, money spent) and the months before the next caption where the
//   level differs from the one at its year.
//
// The captions are written by hand from this; `tests/timelapse/caption-span.test.ts`
// and `tests/store/story-and-saved-posture.test.ts` check them. Every number
// goes through the pipeline playback runs (`storyWorld`, `computeScriptBlockStates`,
// `scorePosture`); nothing is computed a second way.
import fs from "fs";
import path from "path";
import { scorePosture, type PostureScore } from "../src/engine/posture";
import { DEFAULT_SLIDERS } from "../src/engine/defaults";
import type { Block, BlockState, ThreatModel } from "../src/engine/types";
import { SCRIPTS } from "../src/timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../src/timelapse/compute-script-state";
import { scheduleOptionsFor, storySchedule } from "../src/timelapse/plan";
import { storyWorld } from "../src/timelapse/story-world";
import { TIMELINE_END, quantizeYear } from "../src/utils/timeline";

const DATA = path.join(import.meta.dirname, "../public/data");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf-8"));
const blocks: Block[] = fs
  .readdirSync(DATA)
  .filter((f) => f.startsWith("blocks-") && f.endsWith(".json"))
  .sort()
  .flatMap((f) => read(f));
const model: ThreatModel = { vectors: read("vectors.json"), approaches: read("approaches.json"), scenarios: read("scenarios.json") };

const BAND = { "usually fails": "fails", contested: "CONTESTED", "usually succeeds": "SUCCEEDS" } as const;
/** "2030.33" → "May 2030". */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (year: number) => `${MONTHS[Math.round((year % 1) * 12) % 12]} ${Math.floor(year + 1e-9)}`;
const money = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${m.toFixed(0)}M`);

function tiersLine(s: PostureScore): string {
  return s.tiers.map((t) => `OC${t.tier} ${BAND[t.band]}${t.band === "usually fails" ? "" : ` (${t.easiestApproach})`}`).join(" · ");
}

export function main(args: string[]) {
  const only = args.find((a) => !a.startsWith("--"));
  const everyMonth = args.includes("--months");
  for (const s of SCRIPTS.filter((x) => x.type === "scripted" && (!only || x.id === only))) {
    const { sliders, modelServedExternally } = storyWorld(s, { sliders: DEFAULT_SLIDERS }, blocks);
    // The world playback scores it in: a threat-ordered plan reads it (D34).
    const opts = scheduleOptionsFor(sliders, undefined, { model, modelServedExternally });
    const order = scriptAdvanceOrder(s, blocks, opts);
    const start = s.startYear ?? 2026;
    const at = (year: number) =>
      scorePosture({
        blocks,
        model,
        blockStates: computeScriptBlockStates(s, year, blocks, opts),
        advanceOrder: order,
        year,
        sliders,
        adversaryOc: 4,
        modelServedExternally,
      });

    console.log(`\n=== ${s.name} (${s.id}) — budget ${money(sliders.budget_millions)}, gov ${sliders.gov_cooperation}, vendors ${sliders.vendor_cooperation}, org ${sliders.org_transformation}`);
    const sched = storySchedule(s, blocks, opts);
    if (sched) {
      console.log(`plan: ${sched.queue.length + sched.research.length} programmes, ${money(sched.costMillions)}, ${sched.capacity} in build at once`);
      console.log(`research on day one: ${sched.research.join(", ") || "none"}`);
      console.log(`left out: ${sched.leftOut.map((l) => `${l.blockId} (${l.reason})`).join(", ") || "nothing"}`);
      if (sched.waves.length) {
        // The threat-first start order: what each half-year worked on.
        console.log("start order (threat-first; * = for the own model alone, ° = today's order):");
        for (const w of sched.waves) {
          const picks = w.picks.map((p) => `${p.ids.join("+")}${p.track === "order" ? "°" : p.tier === null ? "*" : ""}`).join(" ");
          console.log(`  ${when(w.year).padEnd(8)} OC${w.target ?? "-"} via ${w.approach ?? "-"}, rogue-AI overall ${w.rogueAi.toFixed(2)}: ${picks}`);
        }
      }
    }

    // The arc.
    console.log("\narc:");
    let prev: PostureScore | null = null;
    const rows: { year: number; s: PostureScore }[] = [];
    for (let m = 0; start + m / 12 <= TIMELINE_END + 1e-9; m++) {
      const year = quantizeYear(start + m / 12);
      const sc = at(year);
      rows.push({ year, s: sc });
      const landed = prev
        ? blocks
            .filter((b) => prev!.effectiveStates[b.id] !== sc.effectiveStates[b.id] && ["deployed", "mature"].includes(sc.effectiveStates[b.id]))
            .map((b) => `${b.id} ${sc.effectiveStates[b.id] as BlockState}`)
        : [];
      const changed =
        !prev ||
        prev.sl.level !== sc.sl.level ||
        prev.sl.marginal !== sc.sl.marginal ||
        tiersLine(prev) !== tiersLine(sc) ||
        prev.sl.limitedBy?.approach !== sc.sl.limitedBy?.approach;
      if (everyMonth || changed || landed.length) {
        console.log(
          `  ${when(year).padEnd(8)} ${year.toFixed(2)}  SL${sc.sl.level}${sc.sl.marginal ? " only just" : ""} (${sc.sl.value.toFixed(2)})  spent ${money(sc.spentMillions)}  |  ${tiersLine(sc)}${landed.length ? `\n${" ".repeat(20)}lands: ${landed.join(", ")}` : ""}`
        );
      }
      prev = sc;
    }

    // The captions against it.
    console.log("\ncaptions:");
    const anns = s.annotations ?? [];
    anns.forEach((a, i) => {
      const year = quantizeYear(a.atYear);
      const sc = rows.find((r) => Math.abs(r.year - year) < 1e-9)!.s;
      const until = (anns[i + 1]?.atYear ?? TIMELINE_END) - 0.5;
      const off = rows.filter((r) => r.year > year + 1e-9 && r.year < until - 1e-9 && r.s.sl.level !== sc.sl.level).map((r) => `${when(r.year)} SL${r.s.sl.level}`);
      console.log(`  ${a.atYear}: “${a.message}”${a.highlight ? `  [${a.highlight.type} ${a.highlight.id}]` : ""}`);
      console.log(`      rail: SL${sc.sl.level}${sc.sl.marginal ? " only just" : ""} · ${tiersLine(sc)} · spent ${money(sc.spentMillions)}`);
      if (a.highlight?.type === "block") console.log(`      ${a.highlight.id}: ${sc.effectiveStates[a.highlight.id]}`);
      if (off.length) console.log(`      level differs before the next caption (−6 months): ${off.join(", ")}`);
    });
  }
}
