// The five narrative stories, through the same pipeline playback runs, for a
// reader on the defaults (the world `storySlOutcome` scores with
// DEFAULT_SLIDERS: the standard bar, the default AI pace, builds three-quarters
// toward slow, the top model on the public API throughout).
//
// Rewritten on 29 Nov 2026 for the user's answers on timing (Notion rows 11,
// 14, 15, 17): stories start in 2026, and the planned ones follow an ordering
// rule (`timelapse/plan.ts`) instead of hand-picked waves. These tests pin the
// STRUCTURE — the rule, the budget, the order of the stories, the shape of the
// curves — not dates or levels: nothing here was chosen to hit a target
// (D28/D29), and a sourced, reviewed change that moves a number should not
// have to fight a test that merely restates it.
import { describe, it, expect } from "vitest";
import { SCRIPTS, STORY_START } from "../../src/timelapse/scripts";
import { computeScriptBlockStates, scriptAdvanceOrder } from "../../src/timelapse/compute-script-state";
import { governmentDependent, planCostMillions, planSchedule, scheduleMonths, scheduleOptionsFor, storyDeployments, storySchedule, storySliderOverrides, type ScheduleOptions } from "../../src/timelapse/plan";
import { greedyBudgetPicks } from "../../src/timelapse/greedy-plan";
import { applyBudgetConstraint, blockCostBasis } from "../../src/engine/budget";
import { baselineStates } from "../../src/engine/baseline";
import { scorePosture } from "../../src/engine/posture";
import { storySlSeries } from "../../src/model/race";
import { DEFAULT_SLIDERS } from "../../src/store/simulation";
import type { Block, Sliders } from "../../src/engine/types";
import type { TimeLapseScript } from "../../src/timelapse/types";
import { loadBlocks, loadModel } from "../load-data";
import { TIMELINE_END } from "../../src/utils/timeline";

const blocks = loadBlocks();
const model = loadModel();
const blockById = new Map(blocks.map((b) => [b.id, b]));
const script = (id: string) => SCRIPTS.find((s) => s.id === id)!;
const scripted = SCRIPTS.filter((s) => s.type === "scripted");
const planned = scripted.filter((s) => s.plan);

/** The sliders a story plays at for a reader on the defaults. */
// The story's own overrides as this catalogue resolves them (the Crash Program's budget is
// its plan's cost, `storySliderOverrides`).
const sliders = (s: TimeLapseScript, over: Partial<Sliders> = {}): Sliders => ({ ...DEFAULT_SLIDERS, ...over, ...storySliderOverrides(s, blocks) }) as Sliders;
const optionsFor = (s: TimeLapseScript, over: Partial<Sliders> = {}, o?: Parameters<typeof scheduleOptionsFor>[1]): ScheduleOptions =>
  scheduleOptionsFor(sliders(s, over), o);

/** A story at one year, scored as playback scores it (OC4, model served). */
function storyAt(id: string, year: number, served = true) {
  const s = script(id);
  const opts = optionsFor(s);
  return scorePosture({
    blocks,
    model,
    blockStates: computeScriptBlockStates(s, year, blocks, opts),
    advanceOrder: scriptAdvanceOrder(s, blocks, opts),
    year,
    sliders: sliders(s),
    adversaryOc: 4,
    modelServedExternally: served,
  });
}

/** The worlds the schedule tests run in: the build pace's ends and middle,
 * and the wave capacity a room might vote for. */
const WORLDS: { label: string; over: Partial<Sliders>; o?: { waveCapacity?: number } }[] = [
  { label: "default", over: {} },
  { label: "fast end", over: { build_pace: 0 } },
  { label: "slow end", over: { build_pace: 1 } },
  { label: "capacity 5", over: {}, o: { waveCapacity: 5 } },
  { label: "capacity 40", over: {}, o: { waveCapacity: 40 } },
];

