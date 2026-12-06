---
name: run-sl5-app
description: Build, run, test, and drive the SL5 explorable web app (v2). Use when asked to start or run the app or its dev server, take a screenshot of the catalogue/UI, verify a change in the real browser, drive the intro page, run the engine directly, or run the lint/test/build checks.
---

Vite + React + TypeScript explorable, served under the **`/sl5/` base path**, plus a
second entry point at `/sl5/intro/`. This is v2; the Pages deploy builds it with
`--base /sl5/v2/` next to the frozen v1 at `/sl5/v1/` (see `../site/README.md`). Two
ways in, depending on what you touched:

- **UI / layout / rendering change** → start the dev server, then drive real headless
  Chromium with **`.claude/skills/run-sl5-app/driver.mjs`** (this directory). It asserts
  invariants and writes screenshots.
- **Engine change** (`src/engine/**` — pure functions over JSON) → skip the browser
  entirely and run a TypeScript probe with **`node scripts/run-ts.mjs`** (Vite's own
  module runner; `npx tsx` may be blocked). Most engine PRs need only this.

All paths below are relative to `app/` (the unit). Node 20 / npm 10 verified.

## Prerequisites

Only needed for the browser driver — `npm test`, `lint`, and `build` need none of this.

```bash
sudo apt-get update
sudo apt-get install -y libnspr4 libnss3 libasound2t64
```

That is the **complete** set `chrome-headless-shell` was missing here — it does *not*
need libatk / libatk-bridge / libcups, which the full `npx playwright install-deps`
would drag in. Install those three and stop.

Playwright is deliberately **not** a project dependency (a ~100MB browser download that
every `npm install` and the Pages deploy would otherwise pay for). Some containers already
have one: `node -e "console.log(require.resolve('playwright'))"` (e.g. `/opt/node-tools`).
Otherwise install it once to a scratch dir and point the driver at it. **Versions are
pinned** — these are the ones this skill was verified against, and an unpinned
`npm i playwright` will drift:

```bash
mkdir -p /tmp/pw && cd /tmp/pw && npm init -y && npm i playwright@1.62.0
npx playwright@1.62.0 install chromium   # downloads chrome-headless-shell
```

## Setup

```bash
npm install
```

## Run (agent path)

Start the dev server, wait for the port, then drive it. **Poll — don't `sleep`**; a cold
Vite start takes a few seconds.

```bash
npm run dev > /tmp/sl5-dev.log 2>&1 &
timeout 40 bash -c 'until curl -sf http://localhost:5173/sl5/ >/dev/null; do sleep 1; done'

PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/run-sl5-app/driver.mjs all
```

Stop it with `lsof -ti:5173 -sTCP:LISTEN | xargs -r kill` (`$!` is only the npm wrapper —
npm doesn't forward SIGTERM to vite, so kill the port's listener).

Flows — pass one, or `all`:

