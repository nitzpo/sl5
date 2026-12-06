import { create } from "zustand";
import type { LeverId } from "../model/what-would-help";

/** Which screen the main area shows. */
export type MainTab = "catalogue" | "approaches" | "race";
/** The catalogue's two layouts: "clusters" is the map (the default view),
 * "matrix" the stage matrix, shown as "By stage". The UI store is not
 * persisted and share links don't carry it, so everyone lands on the map;
 * `?view=stage` opens the other one (see `applyUrlParams` in App.tsx). */
export type CatalogueView = "matrix" | "clusters";
export const VIEW_LABELS: Readonly<Record<CatalogueView, string>> = { clusters: "Map", matrix: "By stage" };

/** The map's zoom steps (1 = fit its area, or its smallest readable size). */
export const MAP_ZOOM_MIN = 1;
export const MAP_ZOOM_MAX = 3;
/** One press of − or +. */
export const MAP_ZOOM_STEP = 1.25;

/** The bottom panel's tabs, under the catalogue (as in v1): the timeline,
 * the settings, and what each setting at its best would do. */
export type BottomPanel = "timeline" | "parameters" | "help";

/** A lever of "What would help" (`model/what-would-help.ts`). */
export type GhostLever = LeverId;

/** The rail's "More" fold, remembered per viewer (this browser only). */
export const RAIL_MORE_KEY = "sl5v2-rail-more";

