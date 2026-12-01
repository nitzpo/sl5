import { orderAfterActivating, scorePosture, type ApproachPathStep, type PostureInput, type PostureScore } from "../engine/posture";
import type { Block, BlockState } from "../engine/types";
import type { BandWord } from "../engine/threat-sl";
import { candidateUpfrontRange, recommendInvestments, type InvestmentCandidate } from "../utils/ciso-recommendations";

/**
 * "What's next": the first tier that still gets through, its easiest way in,
 * and the few blocks that would help most against it — the rail's own
 * next-defense ranking (`recommendInvestments`), aimed at that tier, new money
 * only, keeping the moves that cut that tier's chance. With them all built,
 * the posture is scored once more, so the rail can say whether they are
 * enough.
 */
export interface WhatsNext {
  /** The first tier that still gets through (the level + 1). */
  tier: number;
  /** Its band word now. */
  band: BandWord;
  approach: string | null;
  path: ApproachPathStep[];
  picks: InvestmentCandidate[];
  /** The upfront range of all the picks together, new money only. */
  cost: { min: number; max: number } | null;
  /** All picks built: that tier's band and the level then. */
  together: { band: BandWord; level: number; overBudget: boolean } | null;
  /** Moves that don't fit what is left of the budget. */
  unaffordable: number;
  /** Something planned is already past the budget line, so every new block
   * would queue behind it and not be built either. */
  overBudget: boolean;
}

const WOULD: Record<BandWord, string> = {
  "usually fails": "usually fail",
  contested: "be contested",
  "usually succeeds": "usually succeed",
};

/** What the picks together would do to that tier, in words. */
export function togetherWords(n: Pick<WhatsNext, "tier" | "band" | "picks" | "together">): string | null {
  const t = n.together;
  if (!t) return null;
  const all = n.picks.length === 1 ? "With it" : n.picks.length === 2 ? "With both" : n.picks.length === 3 ? "With all three" : `With all ${n.picks.length}`;
  if (t.overBudget) return "Together they cost more than is left in the budget.";
  if (t.band === "usually fails") return `${all}, OC${n.tier} would usually fail: SL${t.level}.`;
  if (t.band === n.band) return `${all}, OC${n.tier} would still ${WOULD[t.band]}: it takes more than these.`;
  return `${all}, OC${n.tier} would ${WOULD[t.band]}: closer, not yet stopped.`;
}

/** How many blocks "What's next" names. */
export const NEXT_PICKS = 3;

export function whatsNext(input: PostureInput, baseline?: PostureScore, limit = NEXT_PICKS): WhatsNext | null {
  const base = baseline ?? scorePosture(input);
  const lim = base.sl.limitedBy;
  if (!lim) return null;
  const tier = lim.tier;
  const ranked = recommendInvestments({ ...input, adversaryOc: tier }, { newOnly: true });
  // Ranked on this tier plus a little of the next; keep only what cuts this one.
  const picks = ranked.candidates.filter((c) => c.breachDelta < -1e-4).slice(0, limit);
  // Each block once: two picks can share a prerequisite.
  const unpaid = new Map<string, Block>();
  for (const c of picks) {
    const byId = new Map([...c.prerequisites, c.block].map((b) => [b.id, b]));
    for (const x of c.costs) if (!x.alreadyFunded && byId.has(x.id)) unpaid.set(x.id, byId.get(x.id)!);
  }
  const cost: WhatsNext["cost"] = unpaid.size
    ? candidateUpfrontRange({
        block: [...unpaid.values()][0],
        prerequisites: [...unpaid.values()].slice(1),
        costs: [...unpaid.keys()].map((id) => ({ id, millions: 0, alreadyFunded: false })),
      })
    : null;
  let together: WhatsNext["together"] = null;
  if (picks.length > 0) {
    const ids = [...new Set(picks.flatMap((c) => c.blockIds))];
    const states: Record<string, BlockState> = { ...input.blockStates };
    for (const id of ids) states[id] = "deployed";
    const all = scorePosture({ ...input, blockStates: states, advanceOrder: orderAfterActivating(input, ids) });
    together = {
      band: all.tiers[tier - 1].band,
      level: all.sl.level,
      overBudget: ids.some((id) => all.budgetExceededIds.has(id)),
    };
  }
  return {
    tier,
    band: base.tiers[tier - 1].band,
    approach: lim.approach,
    path: lim.path,
    picks,
    cost,
    together,
    unaffordable: ranked.unaffordableCount,
    overBudget: base.budgetExceededIds.size > 0,
  };
}
