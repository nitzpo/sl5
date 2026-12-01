// Old share links and saved postures name blocks that Phase 2 merged away
// (PER-05, SC-02, ...) and predate the new sliders and the future toggle. They
// must still load, onto the equivalent posture.
import { describe, it, expect } from "vitest";
import { migratePersistedState, OLD_LINK_AI_AFTER_2030, type PersistedState } from "../../src/store/persistence";
import { DEFAULT_SLIDERS } from "../../src/store/simulation";
import { LEGACY_BLOCK_IDS, migrateBlockOrder, migrateBlockStates } from "../../src/engine/catalogue";
import type { BlockState, Sliders } from "../../src/engine/types";
import { loadBlocks } from "../load-data";

const OLD_SLIDERS = {
  ai_timeline: 0.5,
  gov_cooperation: 0.2,
  vendor_cooperation: 0.3,
  budget_millions: 200,
  org_transformation: 0.3,
  risk_tolerance: 0.5,
} as Sliders; // a pre-Phase-2 save: no sl_bar, no ai_propensity

function oldSave(blockStates: Record<string, BlockState>, advanceOrder?: string[]): PersistedState {
  return {
    blockStates,
    advanceOrder,
    year: 2027,
    perspective: "ciso",
    adversaryOc: 4,
    sliders: OLD_SLIDERS,
    modelServedExternally: true,
  };
}