describe("every story starts now, from today's typical lab", () => {
  it("starts in 2026 and starts nothing before it", () => {
    expect(STORY_START).toBe(2026);
    for (const s of SCRIPTS) {
      expect(s.startYear, s.id).toBe(STORY_START);
      for (const d of storyDeployments(s, blocks, optionsFor(s))) expect(d.startYear, `${s.id} ${d.blockId}`).toBeGreaterThanOrEqual(STORY_START);
      for (const a of s.annotations ?? []) expect(a.atYear, `${s.id} caption`).toBeGreaterThanOrEqual(STORY_START);
    }
  });

  it("opens on the 2026 baseline", () => {
    for (const s of scripted) {
      expect(computeScriptBlockStates(s, STORY_START, blocks, optionsFor(s)), s.id).toEqual(baselineStates(blocks, STORY_START));
    }
  });

  it("references real blocks only", () => {
    for (const s of scripted) {
      for (const d of storyDeployments(s, blocks, optionsFor(s))) expect(blockById.has(d.blockId), `${s.id}: ${d.blockId}`).toBe(true);
    }
  });
});

describe("the ordering rule (planned stories)", () => {
  it("is what Proactive, the Crash Program, the Government-led programme and Budget-Constrained follow; Reactive keeps its incidents, Do Nothing its nothing", () => {
    expect(planned.map((s) => s.id).sort()).toEqual(["budget-constrained", "crash-program", "government-led", "proactive-program"]);
    expect(script("reactive-ciso").deployments?.length).toBeGreaterThan(0);
    expect(script("do-nothing").deployments).toEqual([]);
  });

  it("starts every research-required control in the plan on day one", () => {
    for (const s of planned) {
      for (const w of WORLDS) {
        const sched = storySchedule(s, blocks, optionsFor(s, w.over, w.o))!;
        const starts = new Map(sched.deployments.map((d) => [d.blockId, d.startYear]));
        for (const id of sched.research) {
          expect(blockById.get(id)!.research_required, id).toBe(true);
          expect(starts.get(id), `${s.id} (${w.label}): ${id}`).toBe(STORY_START);
        }
        // And nothing else is on the research track.
        for (const d of sched.deployments) if (!sched.research.includes(d.blockId)) expect(blockById.get(d.blockId)!.research_required ?? false).toBe(false);
      }
    }
    // The two catalogue plans start all six of today's research controls.
    const research = blocks.filter((b) => b.research_required).map((b) => b.id).sort();
    for (const id of ["proactive-program", "crash-program"]) {
      expect([...storySchedule(script(id), blocks, optionsFor(script(id)))!.research].sort(), id).toEqual(research);
    }
  });

  it("starts the deployment track in half-year waves, never with more in build than the capacity", () => {
    for (const s of planned) {
      for (const w of WORLDS) {
        const opts = optionsFor(s, w.over, w.o);
        const sched = storySchedule(s, blocks, opts)!;
        const track = sched.deployments.filter((d) => !sched.research.includes(d.blockId));
        // The schedule's own months: build pace, lead-time overrides and the
        // government partnership's shortening (B2), through the one function.
        const lands = (d: { blockId: string; startYear: number }) => d.startYear + scheduleMonths(blockById.get(d.blockId)!, opts) / 12;
        const waves = [...new Set(track.map((d) => d.startYear))];
        for (const t of waves) {
          expect(Number.isInteger((t - STORY_START) * 2), `${s.id} (${w.label}): a start off the half-year grid, ${t}`).toBe(true);
          const inBuild = track.filter((d) => d.startYear <= t + 1e-9 && lands(d) > t + 1e-9).length;
          expect(inBuild, `${s.id} (${w.label}) at ${t}`).toBeLessThanOrEqual(sched.capacity);
        }
        // Work-conserving: a wave after the first starts only when a place is
        // free, and every wave fills the places it has before the next one.
        for (let i = 0; i + 1 < waves.length; i++) {
          const t = waves[i];
          const inBuild = track.filter((d) => d.startYear <= t + 1e-9 && lands(d) > t + 1e-9).length;
          expect(inBuild, `${s.id} (${w.label}) leaves places empty at ${t} with programmes waiting`).toBe(sched.capacity);
        }
        expect(sched.capacity).toBe(w.o?.waveCapacity ?? s.plan!.waveCapacity);
      }
    }
  });

  it("queues by tier, quick wins first, with every prerequisite ahead of what requires it", () => {
    for (const s of planned.filter((x) => x.plan!.order === "tier")) {
      const opts = optionsFor(s);
      const sched = storySchedule(s, blocks, opts)!;
      const start = new Map(sched.deployments.map((d) => [d.blockId, d.startYear]));
      const position = new Map(sched.queue.map((id, i) => [id, i]));
      const months = (id: string) => scheduleMonths(blockById.get(id)!, opts);
      const prerequisites = new Set(sched.queue.flatMap((id) => blockById.get(id)!.dependencies?.requires ?? []));
      // A government-led plan queues the government-dependent controls first
      // (with their prerequisites), then the rest: tier order holds within each
      // group. Every other plan is one group.
      const gov = s.plan!.governmentFirst ? sched.queue.filter((id) => governmentDependent(blockById.get(id)!)) : [];
      const split = gov.length ? Math.max(...gov.map((id) => position.get(id)!)) + 1 : 0;
      if (s.plan!.governmentFirst) {
        expect(gov.length, `${s.id}: no government-dependent control queued`).toBeGreaterThan(0);
        for (let i = 1; i < gov.length; i++) expect(sched.tier[gov[i - 1]], `${s.id}: ${gov[i - 1]} before ${gov[i]}`).toBeLessThanOrEqual(sched.tier[gov[i]]);
        // Nothing in the first group but those controls and their prerequisites.
        for (const id of sched.queue.slice(0, split)) expect(governmentDependent(blockById.get(id)!) || prerequisites.has(id), `${s.id}: ${id} queued with the government's`).toBe(true);
      }
      const rest = sched.queue.slice(split);
      for (let i = 1; i < rest.length; i++) {
        const [a, b] = [rest[i - 1], rest[i]];
        expect(sched.tier[a], `${s.id}: ${a} before ${b}`).toBeLessThanOrEqual(sched.tier[b]);
      }
      for (const id of sched.queue) {
        const block = blockById.get(id)!;
        // A tier never later than the SL tier that first requires the control.
        expect(sched.tier[id]).toBeLessThanOrEqual(block.sl_requirement.first_required);
        for (const req of block.dependencies?.requires ?? []) {
          if (!position.has(req)) continue;
          expect(position.get(req)!, `${s.id}: ${req} queued after ${id}`).toBeLessThan(position.get(id)!);
          expect(start.get(req)!, `${s.id}: ${req} starts after ${id}`).toBeLessThanOrEqual(start.get(id)!);
          expect(sched.tier[req]).toBeLessThanOrEqual(sched.tier[id]);
        }
      }
      // Quick wins first: within a tier, among programmes nothing else waits
      // on, the faster build is queued first.
      const group = (id: string) => (position.get(id)! < split ? 0 : 1);
      for (let i = 0; i < sched.queue.length; i++) {
        for (let j = i + 1; j < sched.queue.length; j++) {
          const [a, b] = [sched.queue[i], sched.queue[j]];
          if (group(a) !== group(b) || sched.tier[a] !== sched.tier[b] || prerequisites.has(a) || prerequisites.has(b)) continue;
          expect(months(a), `${s.id}: ${a} (${months(a)}) ahead of quicker ${b} (${months(b)})`).toBeLessThanOrEqual(months(b) + 1e-9);
        }
      }
    }
  });
});

