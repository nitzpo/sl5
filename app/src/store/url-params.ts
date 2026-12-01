import type { BottomPanel, CatalogueView } from "./ui";

/**
 * Query parameters that open the app in a given state, for links and for the
 * talk deck's screenshots. Each is read once on load and stripped, like
 * `?story=`, so a reload or a Share link built afterwards doesn't reapply it.
 *
 *   ?view=map | stage                the catalogue's layout (default: map)
 *   ?panel=timeline | parameters | help   the bottom panel open on that tab
 *                                    (help: "What would help")
 *   ?more=1                          the rail's "More" fold open
 *   ?path=1                          the easiest attack path drawn on the map
 *   ?story=<id>                      start a story (e.g. proactive-program)
 *   ?story=<id>&at=<year>            ...paused at that year (e.g. 2030, 2029.5)
 *   ?present=1                       present mode: large type, the map, the
 *                                    level and the timeline (for the talk)
 *
 * Unknown values are ignored. `at` only means something with `story`.
 */
export interface UrlState {
  view?: CatalogueView;
  panel?: BottomPanel;
  more?: boolean;
  path?: boolean;
  story?: string;
  at?: number;
  present?: boolean;
}

export const URL_STATE_KEYS = ["view", "panel", "more", "path", "story", "at", "present"] as const;

export function parseUrlState(search: string): { state: UrlState; rest: string } {
  const params = new URLSearchParams(search);
  const state: UrlState = {};
  const view = params.get("view");
  if (view === "map") state.view = "clusters";
  if (view === "stage") state.view = "matrix";
  const panel = params.get("panel");
  if (panel === "timeline" || panel === "parameters" || panel === "help") state.panel = panel;
  const more = params.get("more");
  if (more !== null) state.more = more === "1" || more === "true";
  const path = params.get("path");
  if (path !== null) state.path = path === "1" || path === "true";
  const story = params.get("story");
  if (story) state.story = story;
  const at = Number(params.get("at"));
  if (params.get("at") !== null && Number.isFinite(at)) state.at = at;
  const present = params.get("present");
  if (present !== null) state.present = present === "1" || present === "true" || present === "";
  for (const k of URL_STATE_KEYS) params.delete(k);
  const rest = params.toString();
  return { state, rest: rest ? `?${rest}` : "" };
}
