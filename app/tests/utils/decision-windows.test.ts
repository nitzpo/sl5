import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  buildPaceOf,
  DEFAULT_BUILD_PACE,
  deployMonthsRange,
  effectiveDeployMonths,
  GOV_LEAD_FLOOR_SHARE,
  GOV_LEAD_TIME_CUT,
  schedulableDeployMonths,
  computeDecisionWindows,
  NO_DEADLINE_MONTHS,
} from "../../src/utils/decision-windows";
import { scheduleMonths, scheduleOptionsFor } from "../../src/timelapse/plan";
import type { Block } from "../../src/engine/types";

const DATA = path.join(__dirname, "../../public/data");

function loadBlocks(): Block[] {
  const blocks: Block[] = [];
  for (const file of fs.readdirSync(DATA)) {
    if (file.startsWith("blocks-") && file.endsWith(".json")) {
      blocks.push(...JSON.parse(fs.readFileSync(path.join(DATA, file), "utf-8")));
    }
  }
  return blocks;
}

const blocks = loadBlocks();
const byId = new Map(blocks.map((b) => [b.id, b]));

// At the default build pace, three-quarters of the way from each range's fast
// end to its slow end: HW-09 is 6–18 months, HW-01 30–48.
const HW09_MONTHS = 6 + 0.75 * 12;
const HW01_MONTHS = 30 + 0.75 * 18;

describe("the build pace", () => {
  it("defaults to three-quarters toward the slow end of each range", () => {
    expect(DEFAULT_BUILD_PACE).toBe(0.75);
    for (const b of blocks) {
      const { min, max } = b.dimensions.time_to_deploy_months;
      if (max >= NO_DEADLINE_MONTHS) continue;
      expect(schedulableDeployMonths(b), b.id).toBeCloseTo(min + 0.75 * (max - min), 9);
      expect(schedulableDeployMonths(b, undefined, 0), b.id).toBe(min);
      expect(schedulableDeployMonths(b, undefined, 1), b.id).toBe(max);
    }
  });

  it("keeps the fast estimate for an open-ended range, at any pace", () => {
    const open = blocks.filter((b) => b.dimensions.time_to_deploy_months.max >= NO_DEADLINE_MONTHS);
    expect(open.length).toBeGreaterThan(0);
    for (const b of open)
      for (const pace of [0, 0.75, 1]) expect(schedulableDeployMonths(b, undefined, pace)).toBe(b.dimensions.time_to_deploy_months.min);
  });

  it("gives way to a per-block lead-time override", () => {
    const hw01 = byId.get("HW-01")!;
    expect(schedulableDeployMonths(hw01, { "HW-01": 7 }, 0)).toBe(7);
    expect(schedulableDeployMonths(hw01, { "HW-01": 7 }, 1)).toBe(7);
  });

  it("reads a world's sliders, defaulting the ones saved before it existed", () => {
    expect(buildPaceOf(undefined)).toBe(DEFAULT_BUILD_PACE);
    expect(buildPaceOf({})).toBe(DEFAULT_BUILD_PACE);
    expect(buildPaceOf({ build_pace: 0.2 })).toBe(0.2);
    expect(buildPaceOf({ build_pace: 3 })).toBe(1);
  });

  it("moves the start-now deadlines: a slower world must start sooner", () => {
    const none = Object.fromEntries(blocks.map((b) => [b.id, "not_started"]));
    const at = (buildPace: number) =>
      computeDecisionWindows(blocks, none, 2024, { horizonYears: 20, buildPace }).find((w) => w.block.id === "HW-01")!.mustStartBy;
    expect(at(0)).toBeCloseTo(2030 - 30 / 12, 9);
    expect(at(1)).toBeCloseTo(2030 - 48 / 12, 9);
    expect(at(0.75)).toBeLessThan(at(0.5));
  });
});