describe("funding prerequisites (the Dec 2026 plan fix)", () => {
  // Each programme is funded right after its in-plan prerequisites, so a
  // research control is never left out as "prerequisite" while its
  // prerequisite is bought (the bug the SRV-03 review found: a rerun loop kept
  // such drops for good).
  const mk = (id: string, cost: number, research: boolean, requires: string[] = [], tier = 4): Block =>
    ({
      id,
      name: id,
      category: "ai_specific",
      description: "",
      defense_type: "probabilistic",
      sl_requirement: { first_recommended: tier, first_required: tier },
      dimensions: {
        time_to_deploy_months: { min: 12, max: 12 },
        cost: { upfront_millions: { min: cost, max: cost }, annual_ongoing_millions: { min: 0, max: 0 } },
        technical_feasibility: { value: 50 },
        vendor_dependency: { value: 0 },
        supply_scarcity: { value: 0 },
        organizational_readiness: { value: 60 },
      },
      adversary_exploitation: { oc_threshold_to_exploit: 3, ai_oc_shift: 0 },
      dependencies: { requires, enhances: [], enabled_by: [] },
      research_required: research,
      counters: [],
    }) as unknown as Block;

  /** Every block left out as "prerequisite" requires something that is itself left out. */
  const prerequisiteReasonsHold = (sched: { leftOut: { blockId: string; reason: string }[] }, catalogue: Block[]) => {
    const out = new Set(sched.leftOut.map((x) => x.blockId));
    const byId = new Map(catalogue.map((b) => [b.id, b]));
    for (const x of sched.leftOut.filter((y) => y.reason === "prerequisite")) {
      const req = byId.get(x.blockId)!.dependencies?.requires ?? [];
      expect(req.some((id) => out.has(id)), `${x.blockId} left out as "prerequisite" with ${req.join(", ")} bought`).toBe(true);
    }
  };

  it("funds a research control's prerequisite at research priority (the reviewer's four-block case)", () => {
    // R (research, needs P) $50M; S (research) $40M; P (deployment) $60M; X (deployment, an earlier tier) $30M.
    // Budget $160M. Before the fix: S, X and P funded, R left out "prerequisite", $30M unused.
    const blocks4 = [mk("R", 50, true, ["P"]), mk("S", 40, true), mk("P", 60, false), mk("X", 30, false, [], 3)];
    const sched = planSchedule({ buys: "catalogue", order: "tier", waveCapacity: 4 }, 2026, blocks4, { budgetMillions: 160, riskTolerance: 0.5 });
    expect(new Set(sched.deployments.map((d) => d.blockId))).toEqual(new Set(["S", "R", "P"]));
    expect(sched.leftOut).toEqual([{ blockId: "X", reason: "budget" }]);
    expect(sched.costMillions).toBe(150);
    prerequisiteReasonsHold(sched, blocks4);
  });

  it("on the shipped data: no story leaves out a control as \"prerequisite\" while its prerequisite is bought", () => {
    for (const s of planned)
      for (const w of WORLDS) prerequisiteReasonsHold(storySchedule(s, blocks, optionsFor(s, w.over, w.o))!, blocks);
    // The case the review found: the Crash Program at its old $5,000M left
    // HW-11 out as "prerequisite" while HW-06 was funded.
    const crash = script("crash-program");
    const sched = storySchedule(crash, blocks, { ...optionsFor(crash), budgetMillions: 5000 })!;
    prerequisiteReasonsHold(sched, blocks);
    const funded = new Set(sched.deployments.map((d) => d.blockId));
    if (funded.has("HW-06")) expect(sched.leftOut.find((x) => x.blockId === "HW-11")?.reason).not.toBe("prerequisite");
  });
});

