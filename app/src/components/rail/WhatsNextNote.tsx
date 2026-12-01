import { Fragment } from "react";
import { useWhatsNext } from "../../store/derived";
import { useUiStore } from "../../store/ui";
import { approachName, blockName, vectorName } from "../../model/names";
import { moneyRange } from "../../model/words";
import { togetherWords, type WhatsNext } from "../../model/whats-next";

/** "A, B and C", each name in medium weight. */
function NameList({ names }: { names: string[] }) {
  return (
    <>
      {names.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && (i === names.length - 1 ? " and " : ", ")}
          <span className="font-medium">{n}</span>
        </Fragment>
      ))}
    </>
  );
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
 * cost together, and whether they are enough. "Show on map" marks them.
 */
export function WhatsNextNote() {
  const { next, stale } = useWhatsNext();
  const highlightIds = useUiStore((s) => s.highlightIds);
  const setHighlight = useUiStore((s) => s.setHighlight);
  const setTab = useUiStore((s) => s.setTab);
  if (!next) return null;
  const ids = [...new Set(next.picks.flatMap((c) => c.blockIds))];
  const on = ids.length > 0 && ids.every((id) => highlightIds.includes(id));
  const path = next.path.map((s) => vectorName(s.vectorId).toLowerCase()).join(" → ");
  const needs = prerequisites(next);
  return (
    <div
      className={`mt-0.5 mb-1.5 flex flex-col gap-0.5 border-l-2 border-rule-2 pl-2 text-[13px] leading-snug ${stale ? "opacity-60" : ""}`}
      data-testid="whats-next"
    >
      <p>
        <span className="font-semibold">To stop OC{next.tier}:</span> its easiest way in is{" "}
        <span className="font-semibold">{approachName(next.approach)}</span>
        {path && <span className="text-ink-2"> ({path})</span>}.
      </p>
      {next.picks.length > 0 ? (
        <>
          <p data-testid="whats-next-picks">
            Helps most: <NameList names={next.picks.map((c) => blockName(c.block.id, c.block.name))} />
            {needs.length > 0 && (
              <span className="text-ink-2">
                {" "}
                (with {needs.join(" and ")}, which {next.picks.length === 1 ? "it needs" : "they need"})
              </span>
            )}
            {next.cost && <>, about {moneyRange(next.cost.min, next.cost.max)} together</>}.{" "}
            <button
              type="button"
              aria-pressed={on}
              className="text-[12px] text-ink-2 underline decoration-rule-2 underline-offset-2 hover:text-ink hover:decoration-ink"
              onClick={() => {
                setTab("catalogue");
                setHighlight(on ? [] : ids);
              }}
              data-testid="whats-next-show"
            >
              {on ? "Hide on map" : "Show on map"}
            </button>
          </p>
          <p className="text-ink-2" data-testid="whats-next-together">
            {togetherWords(next)}
          </p>
        </>
      ) : (
        <p className="text-ink-2" data-testid="whats-next-none">
          {next.overBudget
            ? "Nothing more fits: what is past the budget line comes first in the queue. Step it back, or raise the budget."
            : "Nothing you can still afford helps against it. Raise the budget in Parameters, or see What would help."}
        </p>
      )}
    </div>
  );
}
