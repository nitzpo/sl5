import { useCallback, useEffect, useState } from "react";
import { useSimulationStore } from "./store/simulation";
import { loadFromUrlHashLive, clearUrlHash } from "./store/persistence";
import { introSeen, opensPastIntro } from "./store/intro-seen";
import { useUiStore } from "./store/ui";
import { parseUrlState } from "./store/url-params";
import { TIMELINE_END, TIMELINE_START } from "./utils/timeline";
import { Header } from "./components/layout/Header";
import { RailSummary } from "./components/layout/RailSummary";
import { usePresentKeys, usePresentScale } from "./components/layout/use-present-mode";
import { SharedBanner } from "./components/layout/SharedBanner";
import { ViewBar } from "./components/layout/ViewBar";
import { AboutOverlay } from "./components/overlays/AboutOverlay";
import { IntroOverlay } from "./components/overlays/IntroOverlay";
import { StageMatrix } from "./components/catalogue/StageMatrix";
import { ClusterMap } from "./components/catalogue/ClusterMap";
import { MapStatus } from "./components/catalogue/MapStatus";
import { ApproachLanes } from "./components/approaches/ApproachLanes";
import { RaceView } from "./components/race/RaceView";
import { VerdictRail } from "./components/rail/VerdictRail";
import { BlockPanel } from "./components/detail/BlockPanel";
import { ParametersDrawer } from "./components/params/ParametersDrawer";
import { BottomDock } from "./components/dock/BottomDock";
import { SCRIPTS } from "./timelapse/scripts";
import { usePlaybackStore } from "./timelapse/playback-store";
import { usePlaybackLoop } from "./timelapse/use-playback-loop";
import { warmStoryPlans, whenIdle } from "./timelapse/warm-plans";
import type { Block } from "./engine/types";

const BLOCK_FILES = [
  "blocks-network.json",
  "blocks-machine.json",
  "blocks-physical.json",
  "blocks-personnel.json",
  "blocks-supply-chain.json",
  "blocks-ai-specific.json",
];

/** A story beat can point at a block, a scenario or an approach; show it in
 * the catalogue while the beat is on screen. */
function useStoryHighlights() {
  useEffect(
    () =>
      usePlaybackStore.subscribe(
        (s) => [s.state, s.currentAnnotation] as const,
        ([state, message]) => {
          const ui = useUiStore.getState();
          if (state === "idle") {
            ui.setFocusApproach(null);
            ui.setHighlight([]);
            return;
          }
          const script = usePlaybackStore.getState().activeScript;
          const beat = script?.annotations?.find((a) => a.message === message);
          const h = beat?.highlight;
          // A beat's pin lasts while its words are on screen: the next beat
          // pins its own path, or none, so the rail never names a path the
          // words on the strip have moved past.
          if (h?.type === "block") {
            ui.setFocusApproach(null);
            ui.setHighlight([h.id]);
          } else if (h?.type === "chain") {
            const scenario = useSimulationStore.getState().threatModel.scenarios.find((s) => s.id === h.id);
            ui.setFocusApproach(scenario?.approach ?? null);
            ui.setHighlight([]);
          } else if (h?.type === "approach") {
            ui.setFocusApproach(h.id);
            ui.setHighlight([]);
          } else {
            ui.setFocusApproach(null);
            ui.setHighlight([]);
          }
        },
        { equalityFn: (a, b) => a[0] === b[0] && a[1] === b[1] }
      ),
    []
  );
}

function MainView() {
  const tab = useUiStore((s) => s.tab);
  const view = useUiStore((s) => s.catalogueView);
  if (tab === "approaches") return <ApproachLanes />;
  if (tab === "race") return <RaceView />;
  return view === "clusters" ? <ClusterMap /> : <StageMatrix />;
}

