import type { PostureScore } from "../engine/posture";
import type { Block, BlockState, Sliders } from "../engine/types";
import type { BandWord } from "../engine/threat-sl";
import { blockEffectiveness } from "../engine/scoring";
import { STATE_WORDS, approachName, blockName, isOperational } from "./names";
import { bandIndex, money } from "./words";

/**
 * "What changed": the rail's Last change line and the chip a click leaves on
 * the map, in words. One diff of two scores, read the same way everywhere, so
 * the chip and the rail never disagree. When nothing on screen moved, `why`
 * says so from the engine's own data: the budget line, a missing
 * prerequisite, or the path the first tier still gets through.
 */

/** What the reader did. */
export type ChangeCause =
  | { kind: "block"; blockId: string; from: BlockState; to: BlockState }
  /** Several things at once: a saved posture, a shared link, a reset. */
  | { kind: "posture"; text: string }
  | { kind: "slider"; key: keyof Sliders; label: string; from: string; to: string }
  | { kind: "tier"; from: number; to: number }
  | { kind: "year"; from: string; to: string }
  | { kind: "serving"; text: string }
  /** A story stepped or moved while paused. */
  | { kind: "story"; year: string };

export interface BandChange {
  /** 1–5 for a tier; 0 for the rogue-AI meter. */
  tier: number;
  from: BandWord;
  to: BandWord;
}

export interface ScoreDiff {
  levelFrom: number;
  levelTo: number;
  valueFrom: number;
  valueTo: number;
  bands: BandChange[];
  /** The adversary tier's easiest way in, before and after. */
  wayFrom: string | null;
  wayTo: string | null;
  adversaryOc: number;
  /** Anything on screen moved: the level, the bar, a band word, the way in. */
  moved: boolean;
  /** 1 better for the defender, −1 worse, 0 neither (or mixed). */
  direction: 1 | 0 | -1;
}

export interface ChangeReport {
  cause: ChangeCause;
  /** What you did: "Air gap → investing ($100M)." */
  what: string;
  /** The level and its bar: "Still SL2, a little closer to SL3." */
  level: string;
  /** Band words that moved: "OC3 now contested (was usually succeeds)." */
  bands: string[];
  /** The adversary's easiest way in, when it changed. */
  way: string | null;
  /** Only when nothing moved: why, in words. */
  why: string | null;
  moved: boolean;
  direction: 1 | 0 | -1;
  /** The chip at a clicked block. */
  chip: string;
  /** The coverage-mode level line (the v1 method), for the rail in that mode. */
  coverage: string;
}

/** Below this the bar moves by less than a pixel or so: nothing to see. */
export const VISIBLE_STEP = 0.005;

const STATES_ORDER: readonly BlockState[] = ["not_started", "investing", "implementing", "deployed", "mature"];

const tierName = (tier: number) => (tier === 0 ? "Rogue AI" : `OC${tier}`);

export function diffScores(before: PostureScore, after: PostureScore, adversaryOc: number): ScoreDiff {
  const bands: BandChange[] = [];
  for (let i = 0; i < 5; i++) {
    if (before.tiers[i].band !== after.tiers[i].band) bands.push({ tier: i + 1, from: before.tiers[i].band, to: after.tiers[i].band });
  }
  if (before.rogueAi.band !== after.rogueAi.band) bands.push({ tier: 0, from: before.rogueAi.band, to: after.rogueAi.band });
  const oc = Math.min(5, Math.max(1, Math.round(adversaryOc)));
  const wayFrom = before.tiers[oc - 1].easiestApproach;
  const wayTo = after.tiers[oc - 1].easiestApproach;
  const dValue = after.sl.value - before.sl.value;
  const levelMoved = after.sl.level !== before.sl.level;
  const moved = levelMoved || Math.abs(dValue) >= VISIBLE_STEP || bands.length > 0 || wayFrom !== wayTo;
  // Better for the defender: a higher level, or band words toward "usually fails".
  const bandSum = bands.reduce((s, b) => s + bandIndex(b.from) - bandIndex(b.to), 0);
  const sign = levelMoved ? Math.sign(after.sl.level - before.sl.level) : Math.abs(dValue) >= VISIBLE_STEP ? Math.sign(dValue) : Math.sign(bandSum);
  return {
    levelFrom: before.sl.level,
    levelTo: after.sl.level,
    valueFrom: before.sl.value,
    valueTo: after.sl.value,
    bands,
    wayFrom,
    wayTo,
    adversaryOc: oc,
    moved,
    direction: sign > 0 ? 1 : sign < 0 ? -1 : 0,
  };
}

/** "a little closer to SL3", "much further from SL3", "no closer to SL3". */
export function progressWords(delta: number, next: number): string {
  const d = Math.abs(delta);
  if (d < VISIBLE_STEP) return `no closer to SL${next}`;
  const size = d < 0.1 ? "a little " : d < 0.3 ? "" : "much ";
  return delta > 0 ? `${size}closer to SL${next}` : `${size}further from SL${next}`;
}

