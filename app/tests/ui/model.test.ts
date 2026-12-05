// The UI's pure derivations: plain names, the matrix column rule, the cluster
// layout, the path anchors, the threat front and the words numbers become.
import { describe, it, expect } from "vitest";
import { scorePosture } from "../../src/engine/posture";
import { STAGES } from "../../src/engine/types";
import { BLOCK_NAMES, BLOCK_SHORT, DEPLOYER_NAMES, VECTOR_NAMES, blockLines, deployedByText } from "../../src/model/names";
import {
  MATRIX_COLUMNS,
  blockColumn,
  leadingApproaches,
  matrixCells,
  pathsThrough,
  primaryStage,
  stageCoverage,
  stepMarks,
} from "../../src/model/catalogue-layout";
import { HEX_R, clusterLayout } from "../../src/model/cluster-layout";
import { firstSentence } from "../../src/model/names";
import { isOperational } from "../../src/model/names";
import { FRONT_LIFT, maxAiShift, threatFrontYear } from "../../src/model/race";
import { coverageWord, leadTime, money, moneyRange, shareWord } from "../../src/model/words";
import { baselineStates } from "../../src/engine/baseline";
import { allAt, APP_SLIDERS, loadBlocks, loadModel } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const vById = new Map(model.vectors.map((v) => [v.id, v]));

/** A short name's width in average characters: narrow letters, the space and
 * light punctuation count half. "Signed code" and "Safe serving" are 10, the
 * widest (both about 5.56 em in Helvetica's metrics). */
const shortWidth = (s: string) => [...s].reduce((w, ch) => w + (/[iljftr .,\/\-]/.test(ch) ? 0.5 : 1), 0);

describe("plain names", () => {
  it("every block and every vector has one, in at most two lines", () => {
    for (const b of blocks) {
      expect(BLOCK_NAMES[b.id], b.id).toBeTruthy();
      expect(blockLines(b.id).length, b.id).toBeLessThanOrEqual(2);
      for (const line of blockLines(b.id)) expect(line.length, `${b.id}: ${line}`).toBeLessThanOrEqual(14);
      // The map's short name, for tight spaces: one line, at most about 11
      // characters wide (narrow letters count half; see BLOCK_SHORT).
      expect(BLOCK_SHORT[b.id], b.id).toBeTruthy();
      expect(shortWidth(BLOCK_SHORT[b.id]), `${b.id}: ${BLOCK_SHORT[b.id]}`).toBeLessThanOrEqual(10);
      expect(BLOCK_SHORT[b.id].length, `${b.id}: ${BLOCK_SHORT[b.id]}`).toBeLessThanOrEqual(12);
    }
    for (const v of model.vectors) expect(VECTOR_NAMES[v.id], v.id).toBeTruthy();
  });

  it("says who deploys each control in words, never a raw id", () => {
    for (const b of blocks) {
      for (const id of b.current_state.deployed_by) expect(DEPLOYER_NAMES[id], `${b.id}: ${id}`).toBeTruthy();
      expect(deployedByText(b.current_state.deployed_by), b.id).not.toMatch(/_/);
    }
    expect(deployedByText(["government_scif", "military_facilities"])).toBe("Government SCIFs, military facilities");
  });
});

describe("the matrix column rule", () => {
  it("puts a block at the stage of its strong counters, ties going later", () => {
    expect(primaryStage(blocks.find((b) => b.id === "NET-01")!, vById)).toBe("entry"); // 5 strong at entry
    expect(primaryStage(blocks.find((b) => b.id === "NET-04")!, vById)).toBe("exfil"); // bandwidth cap
    expect(primaryStage(blocks.find((b) => b.id === "KEY-01")!, vById)).toBe("reach"); // weight keys
    // NET-05 (data diodes) is strong once at entry (air-gap crossings) and once at exfil (bulk egress): the later stage.
    expect(primaryStage(blocks.find((b) => b.id === "NET-05")!, vById)).toBe("exfil");
  });

  it("gives the campaign-level detection blocks their own column", () => {
    expect(blockColumn(blocks.find((b) => b.id === "DET-01")!, vById)).toBe("detect");
    expect(blockColumn(blocks.find((b) => b.id === "DEC-01")!, vById)).toBe("detect");
  });

  it("places every block exactly once, and fills every column", () => {
    const cells = matrixCells(blocks, vById);
    const placed = Object.values(cells).flatMap((row) => MATRIX_COLUMNS.flatMap((c) => row[c].map((b) => b.id)));
    expect(placed.sort()).toEqual(blocks.map((b) => b.id).sort());
    for (const col of MATRIX_COLUMNS) {
      expect(Object.values(cells).some((row) => row[col].length > 0), col).toBe(true);
    }
  });
});