function App() {
  const loadData = useSimulationStore((s) => s.loadData);
  const dataLoaded = useSimulationStore((s) => s.dataLoaded);
  const [showIntro, setShowIntro] = useState(() => !introSeen() && !opensPastIntro(window.location));
  const [showAbout, setShowAbout] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const tab = useUiStore((s) => s.tab);
  const view = useUiStore((s) => s.catalogueView);
  const present = useUiStore((s) => s.present);
  const railOpen = useUiStore((s) => s.railOpen);
  const scale = usePresentScale();

  usePlaybackLoop();
  useStoryHighlights();
  usePresentKeys();

  useEffect(() => {
    async function load() {
      const fetchJson = async (file: string) => {
        const resp = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
        if (!resp.ok) throw new Error(`${file}: HTTP ${resp.status}`);
        return resp.json();
      };
      const [vectors, approaches, scenarios, worldState, ...blockArrays] = await Promise.all([
        fetchJson("vectors.json"),
        fetchJson("approaches.json"),
        fetchJson("scenarios.json"),
        fetchJson("world-state.json"),
        ...BLOCK_FILES.map(fetchJson),
      ]);
      const blocks: Block[] = blockArrays.flat();
      loadData(blocks, { vectors, approaches, scenarios }, worldState?.oc_definitions ?? []);
    }
    load().catch((err: unknown) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [loadData, loadAttempt]);

  // Plan the threat-ordered stories while the browser is idle (D34), so the
  // race, the timeline's story lines and a story's start find them planned.
  useEffect(() => {
    if (!dataLoaded) return;
    return whenIdle(() => {
      const sim = useSimulationStore.getState();
      warmStoryPlans({
        blocks: sim.blocks,
        model: sim.threatModel,
        sliders: sim.sliders,
        modelServedExternally: sim.modelServedExternally,
        servingTrigger: sim.servingTrigger,
      });
    });
  }, [dataLoaded]);

  // State in the query string (`store/url-params.ts`): `?story=<id>` is the
  // introduction's "Watch the 1-min story" hand-off; `view`, `panel`, `more`
  // `path` and `at` open a given screen, for links and the talk deck's screenshots.
  // Waits for dataLoaded because startScript writes block states, then strips
  // the params so a reload (or a Share link built afterwards) doesn't reapply
  // them.
  useEffect(() => {
    if (!dataLoaded) return;
    const { state: url, rest } = parseUrlState(window.location.search);
    if (rest !== window.location.search) {
      history.replaceState(null, "", window.location.pathname + rest + window.location.hash);
    }
    const ui = useUiStore.getState();
    // First: presenting resets the view and the panel, which the other
    // params may then set.
    if (url.present) ui.setPresent(true);
    if (url.view) ui.setCatalogueView(url.view);
    if (url.more !== undefined) ui.setMoreOpen(url.more);
    if (url.path !== undefined) ui.setShowPath(url.path);
    const script = url.story ? SCRIPTS.find((s) => s.id === url.story) : undefined;
    if (script) {
      const playback = usePlaybackStore.getState();
      playback.startScript(script);
      if (url.at !== undefined) {
        const start = script.startYear ?? TIMELINE_START;
        const end = script.endYear ?? TIMELINE_END;
        playback.pause();
        playback.setPlaybackT(Math.max(0, Math.min(end - start, url.at - start)));
      }
    }
    if (url.panel) useUiStore.getState().setPanel(url.panel);
  }, [dataLoaded]);

  // A share link pasted into this tab.
  const applyHash = useCallback(() => {
    const parsed = loadFromUrlHashLive();
    if (!parsed) return;
    clearUrlHash();
    useSimulationStore.getState().openShared(parsed.state, parsed.name);
  }, []);
  useEffect(() => {
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [applyHash]);

  if (loadError) {
    return (
      <div className="sl5 flex h-screen flex-col items-center justify-center gap-3 bg-paper font-archivo text-ink">
        <span className="text-[16px] font-semibold">The model's data didn't load.</span>
        <span className="font-plex text-[12px] text-ink-2">{loadError}</span>
        <button
          type="button"
          onClick={() => {
            setLoadError(null);
            setLoadAttempt((n) => n + 1);
          }}
          className="rounded-[3px] border border-rule-2 px-4 py-1.5 text-[14px] font-medium hover:border-ink-2"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!dataLoaded) {
    return (
      <div className="sl5 flex h-screen items-center justify-center bg-paper font-archivo text-[14px] text-ink-2">
        Loading the catalogue…
      </div>
    );
  }

  // Narrow viewports never get here: `Root` renders `DesktopGate` instead.
  const fill = tab === "catalogue" && view === "clusters";
  // Present mode zooms the whole app (`use-present-mode.ts`); the root is
  // sized so that, zoomed, it is exactly the window.
  const zoomed = scale !== 1 ? { zoom: scale, height: `calc(100vh / ${scale})` } : undefined;
  // Below 1200px the rail folds into the summary bar and the map takes the
  // width, unless the reader opens it; present mode always shows its level.
  const railFolded = !present && !railOpen;
  return (
    <div className="sl5 flex h-screen flex-col bg-paper font-archivo text-ink" style={zoomed} data-present={present ? "" : undefined}>
      <Header onShowHelp={() => setShowAbout(true)} />
      <SharedBanner />
      {!present && (
        <div className="min-[1200px]:hidden">
          <RailSummary />
        </div>
      )}
      {showIntro && <IntroOverlay onClose={() => setShowIntro(false)} />}
      {showAbout && <AboutOverlay onClose={() => setShowAbout(false)} />}
      <div className="relative flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col px-4 min-[1200px]:px-6">
          {!present && <ViewBar />}
          {/* The map region: the main view and, when a block is selected, its
              details panel beside it, between the map and the rail (at the
              region's right edge while the rail is folded). The panel never
              covers the map: the map's area narrows and the map re-fits. */}
          <div className={`flex min-h-0 flex-1 ${present ? "pt-2" : ""}`} data-testid="map-region">
            {/* The main view, and under the Map and By stage the status line
                naming the block under the pointer, in its own reserved row. */}
            <div id="main-view" role="tabpanel" className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className={`min-h-0 flex-1 ${fill ? "overflow-hidden" : "overflow-auto"}`} data-testid="main-view-area">
                <MainView />
              </div>
              {tab === "catalogue" && <MapStatus />}
            </div>
            <BlockPanel />
          </div>
          <BottomDock />
        </main>
        <aside
          id="verdict-rail"
          className={`w-[340px] shrink-0 overflow-y-auto border-l border-rule px-5 min-[1200px]:w-[392px] min-[1200px]:px-6 ${railFolded ? "max-[1199px]:hidden" : ""}`}
          aria-label="Verdict"
        >
          <VerdictRail present={present} />
        </aside>
        <ParametersDrawer />
      </div>
    </div>
  );
}

export default App;
