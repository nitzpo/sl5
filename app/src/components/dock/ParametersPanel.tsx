import { useMemo } from "react";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { EVERYDAY_SETTINGS, budgetMaxMillions, budgetSetting } from "../../model/settings";
import { SCRIPTS } from "../../timelapse/scripts";
import { RangeRow, ServingChoice } from "../params/controls";

/**
 * The bottom panel's Parameters tab: the world you plan for, as sliders with
 * plain words at their ends and what each one does printed under it, beside
 * the map so you can watch it as you move them. The rest is under "Advanced
 * settings…".
 */
export function ParametersPanel() {
  const sliders = useSimulationStore((s) => s.sliders);
  const setSlider = useSimulationStore((s) => s.setSlider);
  const playing = useSimulationStore((s) => s.playbackActive);
  const openAdvanced = useUiStore((s) => s.setParamsOpen);
  const setPanel = useUiStore((s) => s.setPanel);
  const blocks = useSimulationStore((s) => s.blocks);
  // The budget's top comes from the catalogue's cost and the stories' budgets.
  const budget = useMemo(
    () => budgetSetting(budgetMaxMillions(blocks, SCRIPTS.map((s) => s.sliderOverrides?.budget_millions ?? 0))),
    [blocks]
  );
  const settings = EVERYDAY_SETTINGS.map((s) => (s.key === "budget_millions" ? budget : s));
  const [left, right] = [settings.slice(0, 3), settings.slice(3)];
  const row = (k: (typeof EVERYDAY_SETTINGS)[number]) => (
    <RangeRow key={k.key} setting={k} value={sliders[k.key] ?? k.min} onChange={(v) => setSlider(k.key, v)} />
  );
  return (
    <div className="@container flex h-full flex-col gap-3 overflow-y-auto pr-1" data-testid="parameters-panel">
      <div className="grid grid-cols-1 gap-x-10 gap-y-3 @min-[900px]:grid-cols-2 @min-[900px]:gap-y-0">
        <div className="flex flex-col gap-3">{left.map(row)}</div>
        <div className="flex flex-col gap-3">
          {right.map(row)}
          <ServingChoice />
        </div>
      </div>
      <div className="mt-auto flex items-baseline justify-between gap-4 text-[12px] text-ink-2">
        {playing ? (
          <span>A story is playing in its own world: changes last until it stops.</span>
        ) : (
          <button
            type="button"
            className="text-left underline decoration-rule-2 underline-offset-2 hover:text-ink hover:decoration-ink"
            onClick={() => setPanel("help")}
          >
            What would each of these do at its best?
          </button>
        )}
        <button
          type="button"
          className="shrink-0 text-[13px] text-ink underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
          onClick={() => openAdvanced(true)}
        >
          Advanced settings…
        </button>
      </div>
    </div>
  );
}
