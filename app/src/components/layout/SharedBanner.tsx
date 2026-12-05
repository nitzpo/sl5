import { useSimulationStore } from "../../store/simulation";

export function SharedBanner() {
  const viewingShared = useSimulationStore((s) => s.viewingShared);
  const scenarioName = useSimulationStore((s) => s.scenarioName);
  const saveShared = useSimulationStore((s) => s.saveShared);
  const restoreMine = useSimulationStore((s) => s.restoreMine);
  // While a story plays over the shared posture, "this" would read as the
  // story's frame. The actions end the story first anyway; disabled, nobody
  // has to guess which posture they would keep.
  const playing = useSimulationStore((s) => s.playbackActive);
  if (!viewingShared) return null;
  const hint = playing ? "Stop the story first" : undefined;
  return (
    <div className="flex items-center gap-4 border-b border-rule bg-tint px-6 py-1.5 text-[13px]" role="status">
      <span>
        <b>{scenarioName ? `Viewing “${scenarioName}”` : "Viewing a shared posture"}</b>
        <span className="text-ink-2"> — your own posture is untouched.</span>
      </span>
      <button
        type="button"
        onClick={saveShared}
        disabled={playing}
        title={hint}
        className="rounded-[3px] border border-select bg-select px-2 py-0.5 text-on-select disabled:opacity-40"
      >
        Keep this as mine
      </button>
      <button
        type="button"
        onClick={restoreMine}
        disabled={playing}
        title={hint}
        className="font-semibold underline underline-offset-2 disabled:opacity-40"
      >
        Back to mine
      </button>
    </div>
  );
}