function readMoreOpen(): boolean {
  try {
    return localStorage.getItem(RAIL_MORE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMoreOpen(open: boolean): void {
  try {
    localStorage.setItem(RAIL_MORE_KEY, open ? "1" : "0");
  } catch {
    /* private mode or blocked storage: the fold just isn't remembered */
  }
}

export interface BlockChange {
  blockId: string;
  /** Increments on every change, so the same block clicked twice re-animates. */
  seq: number;
  /** "−1 band" style chip when the click moved a tier's band word. */
  chip: string | null;
}

interface UiStore {
  tab: MainTab;
  catalogueView: CatalogueView;
  /** The block whose details panel is open, docked between the map and the
   * rail (a click on a block, or Enter). One block at a time. */
  detailId: string | null;
  /** The Advanced settings drawer. */
  paramsOpen: boolean;
  /** The bottom panel's open tab, or null when it is closed. */
  panel: BottomPanel | null;
  /** The rail's "More" fold. */
  moreOpen: boolean;
  /** The legend's full key. */
  keyOpen: boolean;
  /** The map's zoom, 1 (fits its area, or its smallest readable size) to 3. */
  mapZoom: number;
  /** Blocks to ring in the catalogue (a hovered or clicked "next defense"). */
  highlightIds: string[];
  /** The lever hovered in "What would help": the timeline draws its "with
   * this lever" line from it (`selectGhostLever`; the line's samples are
   * `useLeverGhost` in store/levers.ts). */
  ghostLever: GhostLever | null;
  /** Pin one approach's path (a story beat or a click in the rail). */
  focusApproach: string | null;
  /** The easiest attack path, drawn on the Map and By stage for the header's
   * tier. Off by default; `?path=1` turns it on. A pinned approach
   * (`focusApproach`) shows too. */
  showPath: boolean;
  lastChange: BlockChange | null;
  /** Present mode, for a talk: large type, the map, the level and the
   * timeline only (`?present=1`, or the header's Present). */
  present: boolean;
  /** Below 1200px the rail folds into a summary bar over the map; this opens
   * the full rail beside it. */
  railOpen: boolean;
  /** The block under the pointer, on the Map or By stage: the status line at
   * the bottom of the map area names it (`pointAt` sets it). */
  hoverId: string | null;
  /** The block with the keyboard focus: the status line names it too while
   * the pointer is on no block. */
  focusedId: string | null;

  setTab: (tab: MainTab) => void;
  setCatalogueView: (view: CatalogueView) => void;
  openDetail: (id: string | null) => void;
  setParamsOpen: (open: boolean) => void;
  setPanel: (panel: BottomPanel | null) => void;
  /** Open the panel on `panel`, or close it if that tab is already open. */
  togglePanel: (panel: BottomPanel) => void;
  setMoreOpen: (open: boolean) => void;
  setKeyOpen: (open: boolean) => void;
  setMapZoom: (zoom: number) => void;
  setHighlight: (ids: string[]) => void;
  setGhostLever: (lever: GhostLever | null) => void;
  setFocusApproach: (id: string | null) => void;
  setShowPath: (on: boolean) => void;
  noteChange: (blockId: string, chip: string | null) => void;
  setPresent: (present: boolean) => void;
  setRailOpen: (open: boolean) => void;
  setFocusedId: (id: string | null) => void;
}

export const useUiStore = create<UiStore>((set) => ({
  tab: "catalogue",
  catalogueView: "clusters",
  detailId: null,
  paramsOpen: false,
  panel: null,
  moreOpen: readMoreOpen(),
  keyOpen: false,
  mapZoom: MAP_ZOOM_MIN,
  highlightIds: [],
  ghostLever: null,
  focusApproach: null,
  showPath: false,
  lastChange: null,
  present: false,
  railOpen: false,
  hoverId: null,
  focusedId: null,

  // A block under the pointer in the old view leaves no pointer-leave behind.
  setTab: (tab) => set({ tab, hoverId: null, focusedId: null }),
  setCatalogueView: (catalogueView) => set({ catalogueView, tab: "catalogue", hoverId: null, focusedId: null }),
  // The details panel and the Advanced settings drawer take turns.
  openDetail: (detailId) => set(detailId ? { detailId, paramsOpen: false } : { detailId }),
  setParamsOpen: (paramsOpen) => set(paramsOpen ? { paramsOpen, detailId: null } : { paramsOpen }),
  setPanel: (panel) => set({ panel }),
  togglePanel: (panel) => set((s) => ({ panel: s.panel === panel ? null : panel })),
  setMoreOpen: (moreOpen) => {
    writeMoreOpen(moreOpen);
    set({ moreOpen });
  },
  setKeyOpen: (keyOpen) => set({ keyOpen }),
  setMapZoom: (zoom) => set({ mapZoom: Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, zoom < MAP_ZOOM_MIN + 0.02 ? MAP_ZOOM_MIN : zoom)) }),
  setHighlight: (highlightIds) => set({ highlightIds }),
  setGhostLever: (ghostLever) => set({ ghostLever }),
  setFocusApproach: (focusApproach) => set({ focusApproach }),
  setShowPath: (showPath) => set({ showPath }),
  noteChange: (blockId, chip) =>
    set((s) => ({ lastChange: { blockId, chip, seq: (s.lastChange?.seq ?? 0) + 1 } })),
  // Presenting shows the map (not By stage or the other screens) with the
  // bottom panel closed, so the strip and the map have the screen; the
  // drawer and a block's details panel close.
  setPresent: (present) =>
    set(
      present
        ? { present, tab: "catalogue", catalogueView: "clusters", panel: null, detailId: null, paramsOpen: false }
        : { present }
    ),
  setRailOpen: (railOpen) => set({ railOpen }),
  setFocusedId: (focusedId) => set({ focusedId }),
}));

/** How long the status line keeps naming a block after the pointer leaves
 * it, so moving from one hexagon to the next doesn't flash the hint. */
export const HOVER_LINGER_MS = 120;
let hoverClear: ReturnType<typeof setTimeout> | undefined;

/** The pointer entered a block (its id) or left one (null): the status line
 * names it at once, and lets go a beat after it leaves. */
export function pointAt(id: string | null): void {
  clearTimeout(hoverClear);
  if (id) useUiStore.setState({ hoverId: id });
  else hoverClear = setTimeout(() => useUiStore.setState({ hoverId: null }), HOVER_LINGER_MS);
}

/** The lever hovered in "What would help", or null: what the timeline reads
 * to draw its "with this lever" line (`useUiStore(selectGhostLever)`). */
export const selectGhostLever = (s: { ghostLever: GhostLever | null }): GhostLever | null => s.ghostLever;
