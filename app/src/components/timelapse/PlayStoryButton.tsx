import { useEffect, useRef, useState } from "react";
import { StoryList } from "./StoryList";

/** "▶ Play a story" in the bottom bar (v1 had it there, always visible): the
 * stories, in a menu that opens upward over the map. */
export function PlayStoryButton() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="rounded-[3px] border border-rule-2 px-3 py-1 text-[13px] font-medium whitespace-nowrap hover:border-ink-2 aria-expanded:border-ink-2"
        data-testid="play-story"
      >
        ▶ Play a story
      </button>
      {open && (
        <div
          className="absolute bottom-full left-0 z-[60] mb-2 max-h-[min(420px,calc(100vh-120px))] w-[340px] overflow-y-auto rounded-[6px] border border-rule-2 bg-paper p-3 shadow-[0_8px_24px_rgb(0_0_0/0.10)]"
          role="menu"
          aria-label="Stories"
        >
          <p className="cap mb-1.5">One minute each, 2026 to 2035</p>
          <StoryList compact onPicked={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
