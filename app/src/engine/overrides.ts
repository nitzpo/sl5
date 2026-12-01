import type { AttackVector, Block, CounterLink, DefenseType } from "./types";
import type { ServingTrigger } from "./serving";
import type { SlProgress } from "./threat-sl";

/**
 * Engine overrides: what-ifs on the authored constants, the vector map and the
 * lead times, passed per call instead of patched into the source.
 *
 * Built for the SL5Con talk (Dec 2026), whose deck runs v2 in the browser and
 * reruns it on the room's votes. Every field is optional, and an omitted field
 * (or no `overrides` at all) leaves the engine exactly as shipped:
 * `tests/engine/overrides.test.ts` pins that number for number. Nothing here
 * changes a default.
 *
 *   scorePosture({ ..., overrides })        the constants, links and serving trigger
 *   computeScriptBlockStates(script, year, blocks, overrides)
 *                                           lead times, build pace, wave capacity
 *   storySlOutcome({ ..., overrides })  (model/race.ts)   all of it, for a story
 *
 * The bar τ (what "held" means) is not here: it is already the `sl_bar` slider
 * (`Sliders.sl_bar`, presets in `SL_BAR_PRESETS`), so set it on the sliders.
 */
export interface EngineOverrides {
  /** STRONG_MULTIPLIER: the factor the best strong counter on a vector applies
   * (0.3: it removes 70%). 0–1. */
  strongMultiplier?: number;
  /** LADDER: the rungs every further counter takes, most effective first
   * (0.8, 0.9, 0.95). Each 0–1; counters past the last rung add nothing. */
  ladder?: readonly number[];
  /** DETECTION_BLOCKS, merged over the defaults: block id → weight in the
   * detection chance q (DET-01 0.4, DEC-01 0.1). Set a block to 0 to drop it;
   * another block id adds it as a detection block. */
  detectionBlocks?: Readonly<Record<string, number>>;
  /** DETECTION_AI_EROSION: the share of q lost at full AI capability (0.4). */
  detectionAiErosion?: number;
  /** DEFENDER_AI_SHARE: the share of the attacker's AI uplift an AI-augmented
   * defense wins back, on its vectors and on q (0.5). 0–1. */
  defenderAiShare?: number;
  /** DESIGN_TIER_RELIEF: erosion tiers of relief per design level above SL1
   * (0.75). */
  designTierRelief?: number;
  /** GOVERNMENT_RELIEF: the share a `needs_government` vector loses at full
   * government cooperation (0.5). Its effect shows in cooperative worlds, not
   * the default one (see the constant in vector-model.ts). */
  governmentRelief?: number;
  /** SCORE_TO_P, merged over the defaults: RAND score (1–5) → probability one
   * operation completes the step ({1: 0.02, 2: 0.3, 3: 0.5, 4: 0.7, 5: 0.9}). */
  scoreToP?: Readonly<Partial<Record<1 | 2 | 3 | 4 | 5, number>>>;
  /** Edits to the vector map: one block's link to one vector, set or removed.
   * Applied in order; see `applyLinkOverrides`. `gapLinkOverrides` builds the
   * gap presets. */
  linkOverrides?: readonly LinkOverride[];
  /** Months from a programme's start to deployed, per block id, replacing its
   * estimate at the build pace in every schedule: story playback
   * (`computeScriptBlockStates`), the decision windows and the race's story
   * lines. Wins over `buildPace` for the blocks it names. `scorePosture` does
   * not read it: it scores the states a schedule produced. */
  leadTimeMonths?: Readonly<Record<string, number>>;
  /** The build pace, 0 (fast end of every lead-time range) to 1 (slow end),
   * over the world's `Sliders.build_pace` (default 0.75). Schedules only, as
   * `leadTimeMonths`. */
  buildPace?: number;
  /** Management capacity: programmes a planned story's deployment track has in
   * build at once (`StoryPlan.waveCapacity`; Proactive 12, Crash 24,
   * Budget-Constrained 12). Replaces every planned story's own. Its research
   * track is not counted. Schedules only. The SL5Con question: "How many major
   * security programmes can a lab run at once?" Wins over
   * `waveCapacityScale` when both are given. */
  waveCapacity?: number;
  /** Management capacity as a multiple of each planned story's own: Proactive
   * 12 × scale, Crash 24 × scale, Budget-Constrained 12 × scale, each rounded
   * and at least 1 (`planCapacity` in timelapse/plan.ts). The deck passes the
   * room's answer divided by 12 (the Proactive Program's capacity, a normal
   * lab's), so the Crash Program keeps twice it. `waveCapacity`, one absolute
   * number for every story, wins when both are given. Schedules only. A
   * negative or non-finite scale throws. Omitted, or 1: the engine as
   * shipped. */
  waveCapacityScale?: number;
  /** When the top model leaves the public API (`engine/serving.ts`), over the
   * world's. `scorePosture` applies it at its year: a served model is scored
   * as internal once the trigger has fired. */
  servingTrigger?: ServingTrigger;
  /** AI capability's rise per effective year after the curve's top (2030 on
   * the default pace), over the world's `ai_after_2030` option
   * (`AI_AFTER_TOP_RATES` in engine/ai-curve.ts: rising 1/12, flat 0). The
   * SL5Con question: "How fast does AI keep improving after 2030?" Read by
   * `scorePosture` everywhere AI capability enters: the attacker's tier,
   * detection, the AC band, distillation and programme completeness. */
  aiAfterTopRate?: number;
  /** ABOVE_TOP_SPEED_SHARE: the share of an attacker's AI lift above the top
   * of RAND's scale (OC + ai_shift × aiCap − 5, where positive) that still
   * counts, as speed only: on how fast counters erode (and the defender-AI
   * offset), never on feasibility, which stays capped at OC5 (0.25). 0–1. */
  aboveTopShare?: number;
  /** Per-vector AI shift (`AttackVector.ai_shift`: the share of a tier AI
   * adds to a human attacker at full capability), over the data's, by vector
   * id. The SL5Con question on distillation: V-ML-5 at 1.0 instead of the
   * shipped 0.5 (`{ "V-ML-5": 1 }`; the user, Nov 2026, Q3). Unknown ids
   * throw. */
  vectorAiShift?: Readonly<Record<string, number>>;
  /** The base p of a structural placeholder step, by vector id, replacing its
   * `structural_p` (1.0 at every tier: "nothing stops this stage until a
   * defense does") at every tier. Counters, detection and government relief
   * still apply on top, as they do to the placeholder. The SL5Con question
   * (Q15): "Once in reach, how often does an insider get a copy out?" — the
   * insider's own access (V-X-1), bulk egress (V-X-3) and carrying it out
   * (V-X-4). Any structural vector (`StructuralVectorId`, `source:
   * "structural"` in vectors.json) can be set; 0–1. An id that is not a
   * structural vector, or a p outside 0–1, throws. Omitted, or 1 for every
   * vector it names: the engine as shipped. */
  structuralExitP?: Readonly<Partial<Record<StructuralVectorId, number>>>;
  /** How the SL decimal reads, over the world's `sl_progress`: "slide" (the
   * default since Dec 2026: capped by how safely the held tier is held, so it
   * never jumps at a crossing) or "jump" (level + progress toward the next
   * tier, the readout before; for comparison). `SlProgress` in
   * engine/threat-sl.ts; Notion row 53. The integer level and first-held
   * years are the same either way. */
  slProgress?: SlProgress;
}

