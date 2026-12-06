import { useEffect, useRef, useState } from "react";
import { useSimulationStore } from "../../store/simulation";
import { useUiStore, type MainTab } from "../../store/ui";
import { approachName } from "../../model/names";
import { shownApproach } from "../../model/catalogue-layout";
import { useScore } from "../../store/derived";
import { Legend, PathMarkKey } from "../catalogue/Legend";
import { MapZoom } from "../catalogue/ClusterMap";

/** The other views, behind "More views": each in a line of plain words. */
const MORE: { id: Exclude<MainTab, "catalogue">; label: string; note: string }[] = [
  { id: "approaches", label: "Approaches", note: "each way in on its own, step by step" },
  { id: "race", label: "Race", note: "long builds against the year attackers get stronger" },
];

function ViewButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`relative py-2 text-[15px] whitespace-nowrap [@media(max-height:820px)]:py-1.5 ${active ? "font-semibold text-ink" : "text-ink-2 hover:text-ink"}`}
    >
      {children}
      {active && <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-ink-2" />}
    </button>
  );
}

/** "More views ▾": Approaches and Race, out of the main row. */
function MoreViews() {
  const tab = useUiStore((s) => s.tab);
  const setTab = useUiStore((s) => s.setTab);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = MORE.find((m) => m.id === tab);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`relative py-2 text-[15px] whitespace-nowrap [@media(max-height:820px)]:py-1.5 ${current ? "font-semibold text-ink" : "text-ink-2 hover:text-ink"}`}
      >
        {current ? `More views: ${current.label}` : "More views"} <span aria-hidden="true">▾</span>
        {current && <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-ink-2" />}
      </button>
      {open && (
        <div role="menu" aria-label="More views" className="absolute top-full left-0 z-40 mt-1 w-[300px] rounded-[4px] border border-rule-2 bg-paper py-1 shadow-[0_6px_20px_rgb(0_0_0/0.12)]">
          {MORE.map((m) => (
            <button
              key={m.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setTab(m.id);
                setOpen(false);
              }}
              className={`block w-full px-3 py-1.5 text-left hover:bg-tint ${tab === m.id ? "font-semibold" : ""}`}
            >
              <span className="block text-[14px]">{m.label}</span>
              <span className="block text-[12px] text-ink-2">{m.note}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The path toggle: off by default; it draws the easiest attack path for the
 * header's tier on the Map and By stage. */
function PathToggle() {
  const on = useUiStore((s) => s.showPath || s.focusApproach !== null);
  const setShowPath = useUiStore((s) => s.setShowPath);
  const setFocus = useUiStore((s) => s.setFocusApproach);
  const playing = useSimulationStore((s) => s.playbackActive);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        if (on) {
          setShowPath(false);
          // A path a story pinned stays while the story plays.
          if (!playing) setFocus(null);
        } else setShowPath(true);
      }}
      className={`flex h-7 shrink-0 items-center gap-2 rounded-[3px] border px-2.5 text-[13px] whitespace-nowrap ${
        on ? "border-select bg-select text-on-select" : "border-rule-2 text-ink hover:border-ink-2"
      }`}
      data-testid="path-toggle"
    >
      <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden="true">
        <path d="M1 4 H15" stroke={on ? "currentColor" : "var(--signal)"} strokeWidth="2" strokeLinecap="round" />
        <path d="M12 1 L16 4 L12 7" fill="none" stroke={on ? "currentColor" : "var(--signal)"} strokeWidth="1.6" />
      </svg>
      Show the easiest attack path
    </button>
  );
}

/** Which path is drawn, in words, and what its marks mean. */
function PathCaption() {
  const score = useScore();
  const focus = useUiStore((s) => s.focusApproach);
  const setFocus = useUiStore((s) => s.setFocusApproach);
  const playing = useSimulationStore((s) => s.playbackActive);
  const oc = useSimulationStore((s) => s.adversaryOc);
  const shown = shownApproach(score, focus);
  if (!shown) return <p className="text-[12px] text-ink-2">No approach is open to OC{oc}.</p>;
  const focused = shown.id === focus;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2" data-testid="path-caption">
      <span className="text-[13px] text-ink">
        {focused && playing ? (
          // A story beat pins it: the story's path, not necessarily the
          // tier's easiest.
          <>
            The story's path: <b>{approachName(shown.id, shown.name)}</b>
          </>
        ) : (
          <>
            {shown.adversary === "ai" ? "Your own model's" : `OC${oc}'s`} easiest path: <b>{approachName(shown.id, shown.name)}</b>
          </>
        )}
        {focused && !playing && (
          <span className="text-ink-2">
            {" "}
            · picked in Approaches{" "}
            <button type="button" onClick={() => setFocus(null)} className="underline underline-offset-2" aria-label="Back to the easiest approach">
              clear
            </button>
          </span>
        )}
      </span>
      <PathMarkKey />
    </div>
  );
}

/** The views (Map | By stage | More views ▾), the path toggle, the zoom and
 * the legend. A little tighter on a short window, where the map needs the
 * room. */
export function ViewBar() {
  const tab = useUiStore((s) => s.tab);
  const view = useUiStore((s) => s.catalogueView);
  const setView = useUiStore((s) => s.setCatalogueView);
  const pathOn = useUiStore((s) => s.showPath || s.focusApproach !== null);
  const catalogue = tab === "catalogue";
  return (
    <div className="flex flex-col gap-1.5 pb-2 [@media(max-height:820px)]:pb-1">
      <div className="flex items-center gap-5">
        <div className="flex shrink-0 items-center gap-5" role="radiogroup" aria-label="Views">
          <ViewButton active={catalogue && view === "clusters"} onClick={() => setView("clusters")}>
            Map
          </ViewButton>
          <ViewButton active={catalogue && view === "matrix"} onClick={() => setView("matrix")}>
            By stage
          </ViewButton>
        </div>
        <MoreViews />
        {catalogue && (
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <PathToggle />
            {view === "clusters" && <MapZoom />}
          </div>
        )}
      </div>
      {catalogue && <Legend />}
      {catalogue && pathOn && <PathCaption />}
    </div>
  );
}