describe("a government partnership shortens construction (B2)", () => {
  const flagged = blocks.filter((b) => b.gov_accelerable);
  const PACES = [0, 0.25, 0.75, 1];
  const GOVS = [0, 0.2, 0.5, 0.9, 1];

  it("applies to facility build and accreditation, clearances, and guards and armed response, each with a note", () => {
    expect(flagged.map((b) => b.id).sort()).toEqual(["NET-06", "PER-04", "PHY-01", "PHY-02", "PHY-04", "PHY-10", "PHY-11", "PHY-12"]);
    for (const b of flagged) expect((b.gov_accelerable_note ?? "").length, b.id).toBeGreaterThan(40);
    for (const b of blocks.filter((x) => !x.gov_accelerable)) expect(b.gov_accelerable_note, b.id).toBeUndefined();
    // Research is not construction.
    for (const b of flagged) expect(b.research_required ?? false, b.id).toBe(false);
  });

  it("is lead = min(paced, max(paced × (1 − 0.6·gov), max / 3)), linear in gov, on the flagged blocks only", () => {
    expect(GOV_LEAD_TIME_CUT).toBe(0.6);
    expect(GOV_LEAD_FLOOR_SHARE).toBeCloseTo(1 / 3, 12);
    for (const b of blocks) {
      const { min, max } = b.dimensions.time_to_deploy_months;
      if (max >= NO_DEADLINE_MONTHS) continue;
      for (const pace of PACES) {
        const paced = min + pace * (max - min);
        for (const gov of GOVS) {
          const want = b.gov_accelerable ? Math.min(paced, Math.max(paced * (1 - 0.6 * gov), max / 3)) : paced;
          expect(schedulableDeployMonths(b, undefined, pace, gov), `${b.id} pace ${pace} gov ${gov}`).toBeCloseTo(want, 9);
        }
      }
    }
  });

  it("never lengthens a build, never cuts below a third of the slow estimate, and shortens it more the closer the partnership", () => {
    for (const b of flagged) {
      const { max } = b.dimensions.time_to_deploy_months;
      for (const pace of PACES) {
        let prev = Infinity;
        for (const gov of GOVS) {
          const m = schedulableDeployMonths(b, undefined, pace, gov);
          expect(m).toBeLessThanOrEqual(schedulableDeployMonths(b, undefined, pace, 0) + 1e-12);
          expect(m).toBeLessThanOrEqual(prev + 1e-12);
          expect(m).toBeGreaterThanOrEqual(Math.min(schedulableDeployMonths(b, undefined, pace, 0), max / 3) - 1e-12);
          prev = m;
        }
      }
      // A full partnership shortens the slow end of every flagged build.
      expect(schedulableDeployMonths(b, undefined, 1, 1)).toBeLessThan(max);
    }
  });

  it("gives way to a per-block lead-time override", () => {
    const phy01 = byId.get("PHY-01")!;
    expect(schedulableDeployMonths(phy01, { "PHY-01": 40 }, 1, 1)).toBe(40);
  });

  it("the ranges the drawer, the rail and the race show are the schedules' own months at the pace's two ends", () => {
    for (const b of blocks)
      for (const gov of GOVS) {
        const r = deployMonthsRange(b, gov);
        expect(r.min, b.id).toBe(schedulableDeployMonths(b, undefined, 0, gov));
        const { max } = b.dimensions.time_to_deploy_months;
        expect(r.max, b.id).toBe(max >= NO_DEADLINE_MONTHS ? max : schedulableDeployMonths(b, undefined, 1, gov));
        if (!b.gov_accelerable || gov === 0) expect(r, b.id).toEqual({ min: b.dimensions.time_to_deploy_months.min, max });
      }
  });

  it("moves the start-now deadlines later: with a partner, the facility can start later", () => {
    const none = Object.fromEntries(blocks.map((b) => [b.id, "not_started"]));
    const at = (govCooperation: number) =>
      computeDecisionWindows(blocks, none, 2024, { horizonYears: 20, buildPace: 1, govCooperation }).find((w) => w.block.id === "PHY-01")!.mustStartBy;
    expect(at(0)).toBeCloseTo(2030 - 48 / 12, 9);
    expect(at(1)).toBeCloseTo(2030 - Math.max(48 * 0.4, 16) / 12, 9);
    expect(effectiveDeployMonths(byId.get("PHY-02")!, blocks, undefined, undefined, 1, 1)).toBeLessThan(
      effectiveDeployMonths(byId.get("PHY-02")!, blocks, undefined, undefined, 1, 0)
    );
  });

  it("is the one months function: schedules read the world's partnership through it", () => {
    const sliders = { build_pace: 0.75, gov_cooperation: 0.9, budget_millions: 5000, risk_tolerance: 0.65 };
    const opts = scheduleOptionsFor(sliders);
    expect(opts.govCooperation).toBe(0.9);
    for (const b of blocks) expect(scheduleMonths(b, opts), b.id).toBe(schedulableDeployMonths(b, undefined, 0.75, 0.9));
    // A schedule without the partnership is the pace alone.
    for (const b of blocks) expect(scheduleMonths(b, { buildPace: 0.75 }), b.id).toBe(schedulableDeployMonths(b));
  });
});

