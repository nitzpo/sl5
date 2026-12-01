import { describe, it, expect } from "vitest";
import { NO_DEADLINE_MONTHS } from "../../src/utils/decision-windows";
import { LEGACY_BLOCK_IDS } from "../../src/engine/catalogue";
import { STAGES } from "../../src/engine/types";
import { loadBlocks, loadModel } from "../load-data";

const blocks = loadBlocks();
const model = loadModel();
const blockIds = new Set(blocks.map((b) => b.id));
const vectorById = new Map(model.vectors.map((v) => [v.id, v]));

describe("block data integrity", () => {
  it("has unique block ids", () => {
    expect(blockIds.size).toBe(blocks.length);
  });

  it("every dependency reference resolves to a real block", () => {
    for (const b of blocks) {
      for (const list of [
        b.dependencies?.requires ?? [],
        b.dependencies?.enhances ?? [],
        b.dependencies?.enabled_by ?? [],
      ]) {
        for (const id of list) {
          expect(blockIds.has(id), `${b.id} references unknown block ${id}`).toBe(true);
        }
      }
    }
  });

  // `completed_by` is a soft fractional discount rather than a gate, so a bad
  // entry doesn't crash anything — it silently prices a block wrong forever.
  // These are the checks that would have caught the plausible authoring slips.
  it("every `completed_by` companion is a real, other block", () => {
    for (const b of blocks) {
      const completed = b.dependencies?.completed_by;
      if (!completed) continue;
      expect(completed.blocks.length, `${b.id} completed_by is empty`).toBeGreaterThan(0);
      for (const id of completed.blocks) {
        expect(blockIds.has(id), `${b.id} completed_by references unknown ${id}`).toBe(true);
        // Self-reference would make the block permanently incomplete: a block is
        // never operational at the moment its own effectiveness is computed.
        expect(id, `${b.id} completed_by references itself`).not.toBe(b.id);
      }
      expect(
        new Set(completed.blocks).size,
        `${b.id} completed_by has duplicates, which would skew the fraction`
      ).toBe(completed.blocks.length);
    }
  });

  it("every `standalone_share` is a real fraction with a reason", () => {
    for (const b of blocks) {
      const completed = b.dependencies?.completed_by;
      if (!completed) continue;
      // Open interval: 0 would make an un-companioned block worthless (that's
      // `requires`, not this), 1 would make the annotation a no-op.
      expect(completed.standalone_share, `${b.id} standalone_share`).toBeGreaterThan(0);
      expect(completed.standalone_share, `${b.id} standalone_share`).toBeLessThan(1);
      // `why` is reader-facing copy in the block panel, not a placeholder.
      expect(completed.why.length, `${b.id} completed_by.why is too short`).toBeGreaterThan(20);
    }
  });

  it("hard `requires` chains are acyclic", () => {
    const visiting = new Set<string>();
    const done = new Set<string>();
    const byId = new Map(blocks.map((b) => [b.id, b]));
    function visit(id: string, trail: string[]) {
      if (done.has(id)) return;
      expect(visiting.has(id), `requires cycle: ${[...trail, id].join(" → ")}`).toBe(false);
      visiting.add(id);
      for (const req of byId.get(id)?.dependencies?.requires ?? []) {
        visit(req, [...trail, id]);
      }
      visiting.delete(id);
      done.add(id);
    }
    for (const b of blocks) visit(b.id, []);
  });

  it("cost and deploy-time ranges are ordered and sane", () => {
    for (const b of blocks) {
      const cost = b.dimensions.cost.upfront_millions;
      expect(cost.min, `${b.id} cost.min`).toBeGreaterThanOrEqual(0);
      expect(cost.max, `${b.id} cost range inverted`).toBeGreaterThanOrEqual(cost.min);

      const t = b.dimensions.time_to_deploy_months;
      expect(t.min, `${b.id} deploy min`).toBeGreaterThan(0);
      // Either a real range, or the documented open-ended sentinel — but a
      // sentinel-sized minimum is always a data error.
      expect(t.max, `${b.id} deploy range inverted`).toBeGreaterThanOrEqual(t.min);
      expect(t.min, `${b.id} sentinel-sized deploy minimum`).toBeLessThan(NO_DEADLINE_MONTHS);
    }
  });

  it("ai_oc_shift stays within the modeled range", () => {
    for (const b of blocks) {
      const shift = b.adversary_exploitation.ai_oc_shift;
      expect(shift, `${b.id} ai_oc_shift`).toBeGreaterThanOrEqual(0);
      expect(shift, `${b.id} ai_oc_shift`).toBeLessThanOrEqual(3);
    }
  });
});

