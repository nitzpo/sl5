import { SCRIPTS } from "../../timelapse/scripts";
import { usePlaybackStore } from "../../timelapse/playback-store";

/** The stories to watch, as menu items: name and one line each. Shared by the
 * header's Stories menu and the bottom bar's "Play a story". */
export function StoryList({ onPicked, compact = false }: { onPicked?: () => void; compact?: boolean }) {
  const startScript = usePlaybackStore((s) => s.startScript);
  const active = usePlaybackStore((s) => s.activeScript?.id ?? null);
  return (
    <ul className="flex flex-col border-t border-rule">
      {SCRIPTS.map((s) => (
        <li key={s.id} className="border-b border-rule">
          <button
            type="button"
            role="menuitem"
            className={`w-full text-left hover:bg-tint ${compact ? "py-1.5" : "py-2"}`}
            aria-current={active === s.id ? "true" : undefined}
            onClick={() => {
              onPicked?.();
              startScript(s);
            }}
          >
            <span className="block text-[14px] font-semibold">
              ▶ {s.name}
              {active === s.id && <span className="ml-1.5 text-[12px] font-normal text-ink-2">playing</span>}
            </span>
            <span className="block text-[12px] leading-snug text-ink-2">{s.description}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