| flow | what it asserts |
|---|---|
| `smoke` | app loads past the first-run modal and **opens on the map**; every block of the catalogue renders once (counted from `public/data`: 66 today); the rail states a level and band words; the tier ladder is OC1–OC5 only; the rail shows its three answers with the rest folded under **More**: the level as one bar from SLn to SLn+1 (no squares), "Spent $X of $Y" under it, the Last change line inviting a first click, What's next under the first tier that still gets through (its way in, what helps most, the cost together), and no scoring-method switch; opening More shows the rogue-AI meter (the own model, outside the SL) with its band and "overall this year" and the served-publicly note; **no `%` anywhere on screen** (text, titles, aria labels; quoted research prose excepted); **nothing under 12px** (the map's block names: 10px), also at 1440×900; no console errors |
| `views` | the Map renders every block, in rows by stage (its six stage words in the margin), with no attack path until asked; By stage renders every block, and with the path toggle on highlights the easiest path's blocks (rings, no numbers, no lines) while the rail names the same path for the header's tier; the views read **Map \| By stage \| More views**, and Approaches and Race open from More views and lay out (lane/bar counts), Approaches saying which measure each word is (this way alone vs the tier, all ways together); nothing under 12px on the race; setting "leaves the public API" to a year in the Parameters panel marks the event on both race charts and on the timeline chart; the timeline chart says "SL5 possible from … if everything starts now, with government help" (or "not possible by 2035", with the same assumption); the header has no AI histogram |
| `interact` | on the map: no native title and no ⋯ on the blocks; with no block pointed at, the **status line** under the map says how to use one; resting on a block names it there (name, what it is, cost, state), a fixed line under the map and above the timeline strip, and **nothing floats over the map**; a click opens the block's **details panel** and spends nothing (cost, lead time, state, counters, requires, enhances), docked between the map and the rail over no hexagon, the block ringed with its relation lines drawn; its Fund one step / Step back move the state; Escape closes it and the focus is back on the block, which the status line then names; right-click funds one step (v1) and the rail's Last change line says it in words with the money; another block switches the panel, Close closes it, Enter opens it; a fund that moves nothing says why (from the engine's paths) and leaves a "No change" chip; a fund that helps says how the level moved and the bar grows; What's next marks its blocks on the map; choosing another adversary is reported; resting on a block draws the paths through it; the path toggle draws rings on the path's blocks and one line, with no numbers; the panel's folds (what it is in full, state, cost, counters, where it works, where labs are today, …) all start folded, a Shift-click selects no text and leaves the rail's level in view, opening a fold shows its words (the whole description; who deploys the block, in words), and the folds opened stay open on the next block; the header's Parameters opens the bottom panel with AI pace, government and vendor cooperation, organisational change, new security money and serving (trigger: never), each with its description printed under it, the map still on screen; the What would help tab shows the five levers in words, with nothing under 12px; its "Advanced settings…" opens the drawer with the scoring method, strictness, "How likely is your model misaligned?" and the build pace (three-quarters toward slow), and the other method's level (moved off the rail); switching the scoring method to control coverage and back flips the rail |
| `story` | the bottom bar's **▶ Play a story** lists the stories; **Stories ▾** → Proactive Program plays with the transport and the story's box in the rail; it plays **on the timeline strip** under the map, its words on the strip, and the panel stays closed; nothing under 12px while it plays (the map's names: 10px); clicking the strip opens the full chart with the story's beats; stories run 2026 → 2035 and the end shows a takeaway (with Replay) on the strip; Proactive ends 2035 at SL3 and, stepped back to 2030, is SL2; the Crash Program ends at SL4 and is SL3 in 2030 (SL4 from Apr 2033); stopping restores the reader's year; a beat that pins a path (Budget-Constrained at 2028.5: the served model) draws it on the map, with its words on the strip, and the rail calls it "The story's path"; a fresh visitor's "Watch the 1-min story" plays the Proactive Program at once (no list); a shared `#state=` link skips the first-run box and shows its banner |
| `fit` | at 1000×750 (a small laptop window), 1280×720 (a projector), 1440×900 and 1920×1080, with the panel closed, the attack path shown (`?path=1`: its rings and line drawn), a story paused on the strip (`?story=proactive-program&at=2030`), the Timeline tab open, the Parameters tab open and the What would help tab open (`?panel=help`): **below 1200px the rail is a summary bar** over the map (level, the ladder in one line, "Spent $X of $Y", and the last change) and "Show the rail" opens it, at 1200px and up the rail is beside the map; the header keeps "Explorable", "Adversary" and the tier's name and fits, with the selected tier in ink, not red; the timeline strip is on screen, **folded to one line on a window 820px tall or less** (drawn in full above that); with the panel closed **every hexagon is on screen without scrolling**; **every hexagon shows its name at 10px or more**; the map either fits its area or scrolls (drag to pan, −/Fit/+ zoom), never hiding a block; no two controls in the bottom bar overlap, leave it or are cut off; the story's words and the Timeline tab's line are not cut off; nothing else under 12px; after a fund (panel closed), the level, the money and the last change are in view (in the rail, or in the summary bar while the rail is folded), and the chip at the block reads at 12px; the status line is under the map, on no hexagon; **with a block's details panel open** (the rail folded and open below 1200px) the panel docks between the map and the rail (at the map region's right edge while the rail is folded), the map re-fits beside it, **no hexagon's box overlaps the panel or the status line**, **every hexagon is in view or reachable by the map's scroll at its fitted size**, the selected one in view, and nothing is under 12px; the same in By stage (tiles, the matrix scrolling sideways); zoom in grows the map and Fit returns; the wheel zooms around the cursor (and is left alone when the map cannot zoom out further); dragging the map selects no text |
| `present` | at 1920×1080, `?present=1` skips the first-run box, zooms the app to 1.35 and exactly fills the window; only the map, the level with who gets through, and the strip (no views, no More); the map carries its own −/Fit/+ in a corner, on no hexagon, and + grows it and Fit returns; names and the 12px floor hold before the zoom; under the zoom the wheel zooms the map around the cursor and a drag pans it at the pointer's pace; Space starts the Proactive Program and pauses it, → steps it, its words are on the strip; Esc leaves; a block's details panel docks between the map and the rail with the same checks as `fit` (no hexagon under it or the status line, every hexagon in view or reachable), the map's −/Fit/+ clear of it, and Escape closes the panel before it leaves present mode; the same panel checks at 1280×720 (a projector, no zoom) |
| `dark` | `prefers-color-scheme: dark` paints the dark grey ground, the details panel too (screenshots: the map, the path, the panel, By stage) |
| `gate` | below 768px the gate replaces the app (no catalogue mounts), and tracks a live resize both ways |
| `intro` | `/sl5/intro/` renders in the calm look (sentence-case labels, hairline rules, the app's paper, and its dark grey in dark mode); the last slide describes today's screen; `#the-oc-ladder` deep-links to its slide (title and position read from `src/intro/slides/index.ts`), readable at 390px |
| `all` | all of the above (~285 checks, ~75s) |

Flags: `--url=http://localhost:4173` (works against `npm run preview` too),
`--out=<dir>` (default `/tmp/sl5-shots`), `--headed`.

Screenshots → `<out>/*.png`: `smoke`, `view-{map,stage,approaches,race,race-serving,timeline-serving}`,
`path`, `panel` (the details panel, two folds open), `parameters-panel`, `what-would-help`, `parameters` (Advanced settings), `story-{playing,end,path}`,
`fit-{panel,path,story,timeline,parameters,help,details}-{1000×750,1280×720,1440×900,1920×1080}` (`panel` there is the
bottom panel closed; `details` the details panel open), `present{,-story,-panel,-panel-1280×720}`,
`dark-{map,path,panel,stage}`, `gate`, `intro{,-ready-dark,-deeplink,-phone}`. Exit code is nonzero if any
check fails. **Open the screenshots** — a blank frame passes no check but means the
launch failed.

The dev server reloads the page when a source file changes; a flow started right after
an edit can catch that reload and time out on its first click. Run it again, or run
against `npm run build && npm run preview` (`--url=http://localhost:4173`).

### Opening a given screen (links, the talk deck's screenshots)

Query parameters set the state on load and are then stripped from the address bar
(`src/store/url-params.ts`), so a reload or a Share link built afterwards doesn't
reapply them:

| param | opens |
|---|---|
| `?view=map` / `?view=stage` | the catalogue as the Map (default) or By stage (the stage matrix) |
| `?path=1` | the easiest attack path for the header's tier drawn on the Map and By stage (off by default; the "Show the easiest attack path" toggle) |
| `?panel=timeline` / `?panel=parameters` / `?panel=help` | the bottom panel on that tab (`help`: What would help) |
| `?more=1` | the rail's "More" fold (it is remembered per browser otherwise) |
| `?story=<id>` | a story, playing (`proactive-program`, `crash-program`, `reactive-ciso`, `budget-constrained`, `do-nothing`) |
| `?story=<id>&at=<year>` | that story, paused at the year (`2030`, `2029.5`), on the timeline strip; add `&panel=timeline` for the full chart |
| `?present=1` | present mode (the header's Present): the app zoomed up to 1.35 at 1920px wide, the map, the level and who gets through, the timeline strip; ← → step a story (or the year), Space plays and pauses (starting the Proactive Program), Esc leaves |

They combine, e.g. `/sl5/?story=proactive-program&at=2030&view=stage&more=1`, `/sl5/?path=1`,
or `/sl5/?present=1&story=proactive-program&at=2029.5` for the talk. A fresh browser shows
the first-run modal over any of them except `?present=1` (and a shared `#state=` link):
set `localStorage.sl5v2_intro_seen` first (Playwright: `context.addInitScript`) or click
"Explore freely".

Below 1200px wide the rail folds into a summary bar over the map ("Show the rail" opens
it). The timeline is always on screen under the map as a short strip (your level
2026–2035, the stories as faint lines, the threat front, the off-API marker and "SL5
possible from …", the Crash Program's first held SL5 year in your world); a story plays
on it with its words, and clicking it opens the full Timeline tab. On a window 820px tall
or less (`components/layout/use-short-window.ts`) the strip folds to one line (your level
in words, or the story's words) so the map keeps every row of hexagons; its "Show the
timeline ▴" opens the Timeline tab. Present mode keeps the full strip and puts −/Fit/+ on
the map, since it hides the view bar.

After a visible UI change, also refresh the version picker's v2 thumbnail from the repo
root: `PLAYWRIGHT_DIR=/tmp/pw node site/capture-thumbnails.mjs --only v2` (it builds v2,
serves it on a free port, dismisses the first-run modal and writes
`site/thumbs/v2.webp`; see `site/README.md`). The root README's `assets/screenshot.png`
is the same main screen at 1600×1000, device scale factor 1, saved as PNG.

### Why the driver exists

The unit tests render components in jsdom, which has no layout. The map (clusters in rows
by stage, `model/cluster-layout.ts`) scales to fit
its area and chooses what to label from that scale (`labelMode` in
`components/catalogue/ClusterMap.tsx`: names and ids, names only, or short one-line
names, and below that it scrolls and zooms), the timeline chart is drawn at
its measured width, and the 12px floor depends on both — all only observable in a real
browser. The `smoke` flow's `%` check is the browser-side half of
`tests/ui/catalogue.test.tsx`; the 12px floor has no jsdom half, so only the driver
checks it.

## Run: engine directly (no browser)

`node scripts/run-ts.mjs <file.ts>` runs a TypeScript file through Vite's module runner
(it calls an exported `main` if there is one). Write the probe **inside `app/`** so the
imports stay relative, read the JSON from `public/data` via `fs`, and delete it after:

```bash
cat > probe.ts <<'EOF'
import fs from "fs";
import path from "path";
import { scorePosture } from "./src/engine/posture.ts";
import { baselineStates } from "./src/engine/baseline.ts";
import { DEFAULT_SLIDERS } from "./src/engine/defaults.ts"; // the app's opening world, no store needed
import type { Block } from "./src/engine/types.ts";

const dir = path.join(import.meta.dirname, "public/data");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8"));
const blocks: Block[] = fs.readdirSync(dir).filter((f) => f.startsWith("blocks-")).flatMap(read);
const model = { vectors: read("vectors.json"), approaches: read("approaches.json"), scenarios: read("scenarios.json") };
const sliders = { ...DEFAULT_SLIDERS }; // $1B of new security money, 2026–2030; override any field
const s = scorePosture({ blocks, model, blockStates: baselineStates(blocks), year: 2026, sliders,
  adversaryOc: 4, modelServedExternally: true });
console.log("SL", s.sl.level, s.tiers.map((t) => t.band)); // SL 2, [usually fails, usually fails, usually succeeds, ...]
EOF
node scripts/run-ts.mjs probe.ts && rm probe.ts
```

## For the talk deck

The SL5Con deck (repo `nitzpo/sl5-talk`) bundles `src/engine` and `src/model/race.ts`
and reruns v2 in the browser on the room's votes. None of it pulls in the store, zustand
or React (`tests/engine/defaults.test.ts` walks the imports). Every override is optional
and defaults to the engine as shipped (`tests/engine/overrides.test.ts`). The ids it
relies on: stories `reactive-ciso`, `proactive-program`, `crash-program`; gaps `V-NET-1X`,
`V-PHYS-5`, `V-X-5`, `V-ML-5`, `V-SELF`, `V-SELF-7`. Don't rename them.

| API | one-line example |
|---|---|
| the default world, no store | `import { DEFAULT_SLIDERS } from "src/engine/defaults"` (or `src/engine`) |
| a story's level by half-year | `storySlOutcome({ blocks, model, storyId: "crash-program", world: { sliders: DEFAULT_SLIDERS }, overrides })` → `heldFrom[3\|4\|5]`, `firstReached`, `peakSl`, `peakYear`, `samples[]` |
| the rogue-AI meter per sample | `out.samples[i].rogueAi` → `{ p, overall, band }` (`p` if misaligned; `overall` = misalignment × p; outside the SL) |
| the serving trigger | `world: { sliders, servingTrigger: { kind: "year", year: 2028 } }` (or `overrides.servingTrigger`, which wins) |
| stacking constants | `overrides: { strongMultiplier: 0.2, ladder: [0.7, 0.85, 0.95] }` |
| detection weights | `overrides: { detectionBlocks: { "DET-01": 0.6 } }` (merged over DET-01 0.4, DEC-01 0.1) |
| lead times (months to deployed) | `overrides: { leadTimeMonths: { "PHY-01": 30, "SRV-01": 24 } }` (wins over `buildPace`) |
| capacity, absolute | `overrides: { waveCapacity: 8 }` (every planned story at 8) |
| capacity, scaled | `overrides: { waveCapacityScale: answer / 12 }` (Proactive 12×, Crash 24×, rounded, ≥ 1; `waveCapacity` wins if both are set) |
| structural exit p (Q15) | `overrides: { structuralExitP: { "V-X-1": 0.5, "V-X-3": 0.5, "V-X-4": 0.5 } }` (replaces the 1.0 placeholder; counters still apply) |
| a gap preset | `overrides: { linkOverrides: gapLinkOverrides({ "V-X-5": "open", "V-ML-5": "research" }) }` (`closed` / `research` / `open`) |
| which reading a gap moves | `GAP_METER["V-ML-5"]` → `"sl"`; `GAP_METER["V-SELF-7"]` → `"rogueAi"` |
| operator manipulation (poll row 4) | `gapLinkOverrides({ [OPERATOR_MANIPULATION_GAP]: "open" })` (V-SELF-7 on AI-10; read `rogueAi.overall`, never the SL; it binds from AC5, 2030) |
| a posture's rogue-AI meter | `scorePosture(input).rogueAi` → `{ p, overall, band, acBand, misalignment, path }` |
| the numbers the deck quotes | `npm run model-values` → `research/sl5con/model-values.json`, labelled with the engine commit; rerun after a recompute |

Timing (Node, `run-ts.mjs`, Dec 2026): the finale's 12 `storySlOutcome` calls (3 stories ×
4 override sets) take about 0.5–0.6 s in all, 35–90 ms each.

## Run (human path)

```bash
npm run dev                        # → http://localhost:5173/sl5/ and /sl5/intro/
npm run build && npm run preview   # → http://localhost:4173/sl5/ — production build
```

`preview` serves `dist/`, so **build first**. Without a build it still starts and prints a
URL — it just serves **404** on every path, which reads like a broken app rather than a
missing build.

Desktop-only by design; the app gates below 768px. Ctrl-C to stop. The first-run modal
remembers itself under `sl5v2_intro_seen`; saved state lives under `sl5v2-state` and
`sl5v2-scenarios` (v1, frozen at `/sl5/v1/`, keeps the unprefixed keys).

The headline level has a **scoring-mode** setting (`scoringMode`: `paths`, the default
attack-path analysis, or `coverage`, v1's control coverage), set at the top of Advanced
settings (with the other method's level under it); it is saved, travels in share links, and stories
pin `paths` while they play.

## Checks

```bash
npm run lint      # eslint — clean
npm test          # vitest — see the run for counts
npm run build     # tsc -b && vite build → dist/ (two pages)
```

**Timing.** The full suite is a few seconds of test execution plus jsdom setup.
`vite.config.ts` defaults to `environment: 'node'`; only the component test files opt into
jsdom via a `// @vitest-environment jsdom` docblock, so don't "optimize" that. Working only
on the engine? Scope it:

```bash
npx vitest run tests/engine tests/utils
```

## Gotchas

- **Always use the `/sl5/` path when polling for readiness.** `vite.config.ts` sets
  `base: '/sl5/'`. Bare `/` **302s** to `/sl5/`, so `curl -sf localhost:5173` *succeeds*
  without the app having rendered anything. Poll `localhost:5173/sl5/`. Same on preview.
- **Another dev server may own 5173** (a parallel session working on the intro, say).
  Run your own with `npx vite --port 5199 --strictPort` and pass `--url=http://localhost:5199`.
- **Set `PLAYWRIGHT_DIR`, not `NODE_PATH`.** Node ignores `NODE_PATH` for ESM `import`,
  so the driver resolves Playwright with `createRequire`. It tries `PLAYWRIGHT_DIR`, then
  the skill dir, then `process.cwd()`.
- **A click on a block opens its details panel; it does not fund it.** The panel
  (`[data-testid="block-panel"]`, `components/detail/BlockPanel.tsx`) docks between the map
  and the rail (at the map region's right edge while the rail is folded), never over the
  map: the map's area narrows and the map re-fits, so hexagons move when it opens or
  closes. Read positions after it is open. Right-click funds one step (as v1), and so does
  the panel's "Fund one step". A flow that used to click to advance a block must use one of
  those. Its folds ("What it is, in full", "Where labs are today", …) start folded; their
  text is in the DOM but `hidden`, so `innerText` skips it until you click the fold.
- **Hover with `page.mouse.move`, not `locator.hover()`, on a hexagon.** The `<g>` is the
  button and Playwright's actionability check can time out on it; the driver's `hoverAt`
  moves the pointer to the middle of its `[data-hex]` outline. Nothing floats over the
  map: the status line under it (`[data-testid="map-status"]`) names the block at once (and
  lets go ~120ms after the pointer leaves), its relation lines show after ~120ms, the
  paths through it after ~280ms (only while no path is shown). Keyboard focus on a block
  names it on the status line too.
- **The first-run modal covers the app** on a fresh profile. The driver closes it with
  "Explore freely" (Escape as a fallback). If clicks mysteriously do nothing, that label
  changed.
- **Editing files while a driver run is in flight** makes Vite full-reload the page
  mid-flow. Let a run finish before saving.
- **Emoji render as tofu boxes** in headless screenshots (no emoji font here). A
  screenshot artifact, not a bug.
- **WSL → Windows Chrome over CDP is a dead end.** Use the Linux Playwright browser.
- **`chromium-cli` is not installed here**, which is why this driver exists.

## Troubleshooting

- **`error while loading shared libraries: libnspr4.so`** on browser launch — the
  `apt-get` line above wasn't run. Needs sudo.
- **`ERR_MODULE_NOT_FOUND: Cannot find package 'playwright'`** — pass
  `PLAYWRIGHT_DIR=/tmp/pw` (or wherever you installed it). Setting `NODE_PATH` will not
  help; see Gotchas.
- **Driver hangs on `[data-block-id]`** — the viewport was below 768px, so the gate
  rendered and the app never mounted. The driver uses 1600x1000 for app flows; only the
  `gate` flow goes narrow.
- **`unknown flow "..."`** (exit 2) — valid flows are `smoke`, `views`, `interact`,
  `story`, `fit`, `present`, `dark`, `gate`, `intro`, `all`.
