// The five narrative stories, through the same pipeline playback runs.
// Rewritten in Phase 2: the ordering and the Proactive bands are now on the
// threat-relative SL (level + progress) and campaign success, not on the old
// worst-chain breach and coverage SL. Retargeted in the Nov 2026
// recalibration (research/scoring-model.md, "Calibration targets and evidence"),
// then split: the old all-at-once Proactive is now the Crash Program, and
// Proactive is the realistic plan (research/v2/decisions.md D27, D28).
import { describe, it, expect } from "vitest";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { computeScriptBlockStates } from "../../src/timelapse/compute-script-state";
import { applyBudgetConstraint, blockCostBasis } from "../../src/engine/budget";
import { scorePosture } from "../../src/engine/posture";
import type { BlockState, Sliders } from "../../src/engine/types";
import { loadBlocks, loadModel, NEUTRAL_SLIDERS } from "../load-data";
import { TIMELINE_END } from "../../src/utils/timeline";

const blocks = loadBlocks();
const model = loadModel();
const blockById = new Map(blocks.map((b) => [b.id, b]));

/** A story at one year, scored as playback scores it (OC4, model served). */
function storyAt(id: string, year: number, served = true) {
  const script = SCRIPTS.find((s) => s.id === id)!;
  const raw = computeScriptBlockStates(script, year, blocks) as Record<string, BlockState>;
  return scorePosture({
    blocks,
    model,
    blockStates: raw,
    advanceOrder: (script.deployments ?? []).map((d) => d.blockId),
    year,
    sliders: scriptSliders(script),
    adversaryOc: 4,
    modelServedExternally: served,
  });
}

// Sliders as a story actually plays them: neutral defaults, then the story's own
// overrides. The budget MUST come from `sliderOverrides` — a literal here would
// let a cost or schedule regression be checked against a more-funded posture
// than playback ever runs (Proactive is a $4,000M plan, not the $2,000M default).
function scriptSliders(script: (typeof SCRIPTS)[number]): Sliders {
  return { ...NEUTRAL_SLIDERS, ...(script.sliderOverrides ?? {}) } as Sliders;
}

