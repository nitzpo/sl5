import { useSimulationStore } from "../../store/simulation";
import { useUiStore, VIEW_LABELS, type MainTab } from "../../store/ui";
import { approachName } from "../../model/names";
import { shownApproach } from "../../model/catalogue-layout";
import { bandWord } from "../../engine/threat-sl";
import { useScore } from "../../store/derived";
import { Legend } from "../catalogue/Legend";
import { MapZoom } from "../catalogue/ClusterMap";

/** Which path the numbered blocks show, in words: the same one as the rail. */
function PathCaption() {
  const score = useScore();
  const focus = useUiStore((s) => s.focusApproach);
  const setFocus = useUiStore((s) => s.setFocusApproach);
  const oc = useSimulationStore((s) => s.adversaryOc);
  const shown = shownApproach(score, focus);
  if (!shown) return null;
  const focused = shown.id === focus;
  // This approach alone; the tier's own band (the rail's ladder) counts every
  // approach, so it is only on hover here.
  const alone = bandWord(shown.p, score.sl.bar);
  return (
    <div className="flex min-w-0 items-center gap-2 text-[13px]" data-testid="path-caption">
      <span className="flex shrink-0 gap-[2px]" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className="h-[8px] w-[8px] rounded-full bg-signal-ink" />
        ))}
      </span>
      <span className="min-w-0 truncate" title={`This approach alone: ${alone}`}>
        {shown.adversary === "ai" ? "Your own model's" : `OC${oc}'s`} easiest path: <b>{approachName(shown.id, shown.name)}</b>
        <span className="text-ink-2"> · numbered 1 get in, 2 reach, 3 get out{focused ? " · from the story" : ""}</span>
      </span>
      {focused && (
        <button type="button" onClick={() => setFocus(null)} className="shrink-0 underline underline-offset-2" aria-label="Back to the easiest approach">
          clear
        </button>
      )}
    </div>
  );
}

const TABS: { id: MainTab; label: string }[] = [
  { id: "catalogue", label: "Catalogue" },
  { id: "approaches", label: "Approaches" },
  { id: "race", label: "Race" },
];

function Tab({ active, onClick, children, controls }: { active: boolean; onClick: () => void; children: string; controls?: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-controls={controls}
      onClick={onClick}
      className={`relative pt-2 pb-2 text-[15px] ${active ? "font-semibold text-ink" : "text-ink-2 hover:text-ink"}`}
    >
      {children}
      {active && <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-ink-2" />}
    </button>
  );
}

/** Screen tabs, the catalogue's two layouts, the path caption and the legend. */
export function ViewBar() {
  const tab = useUiStore((s) => s.tab);
  const setTab = useUiStore((s) => s.setTab);
  const view = useUiStore((s) => s.catalogueView);
  const setView = useUiStore((s) => s.setCatalogueView);
  return (
    <div className="flex flex-col gap-1.5 pb-2">
      <div className="flex items-center gap-6">
        <div className="flex shrink-0 items-center gap-6" role="tablist" aria-label="Screens">
          {TABS.map((t) => (
            <Tab key={t.id} active={tab === t.id} onClick={() => setTab(t.id)} controls="main-view">
              {t.label}
            </Tab>
          ))}
        </div>
        {tab === "catalogue" && (
          <div className="flex gap-1" role="radiogroup" aria-label="Catalogue layout">
            {(["clusters", "matrix"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={`rounded-[3px] border px-2.5 py-[3px] text-[13px] whitespace-nowrap ${
                  view === v ? "border-select bg-select text-on-select" : "border-rule-2 text-ink hover:border-ink-2"
                }`}
              >
                {VIEW_LABELS[v]}
              </button>
            ))}
          </div>
        )}
        {/* The map draws no attack path; "By stage" numbers the rail's. */}
        {tab === "catalogue" && view === "matrix" && <PathCaption />}
      </div>
      {tab === "catalogue" && (
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <Legend paths={view !== "clusters"} />
          </div>
          {view === "clusters" && <MapZoom />}
        </div>
      )}
    </div>
  );
}
