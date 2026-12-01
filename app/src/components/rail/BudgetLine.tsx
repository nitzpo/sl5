import type { PostureScore } from "../../engine/posture";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { costBasisWords, money } from "../../model/words";

/**
 * The money, always under the level: new security money spent of the
 * budget, a thin bar, and how it is priced. Over the budget the bar fills in
 * the adversary's red and a line says what isn't built, with a way to the
 * setting.
 */
export function BudgetLine({ score }: { score: PostureScore }) {
  const budget = useSimulationStore((s) => s.sliders.budget_millions);
  const riskTolerance = useSimulationStore((s) => s.sliders.risk_tolerance);
  const playing = useSimulationStore((s) => s.playbackActive);
  const setPanel = useUiStore((s) => s.setPanel);
  const spent = score.spentMillions;
  const over = score.budgetExceededIds.size;
  const share = budget > 0 ? Math.min(1, spent / budget) : spent > 0 ? 1 : 0;
  return (
    <section className="flex flex-col gap-1" data-testid="budget-line" aria-label="New security money, 2026–2030">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] leading-snug">
          <span className="text-ink-2">New security money:</span> <b className="font-semibold">{money(spent)}</b>
          <span className="text-ink-2"> spent of {money(budget)}</span>
        </span>
        {!playing && (
          <button
            type="button"
            className="shrink-0 text-[12px] text-ink-2 underline decoration-rule-2 underline-offset-2 hover:text-ink hover:decoration-ink"
            onClick={() => setPanel("parameters")}
          >
            Budget
          </button>
        )}
      </div>
      <div className="h-[4px] overflow-hidden rounded-full bg-tint">
        <div
          className={`h-full rounded-full transition-[width] duration-700 ease-out ${over > 0 ? "bg-signal" : "bg-ink-2"}`}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className="text-[12px] leading-snug text-ink-2" data-testid="cost-basis">
        2026–2030, on top of what the lab already runs; priced at {costBasisWords(riskTolerance)} of each cost range.
      </p>
      {over > 0 && !playing && (
        <p className="mt-0.5 border-l-2 border-signal pl-2 text-[13px] leading-snug" data-testid="budget-warning">
          <b>Over budget:</b> {over} {over === 1 ? "block is" : "blocks are"} past the budget line and not built.
        </p>
      )}
    </section>
  );
}