describe("plan membership", () => {
  it("Proactive buys the whole catalogue; the budget alone leaves out what it can't pay for", () => {
    const s = script("proactive-program");
    expect(s.plan!.buys).toBe("catalogue");
    expect(s.plan!.leaveOut ?? {}).toEqual({});
    const sched = storySchedule(s, blocks, optionsFor(s))!;
    for (const out of sched.leftOut) expect(["budget", "prerequisite"]).toContain(out.reason);
    expect(sched.deployments.length + sched.leftOut.length).toBe(blocks.length);
    // What it leaves out is what nothing cheaper could replace in the budget:
    // each left-out programme costs more than the room left.
    const room = s.sliderOverrides!.budget_millions! - sched.costMillions;
    for (const out of sched.leftOut.filter((x) => x.reason === "budget")) {
      expect(blockCostBasis(blockById.get(out.blockId)!, 0.65), out.blockId).toBeGreaterThan(room);
    }
  });

  it("the Crash Program is the same plan with more capacity, more money and the government partnership", () => {
    const pro = script("proactive-program");
    const crash = script("crash-program");
    expect(crash.plan!.buys).toEqual(pro.plan!.buys);
    expect(crash.plan!.order).toEqual(pro.plan!.order);
    expect(crash.plan!.waveCapacity).toBeGreaterThan(pro.plan!.waveCapacity);
    // Its budget is the whole catalogue's cost at its cost basis, computed from
    // the data (the user, Nov 2026, Q5): the money for all of it, however the
    // catalogue grows.
    expect(crash.plan!.budget).toBe("everything");
    expect(crash.sliderOverrides!.budget_millions).toBeUndefined();
    const budget = storySliderOverrides(crash, blocks).budget_millions!;
    expect(budget).toBeCloseTo(planCostMillions(crash.plan!, blocks, 0.65), 9);
    expect(budget).toBeGreaterThan(pro.sliderOverrides!.budget_millions!);
    expect(crash.sliderOverrides!.gov_cooperation).toBe(0.9);
    // It can pay for all of it, and stays so with one more block in the catalogue.
    const sched = storySchedule(crash, blocks, optionsFor(crash))!;
    expect(sched.leftOut).toEqual([]);
    expect(sched.costMillions).toBeCloseTo(budget, 6);
    const bigger = [...blocks, { ...blocks.find((b) => b.id === "SRV-02")!, id: "ZZ-TEST" }];
    const grown = storySchedule(crash, bigger, scheduleOptionsFor({ ...DEFAULT_SLIDERS, ...storySliderOverrides(crash, bigger) }))!;
    expect(grown.leftOut).toEqual([]);
    // Playback funds what the plan bought: nothing is past the budget line.
    const opts = optionsFor(crash);
    const posture = applyBudgetConstraint(blocks, computeScriptBlockStates(crash, TIMELINE_END, blocks, opts), budget, {
      order: scriptAdvanceOrder(crash, blocks, opts),
      riskTolerance: 0.65,
    });
    expect([...posture.exceededIds]).toEqual([]);
  });

  it("the Government-led programme: a full partnership, what only the government makes whole first, the money for all of it", () => {
    // Notion row 46 (Dec 2026). Its values are sourced or labelled authored in scripts.ts.
    const s = script("government-led");
    expect(s.sliderOverrides!.gov_cooperation).toBe(1);
    expect(s.plan!.buys).toBe("catalogue");
    expect(s.plan!.budget).toBe("everything");
    expect(s.plan!.governmentFirst).toBe(true);
    const sched = storySchedule(s, blocks, optionsFor(s))!;
    expect(sched.leftOut).toEqual([]);
    // The government-dependent controls are read from the data: PER-03, SC-08,
    // PHY-11 and PHY-12 (strong only with a partner) and B2's faster builds.
    const gov = blocks.filter(governmentDependent).map((b) => b.id).sort();
    expect(gov).toEqual(["NET-06", "PER-03", "PER-04", "PHY-01", "PHY-02", "PHY-04", "PHY-10", "PHY-11", "PHY-12", "SC-08"]);
    // They all start in the first wave, with their prerequisites.
    const start = new Map(sched.deployments.map((d) => [d.blockId, d.startYear]));
    for (const id of gov) expect(start.get(id), id).toBe(STORY_START);
  });

  it("Budget-Constrained buys what the next-defense ranking picks, best value first, until nothing affordable moves a number", () => {
    // `greedy-plan.ts` runs the whole engine on every candidate move, so the
    // story keeps the result as its list. If this fails, the engine or the data
    // moved: replace the story's `buys` with the list printed here.
    const s = script("budget-constrained");
    const picks = greedyBudgetPicks({ blocks, model, sliders: sliders(s) });
    expect(s.plan!.buys, JSON.stringify(picks)).toEqual(picks);
    expect(s.plan!.order).toBe("listed");
  });
});