/** A link's strength, or "none" to remove it. */
export type LinkStrength = "strong" | "partial" | "none";

export interface LinkOverride {
  blockId: string;
  vectorId: string;
  strength: LinkStrength;
  /** The type the link is scored as (`CounterLink.type_override`). Omitted:
   * the existing link's override if it has one, else the block's own type. */
  type?: DefenseType;
}

const linkCache = new WeakMap<Block[], WeakMap<readonly LinkOverride[], Block[]>>();

/**
 * The catalogue with these links set or removed.
 *
 * `strong` or `partial` sets the block's link to the vector to that strength,
 * adding it if the block had none. The result is a plain link: a
 * `strong_needs_government` flag on the old one is dropped (the override says
 * what the link is), and its `why` and type override carry over. `none`
 * removes the link. Unknown block or vector ids throw: a typo must not
 * silently leave the engine as shipped.
 *
 * Returns `blocks` itself when there is nothing to apply, and the same array
 * for the same (`blocks`, `links`) pair, so the engine's per-catalogue caches
 * keep working across a deck's repeated calls.
 */
export function applyLinkOverrides(
  blocks: Block[],
  links: readonly LinkOverride[] | undefined,
  vectorIds?: ReadonlySet<string>
): Block[] {
  if (!links || links.length === 0) return blocks;
  let byLinks = linkCache.get(blocks);
  const hit = byLinks?.get(links);
  if (hit) return hit;

  const out = blocks.map((b) => b);
  const index = new Map(blocks.map((b, i) => [b.id, i]));
  for (const o of links) {
    const i = index.get(o.blockId);
    if (i === undefined) throw new Error(`linkOverrides: unknown block ${o.blockId}`);
    if (vectorIds && !vectorIds.has(o.vectorId)) throw new Error(`linkOverrides: unknown vector ${o.vectorId}`);
    const block = out[i];
    const counters = block.counters ?? [];
    const old = counters.find((c) => c.vector_id === o.vectorId);
    const rest = counters.filter((c) => c.vector_id !== o.vectorId);
    if (o.strength === "none") {
      out[i] = { ...block, counters: rest };
      continue;
    }
    const type = o.type ?? old?.type_override;
    const link: CounterLink = {
      vector_id: o.vectorId,
      strength: o.strength,
      why: old?.why ?? "Engine override (a what-if, not part of the reviewed map).",
      ...(type ? { type_override: type } : {}),
    };
    out[i] = { ...block, counters: [...rest, link] };
  }

  if (!byLinks) {
    byLinks = new WeakMap();
    linkCache.set(blocks, byLinks);
  }
  byLinks.set(links, out);
  return out;
}