describe("saved-state migration of merged block ids", () => {
  const ids = new Set(loadBlocks().map((b) => b.id));

  it("maps every merged-away id onto blocks that exist", () => {
    for (const [old, to] of Object.entries(LEGACY_BLOCK_IDS)) {
      expect(ids.has(old)).toBe(false);
      for (const id of to) expect(ids.has(id), `${old} → ${id}`).toBe(true);
    }
  });

  it("carries a merged block's state onto its successor, keeping the more advanced one", () => {
    const m = migrateBlockStates({
      "PER-05": "mature",
      "PER-03": "implementing",
      "SC-02": "investing",
      "SC-06": "deployed",
      "PHY-05": "implementing",
      "NET-01": "deployed",
    });
    expect(m["PER-03"]).toBe("mature");
    expect(m["SC-08"]).toBe("deployed");
    expect(m["PHY-08"]).toBe("implementing");
    expect(m["NET-01"]).toBe("deployed");
    for (const old of ["PER-05", "SC-02", "SC-06", "PHY-05"]) expect(m[old]).toBeUndefined();
  });

  it("splits AI-03 across both halves of the channel defence it was folded into", () => {
    const m = migrateBlockStates({ "AI-03": "deployed", "AI-07": "mature" });
    expect(m["AI-07"]).toBe("mature");
    expect(m["AI-08"]).toBe("deployed");
  });

  it("keeps the funding order, with each successor at its first position", () => {
    expect(migrateBlockOrder(["NET-01", "SC-02", "PER-05", "SC-06", "PER-03", "AI-03"])).toEqual([
      "NET-01",
      "SC-08",
      "PER-03",
      "AI-07",
      "AI-08",
    ]);
  });

  it("is idempotent", () => {
    const once = migratePersistedState(oldSave({ "PER-07": "deployed", "HW-10": "investing" }, ["PER-07", "HW-10"]));
    expect(migratePersistedState(once)).toEqual(once);
  });

  it("fills sliders added since the save", () => {
    const m = migratePersistedState(oldSave({}));
    expect(m.sliders.sl_bar).toBe(0.2);
    expect(m.sliders.ai_propensity).toBe(0.5);
    // ...without touching a value the save did have.
    expect(m.sliders.gov_cooperation).toBe(0.2);
    const kept = migratePersistedState({ ...oldSave({}), sliders: { ...OLD_SLIDERS, sl_bar: 0.1, ai_propensity: 0.9 } });
    expect(kept.sliders.sl_bar).toBe(0.1);
    expect(kept.sliders.ai_propensity).toBe(0.9);
  });

  it("keeps the budget an old save or link carries, whatever the default", () => {
    // Dec 2026: the default is $1B of new money over 2026–2030. Old links carry
    // an explicit budget (every one has since v1) and keep it.
    expect(DEFAULT_SLIDERS.budget_millions).toBe(1000);
    expect(migratePersistedState(oldSave({})).sliders.budget_millions).toBe(200);
    for (const millions of [0, 50, 3000, 10000]) {
      const kept = migratePersistedState({ ...oldSave({}), sliders: { ...OLD_SLIDERS, budget_millions: millions } });
      expect(kept.sliders.budget_millions).toBe(millions);
    }
  });

  it("opens an old save or link at the default build pace and with the model never leaving the API", () => {
    // Both settings arrived on 29 Nov 2026 (Notion rows 11, 21–22). A save from
    // before them reads as the defaults: three-quarters toward slow, never.
    const m = migratePersistedState(oldSave({}));
    expect(m.sliders.build_pace).toBe(0.75);
    expect(m.servingTrigger).toEqual({ kind: "never" });
    const kept = migratePersistedState({
      ...oldSave({}),
      sliders: { ...OLD_SLIDERS, build_pace: 0.25 },
      servingTrigger: { kind: "capability", level: 0.8 },
    });
    expect(kept.sliders.build_pace).toBe(0.25);
    expect(kept.servingTrigger).toEqual({ kind: "capability", level: 0.8 });
    expect(migratePersistedState({ ...oldSave({}), servingTrigger: { kind: "year", year: 2029 } }).servingTrigger).toEqual({ kind: "year", year: 2029 });
    // A malformed trigger in a hand-edited link is "never", not a crash.
    expect(migratePersistedState({ ...oldSave({}), servingTrigger: { kind: "soon" } as never }).servingTrigger).toEqual({ kind: "never" });
    expect(migratePersistedState({ ...oldSave({}), servingTrigger: { kind: "year" } as never }).servingTrigger).toEqual({ kind: "never" });
    expect(migratePersistedState(kept)).toEqual(kept);
  });

  it("opens an old save or link with AI after 2030 as the one constant says, and keeps a link's own choice", () => {
    // The setting arrived with the Nov 2026 batch (B5). What an older link loads
    // as is the user's call (Q6), held in one constant: "flat" until they say.
    expect(OLD_LINK_AI_AFTER_2030).toBe("flat");
    expect(DEFAULT_SLIDERS.ai_after_2030).toBe("rising");
    expect(migratePersistedState(oldSave({})).sliders.ai_after_2030).toBe(OLD_LINK_AI_AFTER_2030);
    for (const mode of ["rising", "flat"] as const) {
      const kept = migratePersistedState({ ...oldSave({}), sliders: { ...OLD_SLIDERS, ai_after_2030: mode } });
      expect(kept.sliders.ai_after_2030).toBe(mode);
      expect(migratePersistedState(kept)).toEqual(kept);
    }
    // A malformed value in a hand-edited link reads as an old link.
    expect(migratePersistedState({ ...oldSave({}), sliders: { ...OLD_SLIDERS, ai_after_2030: "soon" as never } }).sliders.ai_after_2030).toBe(OLD_LINK_AI_AFTER_2030);
  });

  it("drops the retired future toggle and the FUT-xx blocks it counted", () => {
    // Saves and links from before the Nov 2026 recalibration may carry both.
    const m = migratePersistedState({
      ...oldSave({ "FUT-01": "mature", "FUT-05": "deployed", "NET-01": "deployed" }, ["FUT-01", "NET-01", "FUT-05"]),
      futureCapabilities: true,
    });
    expect("futureCapabilities" in m).toBe(false);
    expect(m.blockStates).toEqual({ "NET-01": "deployed" });
    expect(m.advanceOrder).toEqual(["NET-01"]);
    expect(migratePersistedState(m)).toEqual(m);
  });

  it("leaves every migrated id pointing at a real block", () => {
    const every = Object.fromEntries([...Object.keys(LEGACY_BLOCK_IDS), "NET-01"].map((id) => [id, "deployed" as BlockState]));
    const m = migratePersistedState(oldSave(every, Object.keys(every)));
    for (const id of Object.keys(m.blockStates)) expect(ids.has(id), id).toBe(true);
    for (const id of m.advanceOrder!) expect(ids.has(id), id).toBe(true);
  });
});