describe("the clusters layout", () => {
  const columnOf = (b: (typeof blocks)[number]) => blockColumn(b, vById);
  const layout = clusterLayout(blocks, columnOf);
  const { pos, view, weights: W } = layout;
  it("places every block inside the view, clear of the weights and of each other", () => {
    expect(pos.size).toBe(blocks.length);
    const pts = [...pos.values()];
    for (const p of pts) {
      expect(p.x - HEX_R).toBeGreaterThanOrEqual(0);
      expect(p.x + HEX_R).toBeLessThanOrEqual(view.w);
      expect(p.y - HEX_R).toBeGreaterThanOrEqual(0);
      expect(p.y + HEX_R).toBeLessThanOrEqual(view.h);
      expect(Math.hypot(p.x - W.x, p.y - W.y)).toBeGreaterThan(W.r + W.ring + HEX_R);
    }
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++)
        expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(2 * HEX_R * 0.86);
  });

  it("keeps the six clusters in their places: AI, network, machine above the weights; supply chain, personnel, physical below", () => {
    const side = (cat: string) => {
      const ys = blocks.filter((b) => b.category === cat).map((b) => pos.get(b.id)!.y);
      return ys.every((y) => y < W.y) ? "top" : ys.every((y) => y > W.y) ? "bottom" : "split";
    };
    const meanX = (cat: string) => {
      const xs = blocks.filter((b) => b.category === cat).map((b) => pos.get(b.id)!.x);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    for (const c of ["ai_specific", "network", "machine"]) expect(side(c), c).toBe("top");
    for (const c of ["supply_chain", "personnel", "physical"]) expect(side(c), c).toBe("bottom");
    expect(meanX("ai_specific")).toBeLessThan(meanX("network"));
    expect(meanX("network")).toBeLessThan(meanX("machine"));
    expect(meanX("supply_chain")).toBeLessThan(meanX("personnel"));
    expect(meanX("personnel")).toBeLessThan(meanX("physical"));
    expect(Math.abs(W.x - meanX("network"))).toBeLessThan(60);
  });

  it("orders each cluster by stage: get in outermost, reach the weights in the middle, get them out next to the weights", () => {
    const rank = { entry: 2, reach: 1, detect: 1, exfil: 0 } as const;
    const depth = (id: string) => Math.abs(pos.get(id)!.y - W.y);
    for (const a of blocks)
      for (const b of blocks) {
        if (a.category !== b.category || rank[columnOf(a)] <= rank[columnOf(b)]) continue;
        // a acts earlier in an attack than b: it sits further from the weights.
        expect(depth(a.id), `${a.id} (${columnOf(a)}) outside ${b.id} (${columnOf(b)})`).toBeGreaterThan(depth(b.id));
      }
    // The stage bands mirror about the weights.
    expect(layout.bands.filter((b) => b.half === "top").map((b) => b.stage)).toEqual(["entry", "reach", "exfil"]);
    expect(layout.bands.filter((b) => b.half === "bottom").map((b) => b.stage)).toEqual(["exfil", "reach", "entry"]);
  });

  it("puts the detection blocks at the end of their cluster's reach rows", () => {
    for (const id of ["DET-01", "DEC-01"]) {
      const b = blocks.find((x) => x.id === id)!;
      const band = layout.bands.find((x) => x.stage === "reach" && x.half === "top")!;
      expect(b.category).toBe("network");
      expect(pos.get(id)!.y).toBeGreaterThan(band.y1);
      expect(pos.get(id)!.y).toBeLessThan(band.y2);
    }
  });

  it("comes from the catalogue alone, so nothing moves when you click", () => {
    const again = clusterLayout([...blocks].reverse(), columnOf);
    for (const b of blocks) expect(again.pos.get(b.id), b.id).toEqual(pos.get(b.id));
  });
});