const shiftCache = new WeakMap<AttackVector[], WeakMap<object, AttackVector[]>>();

/**
 * The vectors with these AI shifts set (`EngineOverrides.vectorAiShift`).
 * Returns `vectors` itself when there is nothing to apply, and the same array
 * for the same (`vectors`, `shifts`) pair. Unknown vector ids throw.
 */
export function applyVectorAiShift(
  vectors: AttackVector[],
  shifts: Readonly<Record<string, number>> | undefined
): AttackVector[] {
  if (!shifts || Object.keys(shifts).length === 0) return vectors;
  let byShifts = shiftCache.get(vectors);
  const hit = byShifts?.get(shifts);
  if (hit) return hit;
  const ids = new Set(vectors.map((v) => v.id));
  for (const id of Object.keys(shifts)) if (!ids.has(id)) throw new Error(`vectorAiShift: unknown vector ${id}`);
  const out = vectors.map((v) => (shifts[v.id] === undefined ? v : { ...v, ai_shift: shifts[v.id] }));
  if (!byShifts) {
    byShifts = new WeakMap();
    shiftCache.set(vectors, byShifts);
  }
  byShifts.set(shifts, out);
  return out;
}

/**
 * The structural placeholder steps (`source: "structural"` in vectors.json):
 * stages RAND treats as given at an SL1-grade victim, scored p = 1.0 at every
 * tier so the controls on them have something to act on. V-X-1 standing
 * insider access, V-X-2 reading hardware in hand, V-X-3 bulk network egress,
 * V-X-4 physical carry-out, V-X-5 weight-scale output through the API, V-X-6
 * forcible removal, V-X-7 capability-scale output through the API, V-X-8 bulk
 * output through the public serving boundary.
 */
export type StructuralVectorId = "V-X-1" | "V-X-2" | "V-X-3" | "V-X-4" | "V-X-5" | "V-X-6" | "V-X-7" | "V-X-8";

const structuralCache = new WeakMap<AttackVector[], WeakMap<object, AttackVector[]>>();

/**
 * The vectors with these structural base ps set
 * (`EngineOverrides.structuralExitP`): each named structural vector's
 * `structural_p` becomes p at every tier. Returns `vectors` itself when there
 * is nothing to apply, and the same array for the same (`vectors`, `ps`)
 * pair. An id that is not a structural vector, or a p outside 0–1, throws.
 */
export function applyStructuralP(
  vectors: AttackVector[],
  ps: Readonly<Partial<Record<string, number>>> | undefined
): AttackVector[] {
  if (!ps) return vectors;
  const set = Object.entries(ps).filter(([, p]) => p !== undefined) as [string, number][];
  if (set.length === 0) return vectors;
  let byPs = structuralCache.get(vectors);
  const hit = byPs?.get(ps);
  if (hit) return hit;
  const byId = new Map(vectors.map((v) => [v.id, v]));
  for (const [id, p] of set) {
    const v = byId.get(id);
    if (!v || v.source !== "structural") throw new Error(`structuralExitP: ${id} is not a structural vector`);
    if (!(p >= 0 && p <= 1)) throw new Error(`structuralExitP: ${id} p ${p} is outside 0–1`);
  }
  const want = new Map(set);
  const out = vectors.map((v) => {
    const p = want.get(v.id);
    return p === undefined ? v : { ...v, structural_p: { oc1: p, oc2: p, oc3: p, oc4: p, oc5: p } };
  });
  if (!byPs) {
    byPs = new WeakMap();
    structuralCache.set(vectors, byPs);
  }
  byPs.set(ps, out);
  return out;
}