describe("vector backbone integrity", () => {
  it("has the 38 RAND vectors, 8 authored AI-insider vectors and 8 structural placeholders", () => {
    const by = (src: string) => model.vectors.filter((v) => v.source === src).length;
    // RAND vectors are counted by their distinct Table 5.2 row (`source_ref`):
    // V-NET-1X is the exit form of V-NET-1, and V-PHYS-5S the after-an-alarm
    // form of V-PHYS-5, one RAND vector in two records each. The Nov 2026
    // batch added three structural exits: V-X-6, the armed break-in's getaway
    // (C1); V-X-7, a distillation corpus out through the API (B1); V-X-8,
    // weights out through the public serving boundary (A6-b).
    const rand = new Set(model.vectors.filter((v) => v.source === "rand").map((v) => v.source_ref));
    expect([rand.size, by("authored"), by("structural")]).toEqual([38, 8, 8]);
    expect(new Set(model.vectors.map((v) => v.id)).size).toBe(model.vectors.length);
  });

  it("a split record keeps its original's RAND score, refs, assumed defenses and AI shift", () => {
    const split = model.vectors.filter((v) => v.split_from);
    expect(split.map((v) => `${v.split_from}>${v.id}`)).toEqual(["V-NET-1>V-NET-1X", "V-PHYS-5>V-PHYS-5S"]);
    // Entries whose reach steps are restricted (`reach_by_entry`), per approach.
    const pairedReach = model.approaches.flatMap((a) => Object.values(a.reach_by_entry ?? {}));
    for (const v of split) {
      const orig = vectorById.get(v.split_from!)!;
      expect(orig, `${v.id} splits unknown ${v.split_from}`).toBeDefined();
      expect(orig.split_from, `${orig.id} is itself a split`).toBeUndefined();
      expect(v.source).toBe("rand");
      expect(orig.source).toBe("rand");
      expect(v.rand_feasibility, v.id).toEqual(orig.rand_feasibility);
      expect([v.source_ref, v.appendix_a_ref], v.id).toEqual([orig.source_ref, orig.appendix_a_ref]);
      expect(v.assumes_defense, v.id).toEqual(orig.assumes_defense);
      expect(v.ai_shift, v.id).toBe(orig.ai_shift);
      // The point of a split: the two records are reached differently, so a
      // control that acts on one situation is credited only there. Either they
      // sit at different stages (V-NET-1X, the exit form), or at the same stage
      // with some entry restricted to the split record and not the original
      // (V-PHYS-5S: the forcible entries read hardware after the alarm).
      if (v.stage === orig.stage) {
        expect(
          pairedReach.some((list) => list.includes(v.id) && !list.includes(orig.id)),
          `${v.id} sits at ${orig.id}'s stage but no entry is paired with it alone`
        ).toBe(true);
      }
    }
  });

  it("RAND feasibility never falls with the OC tier, and authored scores never fall with the AC band", () => {
    for (const v of model.vectors) {
      const table = v.source === "rand" ? v.rand_feasibility : v.source === "authored" ? v.ai_feasibility : v.structural_p;
      const s = Object.values(table!);
      expect(s, `${v.id} feasibility not monotone`).toEqual([...s].sort((a, b) => a - b));
    }
  });

  it("authored and structural vectors are labelled as assumptions", () => {
    for (const v of model.vectors.filter((x) => x.source !== "rand")) {
      expect(v.assumption, `${v.id}`).toBe(true);
      expect((v.assumption_note ?? "").length, `${v.id} assumption_note`).toBeGreaterThan(40);
    }
  });

  it("every RAND vector carries an authored AI shift with a reason, within 0–1", () => {
    for (const v of model.vectors.filter((x) => x.source === "rand")) {
      expect(typeof v.ai_shift, `${v.id}`).toBe("number");
      expect(v.ai_shift!).toBeGreaterThanOrEqual(0);
      expect(v.ai_shift!).toBeLessThanOrEqual(1);
      expect((v.ai_shift_basis ?? "").length, `${v.id} ai_shift_basis`).toBeGreaterThan(20);
    }
  });

  it("every vector has at least one counter, or a flag saying why not", () => {
    const countered = new Set(blocks.flatMap((b) => b.counters.map((c) => c.vector_id)));
    for (const v of model.vectors) {
      const flagged = !!(v.needs_government || v.assumes_defense?.length || v.lane);
      expect(countered.has(v.id) || flagged, `${v.id} has no counter and no flag`).toBe(true);
    }
  });

  it("every approach names real vectors, and only the meters and the AI insider skip the entry stage", () => {
    for (const a of model.approaches) {
      for (const st of STAGES) {
        for (const id of a.stages[st]) expect(vectorById.has(id), `${a.id}: unknown ${id}`).toBe(true);
      }
      if (a.adversary === "human" && a.headline) expect(a.stages.entry.length, a.id).toBeGreaterThan(0);
    }
    const headline = model.approaches.filter((a) => a.headline).map((a) => a.id).sort();
    // Distillation (capability_copy) joined the headline with B1 (Nov 2026).
    expect(headline).toEqual(["ai_insider", "capability_copy", "insider", "physical", "remote", "served", "supply_chain"]);
  });

  it("no path can use the same vector at two stages: a vector listed at two stages is paired away from itself", () => {
    // A path that used one vector twice would square its probability and credit
    // its counters twice (V-ML-1 on the served approach, fixed Nov 2026).
    for (const a of model.approaches) {
      const stagesOf = new Map<string, string[]>();
      for (const st of STAGES) for (const id of a.stages[st]) stagesOf.set(id, [...(stagesOf.get(id) ?? []), st]);
      for (const [id, sts] of stagesOf) {
        if (sts.length < 2) continue;
        expect(sts.includes("reach") && sts.includes("exfil"), `${a.id}: ${id} at reach and exit, which no pairing can separate`).toBe(false);
        if (sts.includes("reach")) {
          expect(a.reach_by_entry?.[id], `${a.id}: entry ${id} may reach through itself`).toBeDefined();
          expect(a.reach_by_entry![id]).not.toContain(id);
        }
        if (sts.includes("exfil")) {
          expect(a.exits_by_entry?.[id], `${a.id}: entry ${id} may leave through itself`).toBeDefined();
          expect(a.exits_by_entry![id]).not.toContain(id);
        }
      }
    }
  });

  it("every entry pairing (exits_by_entry, reach_by_entry) names the approach's own vectors, and none is empty", () => {
    for (const a of model.approaches) {
      for (const [field, stage] of [
        ["exits_by_entry", "exfil"],
        ["reach_by_entry", "reach"],
      ] as const) {
        for (const [entry, list] of Object.entries(a[field] ?? {})) {
          expect(a.stages.entry, `${a.id}.${field}: ${entry} is not an entry`).toContain(entry);
          expect(list.length, `${a.id}.${field}.${entry} is empty`).toBeGreaterThan(0);
          for (const id of list) expect(a.stages[stage], `${a.id}.${field}.${entry}: ${id}`).toContain(id);
        }
      }
    }
  });

  it("the lab's own model is scored only on authored vectors, and human approaches only on RAND or structural ones", () => {
    for (const a of model.approaches) {
      for (const id of Object.values(a.stages).flat()) {
        const src = vectorById.get(id)!.source;
        if (a.adversary === "ai") expect(src, `${a.id}/${id}`).toBe("authored");
        else expect(src, `${a.id}/${id}`).not.toBe("authored");
      }
    }
  });
});