describe("time-lapse scripts", () => {
  it("reference every deployment against a real block", () => {
    for (const script of SCRIPTS) {
      for (const dep of script.deployments ?? []) {
        expect(blockById.has(dep.blockId), `${script.id}: ${dep.blockId}`).toBe(true);
      }
    }
  });

  it("all plan at the same risk tolerance", () => {
    // One cost basis for every story. If one planned at 1.0 it would be
    // budgeting every program at its best-case price — the exact thing that made
    // security too cheap — so the model would be punishing optimism in one story
    // and rewarding it in another.
    for (const script of SCRIPTS) {
      if (script.type !== "scripted" || !script.deployments?.length) continue;
      expect(script.sliderOverrides?.risk_tolerance, `${script.id}`).toBe(0.65);
    }
  });

  it("plan within the budget they claim to have", () => {
    // Stories are costed at their OWN `risk_tolerance`, which selects where in
    // each block's authored min–max range the plan is budgeted (see
    // `blockCostBasis`). Every story must plan inside its own budget: a plan that
    // outruns its funding is left at its baseline by the funding queue, and
    // the start years past the budget line stop meaning anything — the blocks sit
    // frozen regardless of when the story says they began.
    //
    // Proactive used to overrun deliberately ($1,624M on $800M), which froze 20
    // of its 31 deployments for six years. Its residual risk now comes from what
    // no catalogue block can stop rather than from what it cannot pay for.
    for (const script of SCRIPTS) {
      const budget = script.sliderOverrides?.budget_millions;
      if (budget === undefined || !script.deployments?.length) continue;
      const rt = script.sliderOverrides?.risk_tolerance ?? 0.5;
      const total = script.deployments.reduce((sum, dep) => {
        const block = blockById.get(dep.blockId);
        // A missing block must fail loudly: silently contributing $0 would let a
        // typo'd blockId make an unaffordable plan look affordable.
        expect(block, `${script.id}: unknown block ${dep.blockId}`).toBeDefined();
        return sum + blockCostBasis(block!, rt);
      }, 0);
      expect(
        total,
        `${script.id} plans $${total.toFixed(0)}M at risk_tolerance ${rt} — over its $${budget}M budget`
      ).toBeLessThanOrEqual(budget);
    }
  });

  it("never leave a scripted deployment unfunded", () => {
    // The corollary of the affordability test, checked through the engine rather
    // than by summing costs: no story should be narrating a block that the
    // funding queue has frozen. If this fails, some story's start years are
    // decorative for the blocks past its budget line.
    for (const script of SCRIPTS) {
      const budget = script.sliderOverrides?.budget_millions;
      if (budget === undefined || !script.deployments?.length) continue;
      const rt = script.sliderOverrides?.risk_tolerance ?? 0.5;
      const raw = computeScriptBlockStates(script, 2030, blocks) as Record<string, BlockState>;
      const { exceededIds } = applyBudgetConstraint(blocks, raw, budget, {
        order: script.deployments.map((d) => d.blockId),
        riskTolerance: rt,
      });
      expect(
        [...exceededIds],
        `${script.id} leaves ${exceededIds.size} block(s) unfunded`
      ).toEqual([]);
    }
  });

  it("keep the Crash Program curve improving, half-year on half-year, within a point of drift", () => {
    // The story's whole claim is that starting everything early and staying
    // inside the budget keeps paying off. A step where nothing completes is a
    // step where AI advances unopposed and campaign success ticks back up a
    // little. That is the race, not a scheduling gap, so (as for Proactive) a
    // step may drift up by under a point, and never gives back a level. Since
    // the serving rescope (Nov 2026) it does, by about 0.2 points at 2029.5;
    // the schedule was deliberately not restaged to pass a stricter test. On
    // campaign success against OC4 with the model served (what playback shows).
    let prev = Infinity;
    let best = 0;
    for (let year = 2024; year <= TIMELINE_END + 1e-9; year += 0.5) {
      const s = storyAt("crash-program", year);
      expect(
        s.campaign - prev,
        `crash rises at ${year.toFixed(1)}: ${(prev * 100).toFixed(1)}% → ${(s.campaign * 100).toFixed(1)}%`
      ).toBeLessThanOrEqual(0.01);
      expect(s.sl.level, `crash drops a level at ${year.toFixed(1)}`).toBeGreaterThanOrEqual(best);
      best = Math.max(best, s.sl.level);
      prev = s.campaign;
    }
  });

  it("keep the Crash Program curve from sawtoothing at the resolution playback shows", () => {
    // Playback advances the year monthly, so the space *between* completions
    // is visible. In that space AI advances against defenses that haven't
    // finished and success genuinely ticks up a little — that is the
    // futureproofing race, not a bug — so this does not assert strict
    // monotonicity. It pins that the drift stays below a point a month and
    // never accumulates: every rolling 12 months is still downward.
    const MAX_MONTHLY_RISE = 0.01;
    const series: { year: number; p: number }[] = [];
    for (let month = 2024 * 12; month <= TIMELINE_END * 12; month++) {
      const year = month / 12;
      series.push({ year, p: storyAt("crash-program", year).campaign });
    }
    for (let i = 1; i < series.length; i++) {
      const rise = series[i].p - series[i - 1].p;
      expect(
        rise,
        `month-on-month jump at ${series[i].year.toFixed(2)}: +${(rise * 100).toFixed(2)}pp`
      ).toBeLessThanOrEqual(MAX_MONTHLY_RISE);
    }
    for (let i = 12; i < series.length; i++) {
      const change = series[i].p - series[i - 12].p;
      expect(
        change,
        `the year ending ${series[i].year.toFixed(2)} lost ground: +${(change * 100).toFixed(2)}pp`
      ).toBeLessThanOrEqual(1e-9);
    }
  });

  it("keep the Proactive curve from losing a level it has reached", () => {
    // Proactive's 2029–2030 is a plateau: SL3 holds while the facility and the
    // research-gated controls are still being built, and AI erodes it a little
    // (honest, not a scheduling gap). It must never give back a level, to the
    // end of the axis, and the drift stays under a point per half-year.
    let best = 0;
    let prev = Infinity;
    for (let year = 2024; year <= TIMELINE_END + 1e-9; year += 0.5) {
      const s = storyAt("proactive-program", year);
      expect(s.sl.level, `proactive drops a level at ${year.toFixed(1)}`).toBeGreaterThanOrEqual(best);
      best = Math.max(best, s.sl.level);
      expect(s.campaign - prev, `proactive drifts up at ${year.toFixed(1)}`).toBeLessThanOrEqual(0.01);
      prev = s.campaign;
    }
  });

  it("rank Do Nothing ≤ Budget-Constrained ≤ Reactive ≤ Proactive ≤ Crash at 2030 on SL plus progress", () => {
    // The calibration contract for the four narrative stories, on the
    // threat-relative SL (level + progress toward the next level), measured at
    // 2030 vs OC4 with the model served. Numbers drift as data and constants are
    // tuned; the ORDER is the thing asserted, with real gaps between stories.
    const value = (id: string) => storyAt(id, 2030).sl.value;
    const nothing = value("do-nothing");
    const constrained = value("budget-constrained");
    const reactive = value("reactive-ciso");
    const proactive = value("proactive-program");
    const crash = value("crash-program");
    expect(constrained).toBeGreaterThan(nothing);
    expect(reactive).toBeGreaterThan(constrained);
    expect(proactive).toBeGreaterThan(reactive);
    expect(crash).toBeGreaterThan(proactive);
    // And the gaps are real, not ties.
    expect(proactive - nothing).toBeGreaterThan(2);
    expect(reactive - constrained).toBeGreaterThan(0.5);
  });

  it("keep the same order at the end of the axis (2035), once the late programmes have landed", () => {
    const ids = ["do-nothing", "budget-constrained", "reactive-ciso", "proactive-program", "crash-program"];
    const values = ids.map((id) => storyAt(id, TIMELINE_END).sl.value);
    for (let i = 1; i < values.length; i++) {
      expect(values[i], `${ids[i]} (${values[i].toFixed(2)}) vs ${ids[i - 1]} (${values[i - 1].toFixed(2)})`).toBeGreaterThan(values[i - 1]);
    }
  });

  it("land every scripted deployment by the end of the axis", () => {
    // The axis runs past 2030 so the stories show the programmes that land
    // after it. Each one a story starts must have reached deployed by 2035.
    for (const script of SCRIPTS) {
      if (script.type !== "scripted" || !script.deployments?.length) continue;
      const states = computeScriptBlockStates(script, TIMELINE_END, blocks);
      for (const dep of script.deployments) {
        const state = states[dep.blockId];
        expect(
          state === "deployed" || state === "mature",
          `${script.id}: ${dep.blockId} started ${dep.startYear} but is only ${state} by ${TIMELINE_END}`
        ).toBe(true);
      }
    }
  });

  it("let Do Nothing decline, moderately: today's SL2 slips but never below SL1", () => {
    // Nov 2026 recalibration: a fixed posture decays as AI lifts the attackers,
    // but defender AI and the controls labs already run keep it from collapsing.
    const at = (year: number) => storyAt("do-nothing", year).sl;
    expect(at(2026).level).toBe(2);
    expect(at(2030).value).toBeLessThan(at(2026).value - 0.4);
    expect(at(2030).level).toBeGreaterThanOrEqual(1);
    for (let year = 2026; year <= TIMELINE_END; year += 0.5) {
      expect(at(year).value, `${year}`).toBeLessThanOrEqual(at(Math.max(2026, year - 0.5)).value + 1e-9);
    }
  });

  it("land the Reactive CISO at about SL3 by 2030, a step behind", () => {
    const r = storyAt("reactive-ciso", 2030);
    expect(r.sl.value, `SL ${r.sl.value.toFixed(2)}`).toBeGreaterThanOrEqual(2.75);
    expect(r.sl.level).toBeLessThan(4);
    // Late controls: in 2028 it is worse off than when it started.
    expect(storyAt("reactive-ciso", 2028).sl.value).toBeLessThan(storyAt("reactive-ciso", 2026).sl.value);
  });

  it("pin Proactive's current shape: SL2 in 2026, SL3 from 2028, below SL4 in 2030", () => {
    // A regression pin on what the engine computes today, NOT a calibration
    // target. The user's intuitions are inputs to test, not targets (D29; user
    // correction, 28 Nov 2026: "Don't tune to my intuition or to the agenda's
    // 2-3 years"). If a sourced, reviewed, approved change moves these, update
    // the pin and record why. By 2030 OC4 is still contested through the
    // served model (D28).
    const script = SCRIPTS.find((s) => s.id === "proactive-program")!;
    expect(scriptSliders(script).budget_millions, "proactive must calibrate at its own budget").toBe(4000);
    expect(storyAt("proactive-program", 2026).sl.level).toBe(2);
    expect(storyAt("proactive-program", 2028).sl.level).toBe(3);
    const r = storyAt("proactive-program", 2030);
    expect(r.sl.level, `SL ${r.sl.value.toFixed(2)}`).toBe(3);
    expect(r.sl.value, "SL3 well on the way to SL4").toBeGreaterThan(3.5);
    // Not served it does no worse.
    expect(storyAt("proactive-program", 2030, false).sl.value).toBeGreaterThanOrEqual(r.sl.value - 1e-9);
  });

  it("let Proactive reach SL4 after 2030, once the facility is up, and not SL5 by 2035", () => {
    // Past 2030 (the axis runs to 2035): the facility it started in 2027 lands
    // in 2031, so SL4 comes then, not in 2030 — the user's view (Nov 2026) that
    // results need not land on 2030. Since the serving rescope (Nov 2026) the
    // hardened serving interface is in by 2029.5 and no longer waits on
    // research. In 2031 OC4 sits right on the bar (0.19999 against 0.2), so the
    // first year is at the edge; the research-gated controls (in by 2032.5)
    // take it to about 0.19.
    const first = [2030.5, 2031, 2031.5, 2032, 2032.5, 2033].find((y) => storyAt("proactive-program", y).sl.level >= 4);
    expect(first, "Proactive reaches SL4 by 2033").toBeDefined();
    expect(first!).toBeGreaterThan(2030);
    for (let year = first!; year <= TIMELINE_END + 1e-9; year += 0.5) {
      const s = storyAt("proactive-program", year).sl;
      expect(s.level, `${year}`).toBe(4);
    }
  });

  it("land the Crash Program at SL4 by 2030, close to SL5 and no further", () => {
    // "Proactive plus": every programme from 2024 with national-security help.
    // It reaches SL4 once confidential computing lands and the hardened serving
    // interface has matured (2028.5), and ends close to SL5. A few attack steps
    // have no top-tier counter (D28; the B1 gap review closed only the air-gap
    // exit, with NET-08, which this plan does not build), so SL5 is out of reach
    // even here.
    const script = SCRIPTS.find((s) => s.id === "crash-program")!;
    expect(scriptSliders(script).budget_millions, "crash must calibrate at its own budget").toBe(4000);
    const r = storyAt("crash-program", 2030);
    expect(r.sl.level, `SL ${r.sl.value.toFixed(2)}`).toBe(4);
    expect(r.sl.value).toBeGreaterThan(4.5);
    expect(storyAt("crash-program", 2028).sl.level).toBeLessThan(4);
    const research = blocks.filter((b) => b.research_required).map((b) => b.id);
    for (const id of research) {
      const dep = script.deployments!.find((d) => d.blockId === id);
      if (dep) expect(dep.startYear, `${id} starts late`).toBeLessThanOrEqual(2024.5);
    }
    const score = (states: Record<string, BlockState>) =>
      scorePosture({
        blocks,
        model,
        blockStates: states,
        advanceOrder: script.deployments!.map((d) => d.blockId),
        year: 2030,
        sliders: scriptSliders(script),
        adversaryOc: 4,
        modelServedExternally: true,
      });
    const raw = computeScriptBlockStates(script, 2030, blocks) as Record<string, BlockState>;
    const without = score({ ...raw, ...Object.fromEntries(research.map((id) => [id, "not_started" as BlockState])) });
    // Since the serving rescope (Nov 2026) the research controls are not what
    // makes it SL4: without them it is still SL4 (about 4.8), and not SL5.
    expect(without.sl.level, "without its research controls it is not SL5").toBeLessThan(5);
    const late = { ...script, deployments: script.deployments!.map((d) => ({ ...d, startYear: d.startYear + 2 })) };
    const startedIn2026 = score(computeScriptBlockStates(late, 2030, blocks) as Record<string, BlockState>);
    expect(startedIn2026.sl.level, `started 2026: SL ${startedIn2026.sl.value.toFixed(2)}`).toBeLessThan(4);
    // And no further later either: everything has matured by 2031, and it is
    // still SL4 in 2035.
    for (let year = 2030.5; year <= TIMELINE_END + 1e-9; year += 0.5) {
      expect(storyAt("crash-program", year).sl.level, `${year}`).toBe(4);
    }
  });

  it("never leave a scripted deployment stuck before deployed by 2030", () => {
    // Guards the open-ended deploy-time sentinel (e.g. 999 months): a block a
    // story deploys early should actually reach deployed within the horizon.
    for (const script of SCRIPTS) {
      if (script.type !== "scripted" || !script.deployments?.length) continue;
      const states = computeScriptBlockStates(script, 2030, blocks);
      for (const dep of script.deployments) {
        if (dep.startYear <= 2026) {
          const state = states[dep.blockId];
          expect(
            state === "deployed" || state === "mature",
            `${script.id}: ${dep.blockId} started ${dep.startYear} but is only ${state} by 2030`
          ).toBe(true);
        }
      }
    }
  });
});
