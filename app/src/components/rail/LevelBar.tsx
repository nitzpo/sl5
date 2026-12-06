import { wayAlong } from "../../model/words";

/**
 * One bar from this level to the next, labelled at both ends: "SL2 ▕████░░░░▏
 * SL3". Its length is the level's own value (level + progress, the decimal
 * the hover gives), so it reads as "how far to SL3", never as "2 of 5". It
 * slides from its old length to its new one after a change.
 */
export function LevelBar({ level, value, title, className = "" }: { level: number; value: number; title?: string; className?: string }) {
  if (level >= 5) {
    return (
      <div className={`text-[12px] text-ink-2 ${className}`} title={title} data-testid="level-bar">
        the top of the scale
      </div>
    );
  }
  const progress = Math.min(1, Math.max(0, value - level));
  const words = `SL${level}, ${wayAlong(progress)} to SL${level + 1}`;
  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`} title={title ? `${title}. ${words}.` : words} data-testid="level-bar">
      <span className="shrink-0 text-[12px] font-medium text-ink-2">SL{level}</span>
      <div
        className="relative h-[8px] min-w-[60px] flex-1 overflow-hidden rounded-full bg-tint"
        role="img"
        aria-label={words}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-ink-2 transition-[width] duration-700 ease-out"
          style={{ width: `${progress * 100}%` }}
          data-testid="level-bar-fill"
        />
      </div>
      <span className="shrink-0 text-[12px] font-medium text-ink-2">SL{level + 1}</span>
    </div>
  );
}