describe("path anchors and stage coverage", () => {
  const columnOf = (b: (typeof blocks)[number]) => blockColumn(b, vById);
  const input = {
    blocks,
    model,
    blockStates: baselineStates(blocks),
    year: 2026,
    sliders: APP_SLIDERS,
    adversaryOc: 4,
    modelServedExternally: true,
  };

  it("marks each step on a block that counters its vector, preferring the step's own column", () => {
    const score = scorePosture(input);
    for (const a of leadingApproaches(score, 6)) {
      for (const m of stepMarks(a, score.catalogue, score.effectiveStates, columnOf)) {
        if (!m.markId) continue;
        const b = blocks.find((x) => x.id === m.markId)!;
        const link = b.counters.find((c) => c.vector_id === m.vectorId);
        expect(link, `${a.id} ${m.vectorId} → ${m.markId}`).toBeDefined();
        // A same-column candidate of the same kind wins whenever there is one.
        const sameColumn = (list: string[]) => list.some((id) => columnOf(blocks.find((x) => x.id === id)!) === m.stage);
        if (m.kind === "held" && sameColumn(m.held)) expect(columnOf(b)).toBe(m.stage);
        if (m.kind === "open" && sameColumn(m.fix)) expect(columnOf(b)).toBe(m.stage);
        expect(m.pass).toBeGreaterThan(0);
        expect(m.pass).toBeLessThanOrEqual(1);
      }
    }
  });

  it("marks the block that would stop a step: built and strong (held), else strong and not built (open), else the one doing the most (weak)", () => {
    const score = scorePosture(input);
    const kinds = new Set<string>();
    for (const a of score.approaches.filter((x) => x.active)) {
      for (const m of stepMarks(a, score.catalogue, score.effectiveStates, columnOf)) {
        kinds.add(m.kind);
        const strong = blocks.filter((b) => b.counters.some((c) => c.vector_id === m.vectorId && c.strength === "strong"));
        const st = (id: string) => score.effectiveStates[id] ?? "not_started";
        if (m.kind === "held") expect(strong.some((b) => b.id === m.markId) && isOperational(st(m.markId!))).toBe(true);
        if (m.kind === "open") {
          expect(strong.some((b) => b.id === m.markId) && !isOperational(st(m.markId!))).toBe(true);
          expect(strong.every((b) => !isOperational(st(b.id)))).toBe(true);
        }
        if (m.kind === "weak") {
          expect(strong).toHaveLength(0);
          expect(m.slowing).toContain(m.markId);
        }
        if (m.kind === "bare") expect(m.markId).toBeNull();
        // Blocks slowing a step are in force on it, the one doing the most first.
        const effects = m.slowing.map((id) => a.path.find((s) => s.vectorId === m.vectorId)!.counters.find((c) => c.blockId === id)!.effect);
        for (let i = 1; i < effects.length; i++) expect(effects[i]).toBeLessThanOrEqual(effects[i - 1]);
      }
    }
    expect(kinds.has("open")).toBe(true);
  });

  it("turns an open step held once its mark is built", () => {
    const score = scorePosture({ ...input, sliders: { ...APP_SLIDERS, budget_millions: 1e6 } });
    const a = leadingApproaches(score, 1)[0];
    const open = stepMarks(a, score.catalogue, score.effectiveStates, columnOf).find((m) => m.kind === "open")!;
    expect(open).toBeDefined();
    // Build it, and everything it requires.
    const states = { ...score.effectiveStates };
    const build = (id: string) => {
      const b = blocks.find((x) => x.id === id)!;
      for (const r of b.dependencies.requires) build(r);
      states[id] = "deployed";
    };
    build(open.markId!);
    const after = scorePosture({ ...input, blockStates: states, sliders: { ...APP_SLIDERS, budget_millions: 1e6 } });
    const same = after.approaches.find((x) => x.id === a.id)!;
    const step = same.path.find((s) => s.vectorId === open.vectorId);
    // The attacker may now take another vector (the path moves); if it still
    // uses this one, the step is held, by the block just built or another.
    if (step) {
      const m = stepMarks(same, after.catalogue, after.effectiveStates, columnOf).find((x) => x.vectorId === open.vectorId)!;
      expect(m.kind).toBe("held");
    } else {
      expect(same.path.map((s) => s.vectorId)).not.toContain(open.vectorId);
    }
  });

  it("finds the ways in whose easiest path runs through a block, and its part in each", () => {
    const score = scorePosture(input);
    const a = leadingApproaches(score, 1)[0];
    const m = stepMarks(a, score.catalogue, score.effectiveStates, columnOf).find((x) => x.markId)!;
    const b = blocks.find((x) => x.id === m.markId)!;
    const through = pathsThrough(score, b);
    const mine = through.find((t) => t.approach.id === a.id)!;
    expect(mine, `${b.id} on ${a.id}`).toBeDefined();
    expect(mine.roles.some((r) => r.vectorId === m.vectorId)).toBe(true);
    for (const t of through) for (const r of t.roles) expect(["holds it", "would hold it", "slows it", "would slow it"]).toContain(r.role);
    for (let i = 1; i < through.length; i++) expect(through[i].approach.p).toBeLessThanOrEqual(through[i - 1].approach.p);
  });

  it("calls a step held only where a built strong counter holds it", () => {
    const bare = scorePosture({ ...input, blockStates: allAt(blocks, "not_started") });
    for (const a of bare.approaches.filter((x) => x.active))
      for (const m of stepMarks(a, bare.catalogue, bare.effectiveStates, columnOf)) expect(m.kind).not.toBe("held");
    const full = scorePosture({ ...input, blockStates: allAt(blocks, "mature"), sliders: { ...APP_SLIDERS, budget_millions: 1e6 } });
    const held = full.approaches
      .filter((x) => x.active)
      .flatMap((a) => stepMarks(a, full.catalogue, full.effectiveStates, columnOf))
      .filter((x) => x.kind === "held");
    expect(held.length).toBeGreaterThan(0);
  });

  it("calls an undefended lab's stages open and a full catalogue's better covered", () => {
    const cellsAll = matrixCells(blocks, vById);
    const bare = scorePosture({ ...input, blockStates: allAt(blocks, "not_started") });
    const full = scorePosture({ ...input, blockStates: allAt(blocks, "mature"), sliders: { ...APP_SLIDERS, budget_millions: 1e6 } });
    const bareCov = stageCoverage(bare, cellsAll, bare.effectiveStates);
    const fullCov = stageCoverage(full, cellsAll, full.effectiveStates);
    for (const s of STAGES) {
      expect(bareCov.find((c) => c.stage === s)!.word).toBe("Open");
      expect(fullCov.find((c) => c.stage === s)!.cut).toBeGreaterThan(bareCov.find((c) => c.stage === s)!.cut);
    }
    expect(bareCov.filter((c) => c.weakest)).toHaveLength(1);
  });
});

