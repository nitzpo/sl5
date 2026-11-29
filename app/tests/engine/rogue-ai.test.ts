// The rogue-AI meter and the controls marked as also protecting against rogue
// AI (research/v2/decisions.md D32, 29 Nov 2026): SL1–SL5 measure human
// attackers only; the lab's own model is scored on its own meter, outside the
// SL. Which controls count against it is read from their links.
import { describe, it, expect } from "vitest";
import { scorePosture } from "../../src/engine/posture";
import { baselineStates } from "../../src/engine/baseline";
import { ownModelVectorIds, rogueAiRole } from "../../src/model/rogue-ai";
import { APP_SLIDERS, loadBlocks, loadModel } from "../load-data";
import type { BlockState } from "../../src/engine/types";

const blocks = loadBlocks();
const model = loadModel();
const own = ownModelVectorIds(model.approaches);
const SLIDERS = { ...APP_SLIDERS, budget_millions: 1e6 };

const score = (blockStates: Record<string, BlockState>, year = 2028) =>
  scorePosture({ blocks, model, blockStates, year, sliders: SLIDERS, adversaryOc: 4, modelServedExternally: true });

describe("the own model's vectors", () => {
  it("are the authored V-SELF-* vectors, read from the approaches the model itself runs", () => {
    const authored = model.vectors.filter((v) => v.id.startsWith("V-SELF-")).map((v) => v.id);
    expect([...own].sort()).toEqual(authored.sort());
  });
});

describe("which controls also counter rogue AI", () => {
  const role = (id: string) => rogueAiRole(blocks.find((b) => b.id === id)!, own);

  it("marks a control by its links: also, only, or not at all", () => {
    // Every link on the own model's steps.
    // AI-10 lost its partial link on prompt-triggered code execution (V-ML-3)
    // with the research-list review (B3, the user's Notion row 41), so it is
    // rogue-AI-only now.
    for (const id of ["AI-02", "AI-05", "AI-06", "AI-10", "AI-11"]) expect(role(id), id).toBe("only");
    for (const id of ["KEY-01", "NET-01", "AI-01"]) expect(role(id), id).toBe("also");
    expect(role("PHY-01")).toBeNull();
    const marked = blocks.filter((b) => rogueAiRole(b, own));
    expect(marked.length).toBeGreaterThan(10);
    expect(marked.length).toBeLessThan(blocks.length);
  });

  it("a rogue-AI-only control, built on its own, moves the rogue-AI meter and no human tier", () => {
    const base = baselineStates(blocks);
    const before = score(base);
    for (const b of blocks.filter((x) => rogueAiRole(x, own) === "only")) {
      const after = score({ ...base, [b.id]: "mature" });
      expect(after.tiers.map((t) => t.p), b.id).toEqual(before.tiers.map((t) => t.p));
      expect(after.sl, b.id).toEqual(before.sl);
      expect(after.rogueAi.p, b.id).toBeLessThanOrEqual(before.rogueAi.p);
    }
    // Together they hold the own model back.
    const onlyIds = blocks.filter((x) => rogueAiRole(x, own) === "only").map((x) => x.id);
    const all = score({ ...base, ...Object.fromEntries(onlyIds.map((id) => [id, "mature" as const])) });
    expect(all.rogueAi.p).toBeLessThan(before.rogueAi.p);
  });
});