describe("the budget", () => {
  it("every story plans at the same risk tolerance", () => {
    // One cost basis for every story. If one planned at 1.0 it would be
    // budgeting every program at its best-case price — the exact thing that made
    // security too cheap — so the model would be punishing optimism in one story
    // and rewarding it in another.
    for (const s of scripted) {
      if (!storyDeployments(s, blocks, optionsFor(s)).length) continue;
      expect(s.sliderOverrides?.risk_tolerance, s.id).toBe(0.65);
    }
  });

  it("every story plans within the budget it claims to have, in any world", () => {
    for (const s of scripted) {
      const budget = storySliderOverrides(s, blocks).budget_millions;
      if (budget === undefined) continue;
      for (const w of WORLDS) {
        const deps = storyDeployments(s, blocks, optionsFor(s, w.over, w.o));
        const total = deps.reduce((sum, d) => sum + blockCostBasis(blockById.get(d.blockId)!, 0.65), 0);
        expect(total, `${s.id} (${w.label}) plans $${total.toFixed(0)}M — over its $${budget}M`).toBeLessThanOrEqual(budget + 1e-9);
      }
    }
  });

  it("never leaves a deployment a story starts unfunded", () => {
    // Checked through the engine: no story narrates a block the funding queue
    // has frozen.
    for (const s of scripted) {
      const budget = storySliderOverrides(s, blocks).budget_millions;
      if (budget === undefined) continue;
      const opts = optionsFor(s);
      const raw = computeScriptBlockStates(s, TIMELINE_END, blocks, opts);
      const { exceededIds } = applyBudgetConstraint(blocks, raw, budget, {
        order: scriptAdvanceOrder(s, blocks, opts),
        riskTolerance: 0.65,
      });
      expect([...exceededIds], `${s.id} leaves ${exceededIds.size} block(s) unfunded`).toEqual([]);
    }
  });

  it("lands every programme a story starts by the end of the axis", () => {
    for (const s of scripted) {
      const opts = optionsFor(s);
      const states = computeScriptBlockStates(s, TIMELINE_END, blocks, opts);
      for (const d of storyDeployments(s, blocks, opts)) {
        expect(["deployed", "mature"], `${s.id}: ${d.blockId} started ${d.startYear}, ${states[d.blockId]} by ${TIMELINE_END}`).toContain(
          states[d.blockId]
        );
      }
    }
  });
});

