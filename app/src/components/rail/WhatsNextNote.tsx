import { useWhatsNext } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { approachName, blockName, vectorName } from "../../model/names";
import { moneyRange } from "../../model/words";
import { togetherWords, type WhatsNext } from "../../model/whats-next";

/** "Mantraps, Dual auth and Deep vetting". */
function listWords(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The blocks the picks need built alongside them, each once. */
function prerequisites(n: WhatsNext): string[] {
  const picked = new Set(n.picks.map((c) => c.block.id));
  const out = new Map<string, string>();
  for (const c of n.picks) for (const b of c.prerequisites) if (!picked.has(b.id)) out.set(b.id, blockName(b.id, b.name));
  return [...out.values()];
}

/**
 * Under the first tier that still gets through: its easiest way in, the two
 * or three blocks that would help most against it (new money only), what they
 * cost together, and whether they are enough. The names mark the blocks on
 * the map.
 */
export function WhatsNextNote() {
  const { next, stale } = useWhatsNext();
  const highlightIds = useUiStore((s) => s.highlightIds);
  const setHighlight = useUiStore((s) => s.setHighlight);
  const setTab = useUiStore((s) => s.setTab);
  if (!next) return null;
  const ids = next.picks.map((c) => c.block.id);
  const on = ids.length > 0 && ids.every((id) => highlightIds.includes(id));
  const path = next.path.map((s) => vectorName(s.vectorId).toLowerCase()).join(" → ");
  const needs = prerequisites(next);
  return (
    <div
      className={`mt-0.5 mb-1.5 border-l-2 border-rule-2 pl-2 text-[13px] leading-snug ${stale ? "opacity-60" : ""}`}
      data-testid="whats-next"
    >
      <p>
        <span className="font-semibold">To stop OC{next.tier}:</span> its easiest way in is{" "}
        <b className="font-semibold">{approachName(next.approach)}</b>
        {path && <span className="text-ink-2"> ({path})</span>}.
      </p>
      {next.picks.length > 0 ? (
        <>
          <p className="mt-0.5">
            Helps most:{" "}
            <button
              type="button"
              aria-pressed={on}
              title="Mark them on the map"
              className="inline text-left font-medium underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
              onClick={() => {
                setTab("catalogue");
                setHighlight(on ? [] : [...new Set(next.picks.flatMap((c) => c.blockIds))]);
              }}
              data-testid="whats-next-picks"
            >
              {listWords(next.picks.map((c) => blockName(c.block.id, c.block.name)))}
            </button>
            {needs.length > 0 && <>, with {listWords(needs)}, which they need</>}
            {next.cost && <>; about {moneyRange(next.cost.min, next.cost.max)} together</>}.
          </p>
          <p className="mt-0.5 text-ink-2" data-testid="whats-next-together">
            {togetherWords(next)}
          </p>
        </>
      ) : (
        <p className="mt-0.5 text-ink-2" data-testid="whats-next-none">
          {next.overBudget
            ? "Nothing more fits: what is past the budget line comes first in the queue. Step it back, or raise the budget."
            : "Nothing you can still afford helps against it. Raise the budget in Parameters, or see What would help."}
        </p>
      )}
    </div>
  );
}
