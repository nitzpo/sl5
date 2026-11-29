import type { Approach, Block } from "../engine/types";

/**
 * Which controls also protect against rogue AI: the lab's own model,
 * misaligned, getting its weights out or running its own jobs (the rogue-AI
 * meter, outside the SL; research/v2/decisions.md D32).
 *
 * Read from the data, not kept as a list: a control protects against rogue AI
 * when it counters one of the own model's attack vectors, the vectors of an
 * approach whose adversary is the model itself (`ai_insider`, and sabotage on
 * the integrity meter: V-SELF-*).
 */

/** The own model's attack vectors. */
export function ownModelVectorIds(approaches: readonly Approach[]): Set<string> {
  const ids = new Set<string>();
  for (const a of approaches) {
    if (a.adversary !== "ai") continue;
    for (const list of Object.values(a.stages)) for (const id of list) ids.add(id);
  }
  return ids;
}

/**
 * - `also`: it counters human attackers and the own model, so it moves the SL
 *   and the rogue-AI meter.
 * - `only`: every link is on the own model's steps, so on its own it moves the
 *   rogue-AI meter and not the SL.
 * - null: no link on the own model.
 */
export type RogueAiRole = "also" | "only" | null;

export function rogueAiRole(block: Pick<Block, "counters">, own: ReadonlySet<string>): RogueAiRole {
  const counters = block.counters ?? [];
  const onOwn = counters.filter((c) => own.has(c.vector_id)).length;
  if (onOwn === 0) return null;
  return onOwn === counters.length ? "only" : "also";
}

/** The words for a tile's label and hover. */
export const ROGUE_AI_WORDS: Record<Exclude<RogueAiRole, null>, string> = {
  also: "also counters rogue AI",
  only: "counters rogue AI only",
};