describe("the stories against each other", () => {
  const IDS = ["do-nothing", "budget-constrained", "reactive-ciso", "proactive-program", "crash-program"];

  it("rank Do Nothing < Budget-Constrained < Reactive < Proactive < Crash by 2035", () => {
    const values = IDS.map((id) => storyAt(id, TIMELINE_END).sl.value);
    for (let i = 1; i < values.length; i++) {
      expect(values[i], `${IDS[i]} (${values[i].toFixed(2)}) vs ${IDS[i - 1]} (${values[i - 1].toFixed(2)})`).toBeGreaterThan(values[i - 1]);
    }
  });

  it("in 2030: Do Nothing last, the two programmes ahead of the rest, the Crash Program first — and the reactive plan still behind the cheap one", () => {
    const v = Object.fromEntries(IDS.map((id) => [id, storyAt(id, 2030).sl.value]));
    for (const id of IDS.slice(1)) expect(v[id], id).toBeGreaterThan(v["do-nothing"]);
    for (const id of ["do-nothing", "budget-constrained", "reactive-ciso"]) {
      expect(v["proactive-program"], id).toBeGreaterThan(v[id]);
    }
    expect(v["crash-program"]).toBeGreaterThan(v["proactive-program"]);
    // Not the 2035 order: the Reactive CISO's $1.9B mostly hasn't landed by
    // 2030 (it reacts from mid-2027, two years after the story it was in
    // 2024), while the $193M bought by value in 2026 has. A finding, pinned
    // so a change to it is seen.
    expect(v["reactive-ciso"]).toBeLessThan(v["budget-constrained"]);
  });

  it("a story never does worse with its model off the public API", () => {
    for (const id of IDS) {
      for (const year of [2028, 2030, TIMELINE_END]) {
        expect(storyAt(id, year, false).sl.value, `${id} ${year}`).toBeGreaterThanOrEqual(storyAt(id, year).sl.value - 1e-9);
      }
    }
  });

  it("with the top model on the public API, no story reaches SL5 by 2035", () => {
    for (const id of IDS) expect(storyAt(id, TIMELINE_END).sl.level, id).toBeLessThan(5);
  });
});