/** The level line: up, down, or the same level and how the bar moved. */
export function levelLine(d: Pick<ScoreDiff, "levelFrom" | "levelTo" | "valueFrom" | "valueTo">): string {
  if (d.levelTo > d.levelFrom) return `Up from SL${d.levelFrom} to SL${d.levelTo}.`;
  if (d.levelTo < d.levelFrom) return `Down from SL${d.levelFrom} to SL${d.levelTo}.`;
  if (d.levelTo >= 5) return "Still SL5.";
  return `Still SL${d.levelTo}, ${progressWords(d.valueTo - d.valueFrom, d.levelTo + 1)}.`;
}

/** "OC3 now contested (was usually succeeds)." */
export function bandLine(b: BandChange): string {
  return `${tierName(b.tier)} now ${b.to} (was ${b.from}).`;
}

/** The chip at a clicked block: the same words as the rail, shortened. */
export function chipText(d: ScoreDiff): string {
  if (d.levelTo !== d.levelFrom) return `Now SL${d.levelTo} (was SL${d.levelFrom})`;
  const first = d.bands[0];
  if (first) return `${tierName(first.tier)} now ${first.to}`;
  if (Math.abs(d.valueTo - d.valueFrom) >= VISIBLE_STEP && d.levelTo < 5) {
    const w = progressWords(d.valueTo - d.valueFrom, d.levelTo + 1);
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  if (d.wayFrom !== d.wayTo) return `OC${d.adversaryOc} now via ${approachName(d.wayTo).toLowerCase()}`;
  return "No change";
}

/** "Air gap → investing ($100M)." What a block step did, with the money. */
export function blockStepWords(blockId: string, from: BlockState, to: BlockState, before: PostureScore, after: PostureScore): string {
  const name = blockName(blockId);
  const spent = after.spentMillions - before.spentMillions;
  const pastLine = after.budgetExceededIds.has(blockId) && !before.budgetExceededIds.has(blockId);
  const forward = STATES_ORDER.indexOf(to) >= STATES_ORDER.indexOf(from);
  let cost: string;
  if (spent > 0.5) cost = `${money(spent)}${pastLine ? ", past your budget" : ""}`;
  else if (spent < -0.5) cost = `${money(-spent)} back`;
  else cost = forward ? "no new money" : "no money back";
  return `${name} → ${STATE_WORDS[to].toLowerCase()} (${cost}).`;
}

/** The first tier that still gets through, its easiest way in and that path. */
function blocking(score: PostureScore) {
  const lim = score.sl.limitedBy;
  return lim ? { tier: lim.tier, approach: lim.approach, path: lim.path } : null;
}

/**
 * Why a block step moved nothing on screen, for the next tier: the first tier
 * that still gets through, which is the tier the level bar measures toward
 * (SLn's bar runs to SLn+1, stopping OCn+1). The words say "the next tier" so
 * it is not read as the header's chosen adversary (owner, Dec 2026). In order:
 * it is not built (past the budget line, or waiting on a block it needs), the
 * next tier doesn't use it, that tier switched to another way in, it is not
 * built far enough yet, or other controls already cover its step.
 */
export function whyBlockNoChange(
  block: Block | undefined,
  to: BlockState,
  direction: 1 | -1,
  before: PostureScore,
  after: PostureScore
): string {
  if (!block) return "No change.";
  const name = blockName(block.id);
  if (direction > 0 && after.budgetExceededIds.has(block.id)) {
    return `No change: ${name} is past your budget, so it isn't built. Raise the budget, or step back something else.`;
  }
  const waits = after.dependencyUnmetIds.has(block.id) ? (after.dependencyUnmetRequires.get(block.id) ?? []) : [];
  if (direction > 0 && waits.length > 0) {
    return `No change yet: ${name} waits on ${waits.map((id) => blockName(id)).join(" and ")}, which ${waits.length > 1 ? "aren't" : "isn't"} far enough along.`;
  }
  const lim = blocking(before) ?? blocking(after);
  if (!lim) return `No change: you are at SL5, and every tier usually fails.`;
  const oc = `OC${lim.tier}`;
  const way = approachName(lim.approach);
  const counters = new Set((block.counters ?? []).map((c) => c.vector_id));
  const onPath = lim.path.some((s) => counters.has(s.vectorId));
  if (!onPath) {
    const base = `No change for ${oc}, the next tier: its easiest way in (${way}) doesn't go through ${name}.`;
    const touched = after.blockRelevance[block.id]?.approaches ?? [];
    const human = new Set(after.approaches.filter((a) => a.adversary === "human").map((a) => a.id));
    const others = touched.filter((id) => human.has(id) && id !== lim.approach);
    if (others.length > 2) return `${base} It only narrows its other ways in.`;
    if (others.length > 0) return `${base} It only narrows its ${others.map((id) => approachName(id).toLowerCase()).join(" and ")} ${others.length > 1 ? "ways" : "way"} in.`;
    if (touched.length > 0 && touched.every((id) => !human.has(id))) return `${base} It works against your own model (the rogue-AI meter), not human attackers.`;
    return base;
  }
  const switched = after.tiers[lim.tier - 1].easiestApproach;
  if (direction > 0 && switched && lim.approach && switched !== lim.approach) {
    return `No change for ${oc}, the next tier: ${name} narrows its ${way.toLowerCase()} way in, but it can switch to ${approachName(switched).toLowerCase()}, about as easy.`;
  }
  if (direction > 0 && !isOperational(to)) {
    return `No change yet for ${oc}, the next tier: ${name} is on its way in (${way}), and counts for more once it is built further.`;
  }
  return `No change you can see for ${oc}, the next tier: ${name} is on its way in (${way}), but other controls already cover that step.`;
}

/** Why a world setting or a year moved nothing on screen. */
export function whySettingNoChange(
  cause: ChangeCause,
  before: PostureScore,
  after: PostureScore,
  blocks: Block[],
  sliders: { before: Sliders; after: Sliders },
  year: number
): string {
  const lim = blocking(after) ?? blocking(before);
  const still = lim
    ? `No change for OC${lim.tier}, the next tier: it still gets in through ${approachName(lim.approach).toLowerCase()} about as easily.`
    : "No change: every tier still usually fails.";
  if (cause.kind !== "slider") return still;
  if (cause.key === "budget_millions") {
    if (before.budgetExceededIds.size === 0 && after.budgetExceededIds.size === 0) {
      return "No change: nothing you've planned was past the budget line. More money helps once you fund more.";
    }
    return still;
  }
  if (cause.key === "gov_cooperation" || cause.key === "vendor_cooperation" || cause.key === "org_transformation") {
    const touched = blocks.filter((b) => {
      const state = after.effectiveStates[b.id] ?? "not_started";
      if (state === "not_started") return false;
      return blockEffectiveness(b, state, year, sliders.after, { aiErosion: false }) !== blockEffectiveness(b, state, year, sliders.before, { aiErosion: false });
    });
    if (touched.length === 0) return "No change: none of the controls this setting strengthens is built yet.";
  }
  return still;
}

/** The coverage method's level line (v1's level, programme completeness). */
export function coverageLine(before: { level: number; value: number }, after: { level: number; value: number }): string {
  return levelLine({ levelFrom: before.level, levelTo: after.level, valueFrom: before.value, valueTo: after.value });
}

export function describeChange(args: {
  cause: ChangeCause;
  /** The cause in words, already written by the caller (block steps are worded here). */
  what?: string;
  before: PostureScore;
  after: PostureScore;
  adversaryOc: number;
  blocks: Block[];
  sliders: { before: Sliders; after: Sliders };
  year: number;
  coverage: { before: { level: number; value: number }; after: { level: number; value: number } };
}): ChangeReport {
  const { cause, before, after, adversaryOc, blocks } = args;
  const d = diffScores(before, after, adversaryOc);
  const bands = d.bands.slice(0, 3).map(bandLine);
  if (d.bands.length > 3) bands.push(`And ${d.bands.length - 3} more.`);
  const way =
    d.wayFrom !== d.wayTo
      ? d.wayTo
        ? `OC${d.adversaryOc}'s easiest way in is now ${approachName(d.wayTo).toLowerCase()} (was ${approachName(d.wayFrom).toLowerCase()}).`
        : `OC${d.adversaryOc} has no way in left.`
      : null;
  let what = args.what ?? "";
  if (!args.what) {
    switch (cause.kind) {
      case "block":
        what = blockStepWords(cause.blockId, cause.from, cause.to, before, after);
        break;
      case "slider":
        what = `${cause.label}: ${cause.from} → ${cause.to}.`;
        break;
      case "tier":
        what = `Adversary: OC${cause.from} → OC${cause.to}.`;
        break;
      case "year":
        what = `Year: ${cause.from} → ${cause.to}.`;
        break;
      case "posture":
      case "serving":
        what = cause.text;
        break;
      case "story":
        what = `Story at ${cause.year}.`;
        break;
    }
  }
  let why: string | null = null;
  if (!d.moved) {
    if (cause.kind === "block") {
      const block = blocks.find((b) => b.id === cause.blockId);
      const forward = STATES_ORDER.indexOf(cause.to) >= STATES_ORDER.indexOf(cause.from) ? 1 : -1;
      why = whyBlockNoChange(block, cause.to, forward, before, after);
    } else if (cause.kind !== "tier") {
      why = whySettingNoChange(cause, before, after, blocks, args.sliders, args.year);
    }
  }
  // A new adversary never moves the level (it is over every tier); say where
  // the new one stands instead.
  const level =
    cause.kind === "tier"
      ? `Still SL${d.levelTo}. OC${d.adversaryOc} ${after.tiers[d.adversaryOc - 1].band} against you${
          d.levelTo >= d.adversaryOc ? "" : `; stopping it takes SL${d.adversaryOc}`
        }.`
      : levelLine(d);
  return {
    cause,
    what,
    level,
    bands: cause.kind === "tier" ? [] : bands,
    way: cause.kind === "tier" ? `Its easiest way in: ${approachName(d.wayTo).toLowerCase()}.` : way,
    why,
    moved: cause.kind === "tier" ? true : d.moved,
    direction: d.direction,
    chip: chipText(d),
    coverage: coverageLine(args.coverage.before, args.coverage.after),
  };
}
