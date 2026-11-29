import { create } from "zustand";

/** Which screen the main area shows. */
export type MainTab = "catalogue" | "approaches" | "race";
/** The catalogue's two layouts: "clusters" is the map (the default view),
 * "matrix" the stage matrix, shown as "By stage". The UI store is not
 * persisted and share links don't carry it, so everyone lands on the map;
 * `?view=stage` opens the other one (see `applyUrlParams` in App.tsx). */
export type CatalogueView = "matrix" | "clusters";
export const VIEW_LABELS: Readonly<Record<CatalogueView, string>> = { clusters: "Map", matrix: "By stage" };

/** The bottom panel's two tabs, under the catalogue (as in v1). */
export type BottomPanel = "timeline" | "parameters";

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
  /** The block whose detail drawer is open. */
  detailId: string | null;
  /** The Advanced settings drawer. */
  paramsOpen: boolean;
  /** The bottom panel's open tab, or null when it is closed. */
  panel: BottomPanel | null;
  /** The rail's "More" fold. */
  moreOpen: boolean;
  /** The legend's full key. */
  keyOpen: boolean;
  /** Draw every approach's path, not only the leading ones. */
  showAllApproaches: boolean;
  /** Blocks to ring in the catalogue (a hovered or clicked "next defense"). */
  highlightIds: string[];
  /** Pin one approach's path (a story beat or a click in the rail). */
  focusApproach: string | null;
  lastChange: BlockChange | null;

  setTab: (tab: MainTab) => void;
  setCatalogueView: (view: CatalogueView) => void;
  openDetail: (id: string | null) => void;
  setParamsOpen: (open: boolean) => void;
  setPanel: (panel: BottomPanel | null) => void;
  /** Open the panel on `panel`, or close it if that tab is already open. */
  togglePanel: (panel: BottomPanel) => void;
  setMoreOpen: (open: boolean) => void;
  setKeyOpen: (open: boolean) => void;
  toggleAllApproaches: () => void;
  setHighlight: (ids: string[]) => void;
  setFocusApproach: (id: string | null) => void;
  noteChange: (blockId: string, chip: string | null) => void;
}

export const useUiStore = create<UiStore>((set) => ({
  tab: "catalogue",
  catalogueView: "clusters",
  detailId: null,
  paramsOpen: false,
  panel: null,
  moreOpen: readMoreOpen(),
  keyOpen: false,
  showAllApproaches: false,
  highlightIds: [],
  focusApproach: null,
  lastChange: null,

  setTab: (tab) => set({ tab }),
  setCatalogueView: (catalogueView) => set({ catalogueView, tab: "catalogue" }),
  openDetail: (detailId) => set(detailId ? { detailId, paramsOpen: false } : { detailId }),
  setParamsOpen: (paramsOpen) => set(paramsOpen ? { paramsOpen, detailId: null } : { paramsOpen }),
  setPanel: (panel) => set({ panel }),
  togglePanel: (panel) => set((s) => ({ panel: s.panel === panel ? null : panel })),
  setMoreOpen: (moreOpen) => {
    writeMoreOpen(moreOpen);
    set({ moreOpen });
  },
  setKeyOpen: (keyOpen) => set({ keyOpen }),
  toggleAllApproaches: () => set((s) => ({ showAllApproaches: !s.showAllApproaches })),
  setHighlight: (highlightIds) => set({ highlightIds }),
  setFocusApproach: (focusApproach) => set({ focusApproach }),
  noteChange: (blockId, chip) =>
    set((s) => ({ lastChange: { blockId, chip, seq: (s.lastChange?.seq ?? 0) + 1 } })),
}));