describe("the shape of the curves", () => {
  // Between completions AI advances against defenses that haven't finished,
  // so campaign success can tick up a little (the race, not a scheduling gap;
  // `ai-drift.test.ts`). Within that tolerance the two programmes' curves
  // only improve. On campaign success against OC4 with the model served, what
  // playback shows.
  const HALF_YEAR_DRIFT = 0.02;
  const MONTHLY_DRIFT = 0.01;

  for (const id of ["proactive-program", "crash-program"]) {
    it(`${id}: campaign success against OC4 falls half-year on half-year, within ${HALF_YEAR_DRIFT * 100} points`, () => {
      let prev = Infinity;
      for (let year = STORY_START; year <= TIMELINE_END + 1e-9; year += 0.5) {
        const p = storyAt(id, year).campaign;
        expect(p - prev, `${year}: ${prev.toFixed(3)} → ${p.toFixed(3)}`).toBeLessThanOrEqual(HALF_YEAR_DRIFT);
        prev = p;
      }
    });

    it(`${id}: at playback's monthly resolution it never jumps, and no year loses ground`, () => {
      const series: { year: number; p: number }[] = [];
      for (let m = STORY_START * 12; m <= TIMELINE_END * 12; m++) series.push({ year: m / 12, p: storyAt(id, m / 12).campaign });
      for (let i = 1; i < series.length; i++) {
        expect(series[i].p - series[i - 1].p, `month to ${series[i].year.toFixed(2)}`).toBeLessThanOrEqual(MONTHLY_DRIFT);
      }
      for (let i = 12; i < series.length; i++) {
        expect(series[i].p - series[i - 12].p, `the year to ${series[i].year.toFixed(2)}`).toBeLessThanOrEqual(1e-9);
      }
    });

    it(`${id}: once its first wave has landed (2028) it never gives back a level`, () => {
      // Before that, AI's 2026–27 rise outruns any plan started in 2026: the
      // lab's SL2 is only just held today, and both programmes dip to SL1
      // for a while. Never by more than that one level.
      const start = storyAt(id, STORY_START).sl.level;
      for (let year = STORY_START; year < 2028; year += 0.5) expect(storyAt(id, year).sl.level, `${year}`).toBeGreaterThanOrEqual(start - 1);
      let best = 0;
      for (let year = 2028; year <= TIMELINE_END + 1e-9; year += 0.5) {
        const level = storyAt(id, year).sl.level;
        expect(level, `${id} drops a level at ${year}`).toBeGreaterThanOrEqual(best);
        best = Math.max(best, level);
      }
    });
  }

  it("Do Nothing declines, moderately: today's SL2 slips but never below SL1", () => {
    // A fixed posture decays as AI lifts the attackers, but defender AI and the
    // controls labs already run keep it from collapsing.
    const at = (year: number) => storyAt("do-nothing", year).sl;
    expect(at(STORY_START).level).toBe(2);
    expect(at(2030).value).toBeLessThan(at(STORY_START).value - 0.4);
    expect(at(TIMELINE_END).level).toBeGreaterThanOrEqual(1);
    for (let year = STORY_START + 0.5; year <= TIMELINE_END; year += 0.5) {
      expect(at(year).value, `${year}`).toBeLessThanOrEqual(at(year - 0.5).value + 1e-9);
    }
  });

  it("the race view's story lines are these curves", () => {
    for (const s of scripted) {
      const series = storySlSeries(s, { blocks, model, world: { sliders: DEFAULT_SLIDERS } });
      for (const sample of series.filter((x) => Number.isInteger(x.year))) {
        expect(sample.value, `${s.id} ${sample.year}`).toBe(storyAt(s.id, sample.year).sl.value);
      }
    }
  });
});