// --------------------------------------------------------------------------
// The gap presets — a TALK TOOL, not calibration
// --------------------------------------------------------------------------

/**
 * The four attack steps the second review (D28) found with no top-tier
 * counter, distillation (V-ML-5, Nov 2026) and, on its own, the own model
 * manipulating its operators (V-SELF-7, Dec 2026), each named by its vector.
 * A what-if for the SL5Con deck's "how closed is this gap?" question. These
 * are not calibration: the shipped map is the reviewed one, and a link is only
 * changed in the data after its own sourced review (research/v2/decisions.md
 * D28–D29).
 *
 * V-NET-1X, V-PHYS-5, V-X-5 and V-ML-5 are human attackers' steps: they move
 * the SL. V-SELF and V-SELF-7 are the lab's own model's steps: they move the
 * rogue-AI meter (`PostureScore.rogueAi`) and never the SL, which counts human
 * attackers only (D32). `GAP_METER` says which.
 */
export type GapId = "V-NET-1X" | "V-PHYS-5" | "V-X-5" | "V-ML-5" | "V-SELF" | "V-SELF-7";

/**
 * The operator-manipulation gap (the deck's poll row 4: the lab's own model
 * manipulating its operators): V-SELF-7, "Manipulating its operators", hosted
 * by AI-10. Read it on the rogue-AI meter, not the SL.
 *
 *   overrides: { linkOverrides: gapLinkOverrides({ [OPERATOR_MANIPULATION_GAP]: "open" }) }
 */
export const OPERATOR_MANIPULATION_GAP = "V-SELF-7" satisfies GapId;

/** Which reading each gap moves: the SL (human attackers) or the rogue-AI
 * meter (the lab's own model). `tests/engine/overrides.test.ts` checks it
 * against the data (`model/rogue-ai.ts` `ownModelVectorIds`). */
export const GAP_METER: Readonly<Record<GapId, "sl" | "rogueAi">> = {
  "V-NET-1X": "sl",
  "V-PHYS-5": "sl",
  "V-X-5": "sl",
  "V-ML-5": "sl",
  "V-SELF": "rogueAi",
  "V-SELF-7": "rogueAi",
};

/**
 * - `closed`: the host control counters the step strongly, as a mature
 *   top-tier control would.
 * - `research`: the host control helps only partially; its top-tier form is
 *   still a research problem.
 * - `open`: the host control does nothing on the step (its link is removed).
 *   Other controls' partial links on the step stay: they are separate defenses
 *   and the preset only speaks for the host.
 */
export type GapState = "closed" | "research" | "open";

/**
 * Which block hosts each gap, and why that one. Today's catalogue has
 * V-NET-1X closed (NET-08 strong, D29), V-X-5 closed (SRV-02 strong, A6,
 * Nov 2026), V-ML-5 closed (SRV-03 strong, Nov 2026) and the other three
 * (V-PHYS-5, V-SELF, V-SELF-7) at `research`.
 */