describe("counter data integrity", () => {
  it("every block counters at least one vector", () => {
    for (const b of blocks) expect(b.counters.length, `${b.id} counters nothing`).toBeGreaterThan(0);
  });

  it("every counter names a real vector, a strength, a reason, and a valid type override", () => {
    for (const b of blocks) {
      for (const c of b.counters) {
        expect(vectorById.has(c.vector_id), `${b.id} → ${c.vector_id}`).toBe(true);
        expect(["strong", "partial"]).toContain(c.strength);
        expect(c.why.length, `${b.id} → ${c.vector_id} why`).toBeGreaterThan(10);
        if (c.type_override) expect(["hard_stop", "probabilistic", "hybrid"]).toContain(c.type_override);
      }
      const ids = b.counters.map((c) => c.vector_id);
      expect(new Set(ids).size, `${b.id} lists a vector twice`).toBe(ids.length);
    }
  });

  it("a residual vector's assumed defenses never counter it", () => {
    for (const v of model.vectors.filter((x) => x.assumes_defense)) {
      for (const d of v.assumes_defense!) {
        expect(blockIds.has(d), `${v.id} assumes unknown ${d}`).toBe(true);
        const b = blocks.find((x) => x.id === d)!;
        expect(b.counters.some((c) => c.vector_id === v.id), `${d} counters its own residual ${v.id}`).toBe(false);
      }
    }
  });

  it("merged-away block ids are gone from the data, and their successors exist", () => {
    for (const [old, to] of Object.entries(LEGACY_BLOCK_IDS)) {
      expect(blockIds.has(old), `${old} still in the data`).toBe(false);
      for (const id of to) expect(blockIds.has(id), `${old} → ${id} missing`).toBe(true);
    }
  });

  it("has no future-capability (FUT) blocks: they were retired for research-required controls", () => {
    expect(blocks.some((b) => b.id.startsWith("FUT-"))).toBe(false);
    for (const b of blocks) expect("future" in b, `${b.id} still carries a future flag`).toBe(false);
    for (let n = 1; n <= 5; n++) expect(LEGACY_BLOCK_IDS[`FUT-0${n}`], `FUT-0${n} migration`).toEqual([]);
  });

  it("flags the research-heavy controls as research-required, each with a note and a long lead time", () => {
    const research = blocks.filter((b) => b.research_required);
    // SRV-01 left the list with the serving rescope (Nov 2026): RAND RR-A4827-1
    // builds the hardened inference interface with no research breakthroughs.
    // ACA-01 (now verified access gates) and HW-06 (now signed code only) left
    // it with the research-list review (B3, Nov 2026); HW-06's composition-
    // attack prevention became its own research block, HW-11. SRV-02,
    // hardened serving at public scale, joined it with A6 (Nov 2026), and
    // SRV-03, distillation-resistant serving, after its review (Dec 2026).
    expect(research.map((b) => b.id).sort()).toEqual(["AI-02", "AI-10", "HW-04", "HW-11", "SC-03", "SRV-02", "SRV-03"]);
    for (const b of research) {
      expect((b.research_note ?? "").length, `${b.id} research_note`).toBeGreaterThan(40);
      // Low technical feasibility, and a lead time that lands after 2029 if started in 2024–2026.
      expect(b.dimensions.technical_feasibility.value, b.id).toBeLessThanOrEqual(78);
      expect(b.dimensions.time_to_deploy_months.max, `${b.id} lead time`).toBeGreaterThanOrEqual(60);
    }
    // Nothing else is flagged without a note.
    for (const b of blocks.filter((x) => !x.research_required)) expect(b.research_note, b.id).toBeUndefined();
  });

  it("flags only detection, monitoring, review and patching blocks as AI-augmented, each with a note", () => {
    const flagged = blocks.filter((b) => b.defender_ai);
    expect(flagged.length).toBeGreaterThanOrEqual(6);
    expect(flagged.length).toBeLessThanOrEqual(12);
    for (const b of flagged) {
      expect(b.defense_type, `${b.id} is a hard stop`).not.toBe("hard_stop");
      expect((b.defender_ai_note ?? "").length, `${b.id} defender_ai_note`).toBeGreaterThan(30);
    }
    for (const id of ["DET-01", "PER-03", "END-01", "SW-01", "AI-02", "AI-10"]) {
      expect(blocks.find((b) => b.id === id)!.defender_ai, id).toBe(true);
    }
  });

  it("baseline states are evidence-based: a deployed baseline says why in its current_state", () => {
    const deployed = blocks.filter((b) => b.current_state.baseline_state === "deployed");
    expect(deployed.length).toBeGreaterThanOrEqual(5);
    for (const b of deployed) {
      expect(b.current_state.summary, b.id).toMatch(/Counted as deployed at baseline/);
      expect(b.research_required, `${b.id} cannot be both`).toBeFalsy();
    }
    for (const b of blocks) {
      expect(["not_started", "researching", "proven_not_deployed", "partially_deployed", "deployed"], b.id).toContain(
        b.current_state.baseline_state
      );
    }
  });
});

