import fs from "fs";
import path from "path";
import { useSimulationStore } from "./src/store/simulation.ts";
import { startChangeTracking, useChangeStore } from "./src/store/last-change.ts";
import { postureInput } from "./src/store/derived.ts";
import { whatsNext, togetherWords } from "./src/model/whats-next.ts";
import { whatWouldHelp } from "./src/model/what-would-help.ts";
import { BUDGET_RANGE } from "./src/model/settings.ts";
import type { Block } from "./src/engine/types.ts";

export function main() {
  const dir = path.join(import.meta.dirname, "public/data");
  const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8"));
  const blocks: Block[] = fs.readdirSync(dir).filter((f) => f.startsWith("blocks-")).flatMap(read);
  const model = { vectors: read("vectors.json"), approaches: read("approaches.json"), scenarios: read("scenarios.json") };
  const sim = useSimulationStore.getState();
  sim.loadData(blocks, model, read("world-state.json").oc_definitions);
  startChangeTracking();
  const show = (label: string) => {
    const c = useChangeStore.getState().change;
    console.log(`\n[${label}]`, c ? [c.what, c.level, ...c.bands, c.way, c.why, `chip: ${c.chip}`].filter(Boolean).join(" | ") : "none");
  };
  const s = () => useSimulationStore.getState();
  const n0 = whatsNext(postureInput(s()));
  console.log("\nwhats next at start", n0?.tier, n0?.approach, n0?.picks.map((c) => c.blockIds.join("+")), n0?.cost, n0?.together, togetherWords(n0!));
  for (const e of whatWouldHelp(postureInput(s()), { budgetMax: BUDGET_RANGE.max, servesModel: true })) {
    console.log(`\n${e.label}: ${e.now} → ${e.best} | ${e.levelLine} ${e.bandLines.join(" ")} | unlocks ${e.unlocks} | stronger ${e.stronger} (+${e.unbuilt}) | ${e.notes.join(" / ")}`);
  }
  s().stepBlockState("NET-01", 1); show("air gap 1");
  s().stepBlockState("NET-01", 1); show("air gap 2");
  s().stepBlockState("NET-01", 1); show("air gap 3");
  s().stepBlockState("DEC-01", 1); show("decoys 1");
  s().stepBlockState("DEC-01", 1); show("decoys 2");
  s().stepBlockState("DEC-01", 1); show("decoys 3");
  s().stepBlockState("PHY-03", 1); s().setBlockState("PHY-03", "deployed"); show("mantraps deployed");
  s().setSlider("gov_cooperation", 1); show("gov full");
  s().setSlider("ai_timeline", 1); show("ai fast");
  s().setSlider("ai_timeline", 0.5); show("ai back");
  s().setYear(2030); show("year 2030");
  s().setYear(2026);
  s().stepBlockState("PHY-01", 1); show("SCIF 1");
  const n = whatsNext(postureInput(s()));
  console.log("\nwhats next", n?.tier, n?.approach, n?.picks.map((c) => c.blockIds.join("+")), n?.cost, n?.together, togetherWords(n!));
  for (const e of whatWouldHelp(postureInput(s()), { budgetMax: BUDGET_RANGE.max, servesModel: true })) {
    console.log(`\n${e.label}: ${e.now} → ${e.best} | ${e.levelLine} ${e.bandLines.join(" ")} | unlocks ${e.unlocks} | stronger ${e.stronger} (+${e.unbuilt}) | ${e.notes.join(" / ")}`);
  }
}