export const GAP_HOSTS: Readonly<Record<GapId, ReadonlyArray<{ vectorId: string; blockId: string }>>> = {
  // Air-gap exit (getting data out of the isolated network). NET-08, the
  // isolated-network data-transfer regime, is RAND's SL5 control written for
  // exactly this step: every transfer across the gap goes through vetted
  // stations and agents. B1 (D29) added it as the step's strong counter, so
  // "closed" is the shipped map; NET-05's diodes and HW-05's enclosures only
  // narrow the step and stay partial.
  "V-NET-1X": [{ vectorId: "V-NET-1X", blockId: "NET-08" }],
  // Penetration of physical hardware security, after a break-in. HW-05, the
  // rack- and room-scale tamper enclosures, is the only control on the step
  // and the one an intruder already inside has to defeat to touch the
  // hardware. (HW-04's chip-level tamper protection is mapped to reading
  // weights from hardware already in hand, V-X-2, the step after this one.)
  // Since the physical review (Nov 2026) the step has two records: in place
  // (V-PHYS-5, covert entries) and after an alarm (V-PHYS-5S, the armed
  // break-in and the takeover). HW-05 is on both, so the gap is both; KEY-02's
  // strong link on V-PHYS-5S is a separate defense and stays.
  "V-PHYS-5": [
    { vectorId: "V-PHYS-5", blockId: "HW-05" },
    { vectorId: "V-PHYS-5S", blockId: "HW-05" },
  ],
  // Weight-scale output through the inference API. SRV-02, hardened serving
  // at public scale (A6, Nov 2026), is the research control written for this
  // step: an extraction bound across every account in place of the byte cap a
  // public API cannot have. It ships strong, by the user's decision and
  // assuming the research succeeds, so "closed" is the shipped map; "research"
  // and "open" show the step without that assumption. SRV-01's query budgets
  // (engineering since the serving rescope) and AI-07's output filtering only
  // narrow the step and stay partial. Closing it no longer lifts a public-API
  // lab past SL3 on its own: distillation (V-ML-5, inside the SL since B1)
  // binds first.
  "V-X-5": [{ vectorId: "V-X-5", blockId: "SRV-02" }],
  // Distillation through the API (V-ML-5, inside the SL since B1): what each
  // answer teaches a student. SRV-03, distillation-resistant serving (Nov
  // 2026), is the research control written for it: answers that stay useful
  // but teach little, against an adaptive distiller. It ships strong on the
  // user's assumption, so "closed" is the shipped map; "research" (partial)
  // and "open" (no link) are the poll's other answers. AI-07 (withholding
  // traces and log-probabilities) and AI-08 (input classifiers) stay partial.
  // A link only bites once SRV-03 is built (about 2033 in the stories), so
  // pair "closed" with `leadTimeMonths` for "solved today" or "known
  // engineering".
  "V-ML-5": [{ vectorId: "V-ML-5", blockId: "SRV-03" }],
  // The lab's own model manipulating its operators (V-SELF-7) and using covert
  // and side channels (V-SELF-4): one gap, two steps. AI-10, AI-control
  // protocols (trusted monitors on every agent action, audited routing), is
  // the control aimed at a model working on the people who oversee it; AI-02,
  // decorrelated review by independent models, is the one that can catch data
  // hidden in outputs. Both are research_required.
  "V-SELF": [
    { vectorId: "V-SELF-7", blockId: "AI-10" },
    { vectorId: "V-SELF-4", blockId: "AI-02" },
  ],
  // The operator-manipulation step alone (V-SELF-7, "Manipulating its
  // operators": persuading, deceiving or pressuring staff into granting
  // access, approving changes or relaxing controls), for the deck's poll row
  // 4. The same host as in V-SELF: AI-10, AI-control protocols, is the
  // control written for it (trusted monitoring of every agent action, logging
  // of every AI-to-staff request, an audited human approval gate). Its link
  // ships partial: the second review (D28) reverted it from strong because
  // the human gate is the person being persuaded and a weaker monitor judging
  // a stronger model's persuasion is unsolved, so `research` is the shipped
  // map and `closed` is "AI control solves it". The step's other partials
  // stay (AI-01's logging, AI-02's review, PER-06's second approver); PER-06
  // was the other candidate, but a second human approver is the same kind of
  // target, not a control on the persuasion. The step is on the meter's
  // easiest path only from about AC5 (2030 on the default pace; before that
  // unsanctioned workloads, V-SELF-6, bind), so the preset moves the meter
  // from then on, and AI-10 has to be built for any state to bite.
  "V-SELF-7": [{ vectorId: "V-SELF-7", blockId: "AI-10" }],
};

const GAP_STRENGTH: Readonly<Record<GapState, LinkStrength>> = { closed: "strong", research: "partial", open: "none" };

/**
 * TALK TOOL, NOT CALIBRATION. The link overrides that put each named gap in
 * the given state, for `EngineOverrides.linkOverrides`. Gaps not named keep
 * the shipped map.
 *
 *   overrides: { linkOverrides: gapLinkOverrides({ "V-X-5": "closed", "V-SELF": "open" }) }
 */
export function gapLinkOverrides(states: Partial<Record<GapId, GapState>>): LinkOverride[] {
  const out: LinkOverride[] = [];
  for (const [gap, state] of Object.entries(states) as [GapId, GapState | undefined][]) {
    if (!state) continue;
    const hosts = GAP_HOSTS[gap];
    if (!hosts) throw new Error(`gapLinkOverrides: unknown gap ${gap}`);
    for (const h of hosts) out.push({ blockId: h.blockId, vectorId: h.vectorId, strength: GAP_STRENGTH[state] });
  }
  return out;
}