describe("scenario data integrity", () => {
  it("every scenario names real vectors and a real approach", () => {
    const approaches = new Set(model.approaches.map((a) => a.id));
    for (const s of model.scenarios) {
      expect(approaches.has(s.approach), `${s.id}: approach ${s.approach}`).toBe(true);
      for (const v of s.vectors) expect(vectorById.has(v), `${s.id}: ${v}`).toBe(true);
      const stepVectors = new Set(s.steps.flatMap((st) => st.vector_ids));
      expect(new Set(s.vectors)).toEqual(stepVectors);
    }
  });

  it("every gap a step names, and every stopper, counters one of the scenario's vectors", () => {
    const counters = (id: string) => new Set(blocks.find((b) => b.id === id)?.counters.map((c) => c.vector_id) ?? []);
    for (const s of model.scenarios) {
      for (const st of s.steps) {
        if (!st.block_gap_used) continue;
        const c = counters(st.block_gap_used);
        expect(st.vector_ids.some((v) => c.has(v)), `${s.id}/${st.phase}: ${st.block_gap_used}`).toBe(true);
      }
      for (const d of s.stopper_details) {
        expect(blockIds.has(d.block_id), `${s.id}: unknown stopper ${d.block_id}`).toBe(true);
        const c = counters(d.block_id);
        expect(s.vectors.some((v) => c.has(v)), `${s.id}: ${d.block_id} counters none of its vectors`).toBe(true);
      }
    }
  });

  it("min_oc within 1-5 and ≤ typical_oc", () => {
    for (const s of model.scenarios) {
      expect(s.adversary_profile.min_oc).toBeGreaterThanOrEqual(1);
      expect(s.adversary_profile.min_oc).toBeLessThanOrEqual(5);
      expect(s.adversary_profile.typical_oc).toBeGreaterThanOrEqual(s.adversary_profile.min_oc);
    }
  });
});