describe("the threat front", () => {
  const shift = maxAiShift(model.vectors);
  it("arrives when AI lifts the most AI-sensitive vectors a whole tier, sooner on a faster timeline", () => {
    expect(shift).toBe(1);
    expect(FRONT_LIFT).toBe(1);
    const mid = threatFrontYear(0.5, shift)!;
    expect(mid).toBeCloseTo(2030, 5); // the default curve reaches full capability in 2030
    expect(threatFrontYear(1, shift)!).toBeLessThan(mid);
    expect(threatFrontYear(0, shift, 2040)!).toBeGreaterThan(mid);
  });
});

describe("what a block is, in a line", () => {
  it("is the description's first sentence, cut short when it runs long, never mid-bracket", () => {
    expect(firstSentence("Complete network isolation from external networks. The SL5 Network has zero external connections.")).toBe(
      "Complete network isolation from external networks."
    );
    expect(firstSentence("Treating AI systems as potential insider threats at the identity layer: per-agent identity, least privilege, logging of all operations and more besides, in great detail.")).toBe(
      "Treating AI systems as potential insider threats at the identity layer."
    );
    for (const b of blocks) {
      const s = firstSentence(b.description);
      expect(s.length, b.id).toBeLessThanOrEqual(151);
      expect((s.match(/\(/g) ?? []).length, `${b.id}: ${s}`).toBe((s.match(/\)/g) ?? []).length);
    }
  });
});

describe("words", () => {
  it("turns money, lead times and shares into ranges and words, never percentages", () => {
    expect(money(12)).toBe("$12M");
    expect(money(1500)).toBe("$1.5B");
    expect(moneyRange(50, 150)).toBe("$50–150M");
    expect(moneyRange(800, 1500)).toBe("$800M–$1.5B");
    expect(leadTime(12, 24)).toBe("12–24 mo");
    expect(leadTime(24, 999)).toContain("research-gated");
    expect(shareWord(0.5)).toBe("about half");
    expect(coverageWord(0)).toBe("Open");
    expect(coverageWord(0.9)).toBe("Held");
  });
});

describe("slDecimal", () => {
  it("rounds down, so a level never reads higher than it holds", async () => {
    const { slDecimal } = await import("../../src/model/words");
    expect(slDecimal(3.9997)).toBe("3.99");
    expect(slDecimal(4)).toBe("4.00");
    expect(slDecimal(2.235)).toBe("2.23");
  });
});
