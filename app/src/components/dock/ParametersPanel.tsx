import { useSimulationStore } from "../../store/simulation";
import { useUiStore } from "../../store/ui";
import { EVERYDAY_SETTINGS } from "../../model/settings";
import { RangeRow, ServingChoice } from "../params/controls";

/**
 * The bottom panel's Parameters tab: the world you plan for, as sliders with
 * plain words at their ends, beside the map so you can watch it as you move
 * them. The rest is under "Advanced settings…".
 */
export function ParametersPanel() {
  const sliders = useSimulationStore((s) => s.sliders);
  const setSlider = useSimulationStore((s) => s.setSlider);
  const playing = useSimulationStore((s) => s.playbackActive);
  const openAdvanced = useUiStore((s) => s.setParamsOpen);
  const [left, right] = [EVERYDAY_SETTINGS.slice(0, 3), EVERYDAY_SETTINGS.slice(3)];
  const row = (k: (typeof EVERYDAY_SETTINGS)[number]) => (
    <RangeRow key={k.key} setting={k} value={sliders[k.key] ?? k.min} onChange={(v) => setSlider(k.key, v)} />
  );
  return (
    <div className="flex h-full flex-col gap-3" data-testid="parameters-panel">
      <div className="grid grid-cols-2 gap-x-10">
        <div className="flex flex-col gap-3">{left.map(row)}</div>
        <div className="flex flex-col gap-3">
          {right.map(row)}
          <ServingChoice />
        </div>
      </div>
      <div className="mt-auto flex items-baseline justify-between gap-4 text-[12px] text-ink-2">
        <span>
          {playing
            ? "A story is playing in its own world: changes last until it stops."
            : "Hover a setting to see what it does."}
        </span>
        <button
          type="button"
          className="text-[13px] text-ink underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
          onClick={() => openAdvanced(true)}
        >
          Advanced settings…
        </button>
      </div>
    </div>
  );
}