describe("effectiveDeployMonths", () => {
  it("counts a slower prerequisite, not just the block's own build time", () => {
    // HW-09 is a 15-month job (at the default pace) that cannot be operational
    // until HW-01's 43.5-month build lands. Reading its own duration would tell
    // a player they have until late 2028 to start something that is really a
    // 2026 decision.
    const hw09 = byId.get("HW-09")!;
    expect(schedulableDeployMonths(hw09)).toBe(HW09_MONTHS);
    expect(effectiveDeployMonths(hw09, blocks)).toBe(HW01_MONTHS);
  });

  it("leaves a block with no prerequisites alone", () => {
    const hw01 = byId.get("HW-01")!;
    expect(hw01.dependencies?.requires ?? []).toHaveLength(0);
    expect(effectiveDeployMonths(hw01, blocks)).toBe(schedulableDeployMonths(hw01));
  });

  it("takes the longest path rather than summing the chain", () => {
    // Prerequisite work OVERLAPS: concrete cures while the racks that go inside
    // it are procured. Summing would put AI-02's deadline in 2017 and mark half
    // the catalogue overdue, which is both implausible and useless as a signal.
    const ai02 = byId.get("AI-02")!;
    const own = schedulableDeployMonths(ai02);
    const chained = effectiveDeployMonths(ai02, blocks);
    expect(chained).toBeGreaterThanOrEqual(own);
    expect(chained).toBeLessThan(own + 60);
  });

  it("never returns less than the block's own duration", () => {
    for (const b of blocks) {
      expect(
        effectiveDeployMonths(b, blocks),
        `${b.id} went below its own build time`
      ).toBeGreaterThanOrEqual(schedulableDeployMonths(b));
    }
  });

  it("stops charging for a prerequisite that is already operational", () => {
    // Otherwise the gate is a permanent tax: once HW-01 is deployed, HW-09 is an
    // 18-month job again, and still charging it HW-01's 48 would tell a player
    // they had missed a deadline they have in fact already cleared.
    const hw09 = byId.get("HW-09")!;
    const nothingBuilt = Object.fromEntries(blocks.map((b) => [b.id, "not_started"]));
    expect(effectiveDeployMonths(hw09, blocks, nothingBuilt)).toBe(HW01_MONTHS);

    for (const done of ["deployed", "mature"]) {
      const states = { ...nothingBuilt, "HW-01": done };
      expect(
        effectiveDeployMonths(hw09, blocks, states),
        `HW-01 ${done} should clear the gate`
      ).toBe(HW09_MONTHS);
    }
  });

  it("keeps charging for a prerequisite that is merely started", () => {
    // `investing` and `implementing` are not operational — the dependency cap in
    // `dependencies.ts` uses the same boundary.
    const hw09 = byId.get("HW-09")!;
    const base = Object.fromEntries(blocks.map((b) => [b.id, "not_started"]));
    for (const partial of ["investing", "implementing"]) {
      expect(
        effectiveDeployMonths(hw09, blocks, { ...base, "HW-01": partial }),
        `HW-01 ${partial} should not clear the gate`
      ).toBe(HW01_MONTHS);
    }
  });

  it("treats an omitted state map as nothing built", () => {
    const hw09 = byId.get("HW-09")!;
    expect(effectiveDeployMonths(hw09, blocks)).toBe(
      effectiveDeployMonths(
        hw09,
        blocks,
        Object.fromEntries(blocks.map((b) => [b.id, "not_started"]))
      )
    );
  });

  it("terminates on every block in the catalogue", () => {
    // Guards against a cycle in `requires` hanging the UI rather than failing.
    for (const b of blocks) {
      expect(Number.isFinite(effectiveDeployMonths(b, blocks)), b.id).toBe(true);
    }
  });
});

describe("computeDecisionWindows", () => {
  const allNotStarted = Object.fromEntries(blocks.map((b) => [b.id, "not_started"]));

  it("moves a gated block's deadline earlier than its own duration implies", () => {
    const windows = computeDecisionWindows(blocks, allNotStarted, 2026, {
      horizonYears: 10,
    });
    const hw09 = windows.find((w) => w.block.id === "HW-09");
    expect(hw09, "HW-09 should have a window").toBeDefined();
    // 2030 deadline minus HW-01's chain, not HW-09's own build time.
    expect(hw09!.mustStartBy).toBeCloseTo(2030 - HW01_MONTHS / 12, 6);
  });

  it("gives a gated block its own deadline back once the prerequisite lands", () => {
    // The user-visible half of the same bug: with HW-01 operational, HW-09's
    // deadline is 2030 minus its own build time, not minus HW-01's.
    const states = { ...allNotStarted, "HW-01": "mature" };
    const windows = computeDecisionWindows(blocks, states, 2026, { horizonYears: 10 });
    const hw09 = windows.find((w) => w.block.id === "HW-09");
    expect(hw09, "HW-09 should still have a window").toBeDefined();
    expect(hw09!.mustStartBy).toBeCloseTo(2030 - HW09_MONTHS / 12, 6);
  });

  it("skips research-gated blocks, which have no meaningful deadline", () => {
    const windows = computeDecisionWindows(blocks, allNotStarted, 2026, {
      horizonYears: 20,
    });
    for (const w of windows) {
      expect(
        w.block.dimensions.time_to_deploy_months.max,
        `${w.block.id} is research-gated and should not carry a deadline`
      ).toBeLessThan(NO_DEADLINE_MONTHS);
    }
  });

  it("only warns about blocks that have not been started", () => {
    const started = Object.fromEntries(blocks.map((b) => [b.id, "deployed"]));
    expect(computeDecisionWindows(blocks, started, 2026)).toEqual([]);
  });
});
