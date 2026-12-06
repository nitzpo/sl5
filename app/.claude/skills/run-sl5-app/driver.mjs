#!/usr/bin/env node
// Headless driver for the SL5 explorable (v2).
//
// `chromium-cli` is NOT available in this container, so this script is the
// harness: it drives the real app in headless Chromium via Playwright and
// asserts the things that unit tests structurally cannot reach — real layout
// (the clusters' fit, the details panel beside the map), the drawers, story
// playback end to end, dark mode, the desktop gate, and the intro page.
//
// Playwright is deliberately NOT a project dependency: it pulls a ~100MB browser
// download that every `npm install` and the Pages deploy would pay for, to run a
// driver most contributors never invoke. Install it wherever you like and point
// this script at it with PLAYWRIGHT_DIR (see SKILL.md).
//
// Usage:  node .claude/skills/run-sl5-app/driver.mjs [flow] [--url=...] [--out=...] [--headed]
//
//   flows: smoke (default) | views | interact | story | fit | present | dark | gate | intro | all
//
// Exit code is nonzero if any assertion fails, so it works in a pipeline.

import { mkdirSync, readdirSync, readFileSync } from "fs";
import { createRequire } from "module";
import { dirname, join } from "path";

/** Keep in step with SKILL.md's install command. */
const PINNED_PLAYWRIGHT = "1.62.0";

// Resolve playwright from PLAYWRIGHT_DIR, then from the app, then from the
// ambient install. NODE_PATH does NOT work here — Node ignores it for ESM
// `import`, so a bare `import "playwright"` fails even with NODE_PATH set.
// createRequire against an explicit directory is the resolution that does work.
const chromium = await (async () => {
  const roots = [process.env.PLAYWRIGHT_DIR, import.meta.dirname, process.cwd()].filter(Boolean);
  for (const root of roots) {
    try {
      const req = createRequire(`${root.replace(/\/$/, "")}/package.json`);
      return req("playwright").chromium;
    } catch {
      /* try the next root */
    }
  }
  try {
    return (await import("playwright")).chromium;
  } catch {
    // Pinned to match SKILL.md — an unpinned recovery hint would send anyone who
    // hits this error to a moving version, defeating the point of pinning.
    console.error(
      "playwright not found. Install it and re-run, e.g.:\n" +
        `  mkdir -p /tmp/pw && cd /tmp/pw && npm init -y && npm i playwright@${PINNED_PLAYWRIGHT}\n` +
        `  npx playwright@${PINNED_PLAYWRIGHT} install chromium\n` +
        "  PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/run-sl5-app/driver.mjs all"
    );
    process.exit(2);
  }
})();

const args = process.argv.slice(2);
const flow = args.find((a) => !a.startsWith("-")) ?? "smoke";
const arg = (n, d) => {
  const hit = args.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.slice(n.length + 3) : d;
};

const BASE = arg("url", "http://localhost:5173").replace(/\/$/, "");
const APP = `${BASE}/sl5/`;
const INTRO = `${BASE}/sl5/intro/`;
const OUT = arg("out", "/tmp/sl5-shots");
// The app hard-gates below 768px (Tailwind `md`), so anything narrower renders
// the DesktopGate instead of the app. 1600x1000 is the design size.
const WIDE = { width: 1600, height: 1000 };
const NARROW = { width: 500, height: 900 };

// The app root, derived from this script's own location
// (app/.claude/skills/run-sl5-app/ → up 3). Never a hard-coded absolute path:
// the driver has to work in any clone, not just the machine it was written on.
const APP_ROOT = dirname(dirname(dirname(import.meta.dirname)));

/** Today's catalogue, read from the same JSON the app loads, so a missing
 * tile fails rather than squeaking by. */
const CATALOGUE = (() => {
  const dir = join(APP_ROOT, "public", "data");
  const today = [];
  for (const f of readdirSync(dir)) {
    if (!f.startsWith("blocks-") || !f.endsWith(".json")) continue;
    for (const b of JSON.parse(readFileSync(join(dir, f), "utf-8"))) today.push(b.id);
  }
  return { today: today.sort() };
})();

/** The intro's slide order, read from its source so the deep-link check
 * follows the intro as it changes. */
const SLIDES = (() => {
  try {
    const src = readFileSync(join(APP_ROOT, "src", "intro", "slides", "index.ts"), "utf-8");
    return [...src.matchAll(/slug:\s*"([^"]+)",\s*\n?\s*title:\s*"([^"]+)"/g)].map((m) => ({ slug: m[1], title: m[2] }));
  } catch {
    return [];
  }
})();

const FLOW_NAMES = ["smoke", "views", "interact", "story", "fit", "present", "dark", "gate", "intro"];
// Validated before launching a browser, so a typo fails instantly.
const toRun = flow === "all" ? FLOW_NAMES : [flow];
if (!toRun.every((f) => FLOW_NAMES.includes(f))) {
  console.error(`unknown flow "${flow}" — expected one of: ${FLOW_NAMES.join(", ")}, all`);
  process.exit(2);
}

mkdirSync(OUT, { recursive: true });

let failures = 0;
const check = (label, pass, detail = "") => {
  console.log(`${pass ? "  ok  " : "  FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!pass) failures++;
};

const browser = await chromium.launch({
  headless: !args.includes("--headed"),
  args: ["--no-sandbox"],
});

/** A page that collects console errors, so a green flow can't hide a throw. */
async function newPage(viewport = WIDE, colorScheme = "light") {
  const ctx = await browser.newContext({ viewport, colorScheme });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()));
  page.on("pageerror", (e) => page.errors.push(`pageerror: ${e.message}`));
  page.closeAll = () => ctx.close();
  return page;
}

/**
 * Open the app and get past the first-run modal (a fresh context has no
 * `sl5v2_intro_seen`, so it always shows). "Explore freely" is its quiet exit;
 * Escape is the fallback if that label ever changes.
 */
async function openApp(page) {
  await page.goto(APP, { waitUntil: "domcontentloaded" });
  await page.locator("[data-block-id]").first().waitFor({ timeout: 20000 });
  const modal = page.locator('[data-testid="intro-overlay"]');
  if (await modal.count()) {
    const quiet = page.getByRole("button", { name: /Explore freely/i });
    if (await quiet.count()) await quiet.click();
    else await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached", timeout: 5000 });
  }
  // The matrix measures its tiles after layout; let fonts and that pass settle.
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(250);
}

/** Rest the pointer on the middle of an element (a hexagon's outline). */
async function hoverAt(page, selector) {
  const b = await page.locator(selector).first().boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 2 });
}

/** Wait for the map to re-fit (the details panel opening or closing narrows
 * or widens its area) and for any smooth scroll to the selected block to
 * end: until two samples of its size and scroll, a beat apart, match. */
async function mapSettled(page) {
  const size = () =>
    page.evaluate(() => {
      const svg = document.querySelector('svg[aria-label^="Defense catalogue"]');
      const el = document.querySelector('[data-testid="map-scroll"]');
      const r = svg?.getBoundingClientRect();
      return r ? `${Math.round(r.width)}×${Math.round(r.height)} @${el?.scrollLeft},${el?.scrollTop}` : "";
    });
  let prev = await size();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(60);
    const next = await size();
    if (next === prev) return;
    prev = next;
  }
}

/**
 * The details panel against the map: where the panel sits (rendered px), the
 * map's right edge and the edge it should dock at (the rail's left, or the
 * window's while the rail is folded), the hexagons whose visible part is under
 * the panel or the status line (`covered`), those the map's scroll cannot
 * reach at its fitted size (`unreachable`), and those that need a scroll to
 * see (`offscreen`). With the map in the By stage view, the tiles count.
 */
const panelLayout = (page) =>
  page.evaluate(() => {
    const rect = (el) => {
      const r = el?.getBoundingClientRect();
      return r && r.width && r.height ? r : null;
    };
    const panel = rect(document.querySelector('[data-testid="block-panel"]'));
    const scroll = document.querySelector('[data-testid="map-scroll"]') ?? document.querySelector('[data-testid="main-view-area"]');
    const sb = scroll.getBoundingClientRect();
    const status = rect(document.querySelector('[data-testid="map-status"]'));
    const railEl = document.getElementById("verdict-rail");
    const rail = railEl && getComputedStyle(railEl).display !== "none" ? rect(railEl) : null;
    // Rendered px per CSS px (present mode zooms the app).
    const k = sb.width / scroll.offsetWidth || 1;
    const hit = (a, b) => !!a && !!b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const covered = [];
    const unreachable = [];
    const offscreen = [];
    const marks = [...document.querySelectorAll("svg [data-block-id] [data-hex]")];
    const items = marks.length ? marks : [...document.querySelectorAll("[data-matrix-body] [data-block-id] button")];
    for (const el of items) {
      const id = el.closest("[data-block-id]").dataset.blockId;
      const r = el.getBoundingClientRect();
      const seen = { left: Math.max(r.left, sb.left), right: Math.min(r.right, sb.right), top: Math.max(r.top, sb.top), bottom: Math.min(r.bottom, sb.bottom) };
      const visible = seen.right - seen.left > 0.5 && seen.bottom - seen.top > 0.5;
      if (visible && (hit(seen, panel) || hit(seen, status))) covered.push(id);
      // Where it sits in the scrolled content, in the area's CSS px.
      const x0 = (r.left - sb.left) / k + scroll.scrollLeft;
      const x1 = (r.right - sb.left) / k + scroll.scrollLeft;
      const y0 = (r.top - sb.top) / k + scroll.scrollTop;
      const y1 = (r.bottom - sb.top) / k + scroll.scrollTop;
      if (x0 < -1 || y0 < -1 || x1 > scroll.scrollWidth + 1 || y1 > scroll.scrollHeight + 1) unreachable.push(id);
      if (r.left < sb.left - 1 || r.right > sb.right + 1 || r.top < sb.top - 1 || r.bottom > sb.bottom + 1) offscreen.push(id);
    }
    const selected = document.querySelector("[data-block-id][data-selected]");
    const s = (selected?.querySelector("[data-hex]") ?? selected?.querySelector("button"))?.getBoundingClientRect();
    return {
      panel: panel && { left: Math.round(panel.left), right: Math.round(panel.right), top: Math.round(panel.top), bottom: Math.round(panel.bottom) },
      mapRight: Math.round(sb.right),
      edge: Math.round(rail ? rail.left : document.documentElement.clientWidth),
      k,
      statusUnder: !!status && status.top >= sb.bottom - 1,
      covered,
      unreachable,
      offscreen,
      count: items.length,
      scrolls: scroll.scrollWidth > scroll.clientWidth + 1 || scroll.scrollHeight > scroll.clientHeight + 1,
      selectedVisible: !!s && s.left >= sb.left - 1 && s.right <= sb.right + 1 && s.top >= sb.top - 1 && s.bottom <= sb.bottom + 1,
    };
  });

/** The panel check, in words for a check line. */
const panelOk = (p, gutter) =>
  !!p.panel &&
  p.panel.left >= p.mapRight - 1 &&
  p.panel.right <= p.edge + 1 &&
  p.edge - p.panel.right <= gutter * p.k + 2 &&
  p.statusUnder &&
  p.covered.length === 0 &&
  p.unreachable.length === 0 &&
  (p.scrolls || p.offscreen.length === 0);
const panelDetail = (p) =>
  `panel ${p.panel?.left}–${p.panel?.right}, map to ${p.mapRight}, edge ${p.edge}; ${p.count} blocks, ${p.covered.length} covered, ${p.unreachable.length} unreachable, ` +
  `${p.offscreen.length ? `${p.offscreen.length} reached by scrolling` : "all in view"}${p.covered.length ? ` (${p.covered.slice(0, 3).join(", ")})` : ""}`;

const shownIds = (page) =>
  page.evaluate(() => [...document.querySelectorAll("[data-block-id]")].map((el) => el.dataset.blockId).sort());
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Visible text and hover text of the main screen, minus quoted research prose. */
const readerText = (page) =>
  page.evaluate(() => {
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll("[data-prose], script, style").forEach((el) => el.remove());
    const attrs = [...clone.querySelectorAll("*")].flatMap((el) =>
      ["title", "aria-label", "aria-valuetext"].map((a) => el.getAttribute(a) ?? "")
    );
    return [clone.innerText ?? clone.textContent, ...attrs].join("\n");
  });

/** Text under 12px anywhere on screen (the type scale's floor). The map's
 * block names have their own floor, 10px (v1's were about 11px), so the map
 * can keep naming every block in a small window. */
const tinyText = (page) =>
  page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let size = parseFloat(cs.fontSize);
      // SVG text scales with its viewBox: measure what is actually drawn.
      const svg = el.closest("svg");
      if (svg && svg.viewBox?.baseVal?.width) {
        const vb = svg.viewBox.baseVal;
        const box = svg.getBoundingClientRect();
        size *= Math.min(box.width / vb.width, box.height / vb.height);
      }
      const floor = el.closest('svg[aria-label^="Defense catalogue"] [data-block-id]') ? 9.95 : 11.95;
      if (size < floor) out.push(`${node.textContent.trim().slice(0, 24)} (${size.toFixed(1)}px)`);
    }
    return out;
  });

// ---------------------------------------------------------------- flows

/** Loads, renders the whole catalogue and a verdict, no console errors. */
async function smoke() {
  console.log("\n[smoke] app loads, renders the catalogue and the verdict");
  const page = await newPage();
  await openApp(page);
  const ids = await shownIds(page);
  check("every block in today's catalogue rendered, once", same(ids, CATALOGUE.today), `${ids.length} tiles, expected ${CATALOGUE.today.length}`);
  const sl = await page.locator('[data-testid="sl-level"]').innerText();
  check("the rail states a level", /^SL[0-5]$/.test(sl.replace(/\s+/g, "")), sl);
  const ladder = await page.locator('[data-testid="tier-ladder"]').innerText();
  check("the tier ladder speaks in band words", /usually fails|contested|usually succeeds/.test(ladder));
  check("the ladder is human attackers only (the own model is not on it)", !/own model/i.test(ladder));
  const rail = page.locator('[data-testid="verdict-rail"]');
  const more = rail.getByRole("button", { name: /^More/ });
  check(
    "the rail shows three answers and folds the rest under More",
    /What still gets through/i.test(await rail.innerText()) && (await more.getAttribute("aria-expanded")) === "false" && (await page.locator('[data-testid="rogue-ai-meter"]').count()) === 0
  );
  const bar = (await page.locator('[data-testid="level-bar"]').innerText()).replace(/\s+/g, " ").trim();
  check("the level has one bar to the next level, labelled at both ends (no squares)", /^SL\d SL\d$/.test(bar) && (await page.locator('[data-testid="sl-block"] rect').count()) === 0, bar);
  const money = (await page.locator('[data-testid="budget-line"]').innerText()).replace(/\s+/g, " ");
  check("the money is under the level: spent of the budget, new security money 2026–2030", /^Spent \$\d+M? of \$\d/.test(money) && /New security money, 2026–2030, on top of today's posture/.test(money), money.slice(0, 40));
  const last = await page.locator('[data-testid="last-change"]').innerText();
  check("the last change line invites a first click", /Last change/i.test(last) && /Fund a block on the map/.test(last));
  const next = await page.locator('[data-testid="whats-next"]').innerText();
  check("under the first tier that still gets through: its way in, what helps most, and what that costs", /To stop OC\d: its easiest way in is/.test(next) && /Helps most:/.test(next) && /together/.test(next), next.replace(/\s+/g, " ").slice(0, 90));
  check("the scoring method is not on the rail", (await page.locator('[data-testid="rail-mode"], [data-testid="other-method"]').count()) === 0);
  await more.click();
  const rogue = await page.locator('[data-testid="rogue-ai-meter"]').innerText();
  check("the rogue-AI meter: a band if misaligned, and overall this year", /Rogue AI/.test(rogue) && /usually fails|contested|usually succeeds/.test(rogue) && /Overall this year/.test(rogue), rogue.replace(/\s+/g, " "));
  const served = await page.locator('[data-testid="served-note"]').innerText();
  check("served publicly by default: the rail notes what SL5 needs", /Served on a public API: SL5 here needs research/.test(served), served);
  check("it opens on the map", (await page.getByRole("radio", { name: "Map", exact: true }).getAttribute("aria-checked")) === "true" && (await page.locator('svg[aria-label^="Defense catalogue"]').count()) === 1);
  const text = await readerText(page);
  check("no percentage anywhere on screen", !/%/.test(text), (text.match(/.{0,30}%.{0,10}/) ?? [""])[0]);
  const tiny = await tinyText(page);
  check("nothing set below 12px", tiny.length === 0, tiny.slice(0, 5).join(", ") || "all ≥ 12px");
  await page.screenshot({ path: `${OUT}/smoke.png` });
  // A laptop screen: the map shrinks to fit and drops its ids, never its floor.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  const tinyLaptop = await tinyText(page);
  check("nothing below 12px at 1440×900 either", tinyLaptop.length === 0, tinyLaptop.slice(0, 5).join(", ") || "all ≥ 12px");
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  console.log(`  screenshot → ${OUT}/smoke.png`);
  await page.closeAll();
}

/** The catalogue's two layouts and the two other screens each mount and lay out. */
async function views() {
  console.log("\n[views] map, by stage, approaches, race");
  const page = await newPage();
  await openApp(page);
  await page.locator("svg [data-block-id]").first().waitFor();
  const hexes = await shownIds(page);
  const fit = await page.evaluate(() => {
    const svg = document.querySelector('svg[aria-label^="Defense catalogue"]');
    const b = svg.getBoundingClientRect();
    return { w: Math.round(b.width), h: Math.round(b.height) };
  });
  check("the map renders every block as a hexagon", same(hexes, CATALOGUE.today), `${hexes.length} hexes, ${fit.w}×${fit.h}px`);
  await page.screenshot({ path: `${OUT}/view-map.png` });

  check("the map draws no attack path until asked", (await page.locator("[data-ring], [data-path-line]").count()) === 0);
  check(
    "the map's rows read by stage: get in, reach, get out, named in its margin",
    (await page.locator("[data-stage-word]").count()) === 6
  );

  await page.getByRole("radio", { name: "By stage", exact: true }).click();
  await page.locator("[data-matrix-body]").waitFor();
  await page.waitForTimeout(250);
  check("by stage renders every block as a tile", same(await shownIds(page), CATALOGUE.today));
  check("by stage shows no path until asked", (await page.locator("[data-path-role]").count()) === 0);
  await page.getByTestId("path-toggle").click();
  await page.waitForTimeout(250);
  const marked = await page.locator("[data-path-role]").count();
  const numbers = await page.locator("[data-path-step]").count();
  const lines = await page.locator("[data-matrix-body] [data-path-line]").count();
  check("by stage highlights the easiest path's blocks, with no numbers and no lines", marked >= 2 && numbers === 0 && lines === 0, `${marked} blocks marked`);
  const rail = await page.locator('[data-testid="gets-through"]').innerText();
  const name = (await page.locator('[data-testid="path-caption"] b').first().innerText()).trim();
  check("the rail names the same path, for the header's tier", rail.includes(name) && /OC4('s| usually fails\. Its) easiest way in/.test(rail), `${name}`);
  await page.screenshot({ path: `${OUT}/view-stage.png` });
  await page.getByTestId("path-toggle").click();

  // Approaches and Race sit behind "More views".
  const moreViews = page.getByRole("button", { name: /^More views/ });
  check("the views read Map | By stage | More views", (await page.getByRole("radiogroup", { name: "Views" }).innerText()).replace(/\s+/g, " ").trim() === "Map By stage" && (await moreViews.count()) === 1);
  await moreViews.click();
  await page.getByRole("menuitem", { name: /Approaches/ }).click();
  await page.locator('[data-testid="approaches-view"]').waitFor();
  const lanes = await page.locator("[data-approach]").count();
  check("approaches: one lane per approach", lanes >= 5, `${lanes} lanes`);
  const measure = await page.locator('[data-testid="approaches-measure"]').innerText();
  check("approaches says which measure each word is (this way alone; the tier, all ways together)", /that approach alone/.test(measure) && /counts them\s+together/.test(measure), measure.slice(0, 80));
  await page.screenshot({ path: `${OUT}/view-approaches.png` });

  await page.getByRole("button", { name: /^More views/ }).click();
  await page.getByRole("menuitem", { name: /Race/ }).click();
  await page.locator('[data-testid="race-view"]').waitFor();
  await page.waitForTimeout(400); // the strip is computed from a deferred value
  const bars = await page.locator('[data-testid="race-view"] svg g title').count();
  check("race: long-lead bars against the threat front", bars > 0, `${bars} bars`);
  await page.screenshot({ path: `${OUT}/view-race.png` });
  const tiny = await tinyText(page);
  check("nothing set below 12px on the race", tiny.length === 0, tiny.slice(0, 5).join(", ") || "all ≥ 12px");
  // The serving trigger is an event on the timeline: set "in a given year"
  // (2028 by default) in Parameters and it is marked on the race and the
  // header's year strip.
  check("no serving event while the model never leaves the API", (await page.locator('[data-testid="serving-event"]').count()) === 0);
  await page.getByRole("button", { name: "Parameters" }).click();
  await page.locator('[data-testid="parameters-panel"]').getByRole("radio", { name: "In a year" }).click();
  await page.getByRole("button", { name: "Close the panel" }).click();
  await page.waitForTimeout(500);
  const events = await page.locator('[data-testid="serving-event"]').count();
  check("race: the top model leaving the API is marked on both charts", events === 2, `${events} marks`);
  await page.screenshot({ path: `${OUT}/view-race-serving.png` });
  await page.getByRole("tab", { name: "Timeline" }).click();
  await page.locator('[data-testid="timeline-chart"]').waitFor();
  await page.waitForTimeout(400);
  check("the timeline chart marks it too", (await page.locator('[data-testid="serving-event-timeline"]').count()) === 1);
  const sl5Chart = await page.locator('[data-testid="timeline-sl5"]').textContent().catch(() => "");
  check("the timeline chart says when SL5 is possible if everything starts now, with government help", /SL5 (possible from \S+( \d{4})? if everything starts now|not possible by 2035, even if everything starts now), with government help/.test(sl5Chart ?? ""), sl5Chart ?? "missing");
  check("the header is quiet: year and adversary, no AI histogram", (await page.locator("header svg").count()) === 0);
  await page.screenshot({ path: `${OUT}/view-timeline-serving.png` });
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  console.log(`  screenshots → ${OUT}/view-*.png`);
  await page.closeAll();
}

/** Hovering names a block on the status line under the map; a click opens
 * its details panel beside the map (never over it); right-click funds a step;
 * the path toggle draws the path; the parameters drawer opens, and its
 * scoring method switches the rail. */
async function interact() {
  console.log("\n[interact] blocks, the details panel, toggles");
  const page = await newPage();
  await openApp(page);
  // On the map, the hexagon itself is the button. A click opens its details
  // panel and spends nothing; the panel's buttons fund a step and step back.
  const tile = page.locator('[data-block-id="PER-04"]').first();
  const label = () => tile.getAttribute("aria-label");
  const before = await label();
  const status = page.locator('[data-testid="map-status"]');
  check("no native title on the blocks (the status line replaces it), and no ⋯", (await page.locator("svg [data-block-id] > title").count()) === 0 && !(await page.locator("main").innerText()).includes("⋯"));
  check("with no block pointed at, the status line says how to use one", /^Point at a block to see it here/.test(await status.innerText()), await status.innerText());
  await hoverAt(page, '[data-block-id="PER-04"] [data-hex]');
  await page.waitForTimeout(60);
  const said = await status.innerText();
  check(
    "hovering names the block on the status line: name, what it is, cost and state",
    /^Deep vetting/.test(said) && /Vetting in proportion/.test(said) && /\$/.test(said) && /Not started|Investing|Implementing|Deployed|Mature/.test(said),
    said.slice(0, 70)
  );
  const line = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="map-status"]').getBoundingClientRect();
    const m = document.querySelector('[data-testid="map-scroll"]').getBoundingClientRect();
    const d = document.querySelector('[data-testid="bottom-dock"]').getBoundingClientRect();
    const floating = document.querySelectorAll('[role="tooltip"], [data-testid="hover-tip"], [data-testid="block-card"]').length;
    return { under: s.top >= m.bottom - 1 && s.bottom <= d.top + 1 && Math.round(s.height) <= 22, floating };
  });
  check("…a fixed line under the map, above the timeline strip; nothing floats over the map", line.under && line.floating === 0, JSON.stringify(line));
  await tile.click();
  const details = page.locator('[data-testid="block-panel"]');
  await details.waitFor({ timeout: 3000 });
  await mapSettled(page);
  const dtext = await details.innerText();
  check("click opens the block's details panel, and spends nothing", (await label()) === before && ["Deep vetting", "Cost", "Lead time", "State", "Counters", "Requires", "Enhances"].every((w) => dtext.includes(w)), dtext.split("\n").slice(1, 3).join(" · "));
  const docked = await panelLayout(page);
  check(
    "…docked between the map and the rail, over no hexagon",
    !!docked.panel && docked.panel.left >= docked.mapRight - 1 && docked.panel.right <= docked.edge + 1 && docked.edge - docked.panel.right <= 26 && docked.covered.length === 0,
    JSON.stringify({ panel: docked.panel, mapRight: docked.mapRight, rail: docked.edge, covered: docked.covered.slice(0, 3) })
  );
  check("…with the block ringed and relation lines to what it requires and enhances", (await page.locator("[data-relation]").count()) > 0 && docked.selectedVisible, `${await page.locator("[data-relation]").count()} lines`);
  await details.getByRole("button", { name: "Fund one step" }).click();
  const funded = await label();
  check("Fund one step advances it", funded !== before, `${before?.split(".")[1]?.trim()} → ${funded?.split(".")[1]?.trim()}`);
  await details.getByRole("button", { name: "Step back" }).click();
  check("Step back steps it back", (await label()) === before);
  // The pointer off the map, so the status line can only be the focus's.
  await page.mouse.move(5, 5);
  await page.waitForTimeout(200);
  await page.keyboard.press("Escape");
  await details.waitFor({ state: "detached", timeout: 3000 });
  const focusBack = await page.evaluate(() => document.activeElement?.closest?.("[data-block-id]")?.dataset.blockId ?? document.activeElement?.tagName);
  check("Escape closes it, and the focus is back on the block", focusBack === "PER-04", focusBack);
  check("…and the keyboard focus names it on the status line", /^Deep vetting/.test(await status.innerText()));
  const lastWhat = () => page.locator('[data-testid="last-change-what"]').innerText();
  await tile.click({ button: "right" });
  check("right-click funds one step, as in v1", (await label()) !== before);
  check("…and the rail's last change says what it did, with the money", /→ investing \(\$\d+M/.test(await lastWhat()), await lastWhat());
  await tile.click();
  await details.getByRole("button", { name: "Step back" }).click();
  check("…and the panel steps it back again", (await label()) === before);
  check("…and the last change says that too", /→ not started \(\$\d+M back\)/.test(await lastWhat()), await lastWhat());
  // Another block switches the panel; Close closes it.
  await page.locator('[data-block-id="NET-01"]').first().click();
  check("another block switches the panel", (await details.getAttribute("aria-label")) === "Details: Air gap");
  await details.getByRole("button", { name: "Close", exact: true }).click();
  await details.waitFor({ state: "detached", timeout: 3000 });
  check("Close closes it", true);
  await tile.focus();
  await page.keyboard.press("Enter");
  await details.waitFor({ timeout: 3000 });
  check("Enter on a block opens its details", (await details.getAttribute("aria-label")) === "Details: Deep vetting");
  await page.keyboard.press("Escape");
  await details.waitFor({ state: "detached", timeout: 3000 });

  // A fund that moves nothing says why, in words, and leaves a chip.
  // Backspace on a focused block steps it back.
  const net = page.locator('[data-block-id="NET-05"]').first();
  await net.click({ button: "right" });
  const why = await page.locator('[data-testid="last-change-why"]').innerText().catch(() => "");
  check("a fund that moves nothing says why, from the engine", /^No change( yet)?[: ]/.test(why), why);
  check("…and the chip at the block says so in plain words", (await page.getByText("No change", { exact: true }).count()) > 0);
  await net.focus();
  await page.keyboard.press("Backspace");
  // A fund that helps: the line says how the level moved, and the bar grows.
  const dec = page.locator('[data-block-id="DEC-01"]').first();
  const fill = () => page.locator('[data-testid="level-bar-fill"]').evaluate((el) => el.getBoundingClientRect().width);
  const w0 = await fill();
  for (let i = 0; i < 3; i++) await dec.click({ button: "right" });
  await page.waitForTimeout(900); // the bar slides to its new length
  const helped = await page.locator('[data-testid="last-change-result"]').innerText();
  const w1 = await fill();
  check("a fund that helps: the last change says the level moved, and the bar grows", /closer to SL\d|Up from SL\d|now (contested|usually fails)/.test(helped) && w1 > w0 + 1, `${helped} (bar ${Math.round(w0)} → ${Math.round(w1)}px)`);
  await dec.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  // What's next names the blocks to fund against the first tier that gets through, and marks them.
  const show = page.locator('[data-testid="whats-next-show"]');
  await show.click();
  check("what's next marks its blocks on the map", (await show.getAttribute("aria-pressed")) === "true" && (await page.evaluate(() => document.querySelectorAll("[data-block-id]").length)) > 0);
  await show.click();
  // A new adversary is a change too.
  await page.getByRole("radio", { name: /^OC3:/ }).click();
  const tierWhat = await lastWhat();
  check("choosing another adversary is reported", /^Adversary: OC4 → OC3\.$/.test(tierWhat), tierWhat);
  await page.getByRole("radio", { name: /^OC4:/ }).click();

  // Hovering a block for a beat traces the ways in whose easiest paths run
  // through it (only while no path is shown).
  await page.mouse.move(5, 5);
  await hoverAt(page, '[data-block-id="PER-03"] [data-hex]');
  await page.waitForTimeout(450);
  const traced = await page.locator("[data-path-line]").count();
  check("resting on a block traces the paths through it", traced > 0, `${traced} lines`);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(100);

  // The path toggle: off by default; on, a ring on each step's block and a
  // line from outside to the weights and out; no numbers.
  await page.getByTestId("path-toggle").click();
  await page.waitForTimeout(250);
  const rings = await page.locator("[data-path-marks] [data-ring]").count();
  const pathLines = await page.locator("[data-path-line]").count();
  const numbered = await page.locator("[data-path-step]").count();
  check("the path toggle draws the easiest path: rings on its steps' blocks and one line, no numbers", rings >= 2 && pathLines === 1 && numbered === 0, `${rings} rings`);
  await page.screenshot({ path: `${OUT}/path.png` });
  await page.getByTestId("path-toggle").click();

  // The rest of the old drawer is in the panel's folds: folded at first,
  // opened in place, and still open on the next block.
  await page.locator('[data-block-id="NET-01"]').first().click({ modifiers: ["Shift"] });
  await details.waitFor({ timeout: 5000 });
  await mapSettled(page);
  const folds = await details.locator("[data-fold]").evaluateAll((els) => els.map((el) => [el.dataset.fold, el.querySelector("button").getAttribute("aria-expanded")]));
  check(
    "the panel holds the rest in folds, all folded at first: what it is in full, state, cost, counters, where it works, where labs are today",
    ["what", "state", "cost", "counters", "work", "today"].every((f) => folds.some(([id]) => id === f)) && folds.every(([, open]) => open === "false"),
    folds.map(([id]) => id).join(", ")
  );
  check("…and a Shift-click selects no text on the map", (await page.evaluate(() => window.getSelection()?.toString() ?? "")) === "");
  const clear = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="block-panel"]').getBoundingClientRect();
    const l = document.querySelector('[data-testid="sl-level"]').getBoundingClientRect();
    return d.right <= l.left + 1 || d.left >= l.right - 1;
  });
  check("…and leaves the rail's level in view", clear);
  await details.getByRole("button", { name: /What it is, in full/ }).click();
  check("opening a fold shows the whole description", /Complete network isolation/.test(await details.locator("#block-panel-what").innerText()));
  await details.getByRole("button", { name: /Where labs are today/ }).click();
  const deployedBy = await page.locator('[data-testid="panel-deployed-by"]').innerText().catch(() => "");
  check("the panel says who deploys it in words, not ids", /Government SCIFs/.test(deployedBy) && !/_/.test(deployedBy), deployedBy);
  await page.screenshot({ path: `${OUT}/panel.png` });
  await page.locator('[data-block-id="PER-04"]').first().click();
  check("…and the folds opened stay open on the next block", (await details.getByRole("button", { name: /Where labs are today/ }).getAttribute("aria-expanded")) === "true");
  for (const f of [/What it is, in full/, /Where labs are today/]) await details.getByRole("button", { name: f }).click();
  await page.keyboard.press("Escape");
  await details.waitFor({ state: "detached", timeout: 3000 });
  check("Escape closes it", true);

  // The header's Parameters opens the bottom panel's tab: the everyday settings
  // as sliders, with the map still on screen above it.
  await page.getByRole("button", { name: "Parameters" }).click();
  const panel = page.locator('[data-testid="parameters-panel"]');
  await panel.waitFor({ timeout: 3000 });
  const ptextPanel = await panel.innerText();
  check(
    "parameters panel: AI pace, government, vendor, organisational change, new security money, serving",
    ["AI pace", "Government cooperation", "Vendor cooperation", "Organisational change", "New security money", "Served on a public API", "Leaves the public API"].every((w) => ptextPanel.includes(w)) &&
      (await panel.getByRole("radio", { name: "Never" }).getAttribute("aria-checked")) === "true",
    ptextPanel.split("\n").slice(0, 3).join(" · ")
  );
  check("the map stays on screen above it", (await page.locator('svg[aria-label^="Defense catalogue"]').isVisible()) === true);
  check("each setting's description is printed under it", (await panel.locator('[data-testid="setting-hint"]').count()) >= 7);
  await page.screenshot({ path: `${OUT}/parameters-panel.png` });
  // What would help: each lever at its best, in words; hovering one is the
  // timeline's "with this lever" line.
  await page.getByRole("tab", { name: "What would help" }).click();
  const help = page.locator('[data-testid="what-would-help"]');
  await help.waitFor({ timeout: 3000 });
  const htext = await help.innerText();
  check(
    "what would help: government, vendors, organisational change, the money and serving, each in words",
    (await help.locator("[data-lever]").count()) === 5 && /Government cooperation/.test(htext) && /Serving/.test(htext) && /SL\d/.test(htext) && !/%/.test(htext)
  );
  const tinyHelp = await tinyText(page);
  check("nothing set below 12px in what would help", tinyHelp.length === 0, tinyHelp.slice(0, 4).join(", ") || "all ≥ 12px");
  await page.screenshot({ path: `${OUT}/what-would-help.png` });
  await page.getByRole("tab", { name: "Parameters" }).click();
  await panel.getByRole("button", { name: /Advanced settings/ }).click();
  const params = page.locator('[data-testid="parameters-drawer"]');
  await params.waitFor({ timeout: 3000 });
  const ptext = await params.innerText();
  check(
    "advanced settings: scoring method, strictness, misalignment",
    /How to score your security level/i.test(ptext) && /Strict/.test(ptext) && /How likely is your model misaligned/.test(ptext)
  );
  check("advanced settings: the build pace (three-quarters toward slow)", /Build pace/.test(ptext) && /Three-quarters toward slow/.test(ptext));
  check("advanced settings: the other method's level, moved off the rail", /Other method: SL\d by control coverage/.test(ptext));
  await page.screenshot({ path: `${OUT}/parameters.png` });
  const rail = page.locator('[data-testid="verdict-rail"]');
  await params.getByRole("radio", { name: /Control coverage/ }).click();
  await page.waitForTimeout(300);
  const coverageSl = (await page.locator('[data-testid="sl-level"]').innerText()).replace(/\s+/g, "");
  check(
    "scoring method → control coverage switches the rail",
    (await rail.getAttribute("data-scoring-mode")) === "coverage" && /^SL[0-5]$/.test(coverageSl) && (await page.locator('[data-testid="coverage-list"]').count()) === 1,
    coverageSl
  );
  await params.getByRole("radio", { name: /Attack-path analysis/ }).click();
  await page.waitForTimeout(300);
  check("and back to attack paths", (await rail.getAttribute("data-scoring-mode")) === "paths" && (await page.locator('[data-testid="tier-ladder"]').count()) === 1);
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  console.log(`  screenshots → ${OUT}/{panel,parameters}.png`);
  await page.closeAll();
}

/** A 1-minute story plays with the new verdict, ends with a takeaway, and
 * stopping it restores the reader's posture. Stories run to the end of the
 * axis (2035); the transport steps back to 2030 to check the 2030 picture too. */
async function story() {
  console.log("\n[story] scenario playback");
  const page = await newPage();
  await openApp(page);
  const yearBefore = await page.locator("header").getByLabel(/^Year \d/).first().innerText();
  const track = page.locator('[data-testid="playback-bar"] [role="slider"]');
  const level = async () => (await page.locator('[data-testid="sl-level"]').innerText()).replace(/\s+/g, "");
  const toEnd = async () => {
    const b = await track.boundingBox();
    await page.mouse.click(b.x + b.width - 1, b.y + b.height / 2);
    await page.waitForTimeout(600);
  };
  /** Step back beat by beat (the transport's ◀◀, via the keyboard) to `year`. */
  const backTo = async (year) => {
    await track.focus();
    for (let i = 0; i < 12 && (await track.getAttribute("aria-valuetext")) !== String(year); i++) {
      await page.keyboard.press("ArrowLeft");
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(450);
    return (await track.getAttribute("aria-valuetext")) === String(year);
  };
  // The bottom bar's "Play a story" and the header's Stories menu both list them.
  const playStory = page.locator('[data-testid="play-story"]');
  check("the bottom bar offers ▶ Play a story", (await playStory.count()) === 1 && /Play a story/.test(await playStory.innerText()));
  await playStory.click();
  const listed = await page.getByRole("menu", { name: "Stories" }).getByRole("menuitem").count();
  check("…which lists the stories", listed >= 5, `${listed} stories`);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Stories/ }).click();
  await page.getByRole("menuitem", { name: /Proactive Program/ }).click();
  await page.locator('[data-testid="playback-bar"]').waitFor({ timeout: 5000 });
  check("story starts with the transport and its box in the rail", (await page.locator('[data-testid="story-caption"]').count()) === 1);
  const timelineTab = page.getByRole("tab", { name: "Timeline" });
  check(
    "the story plays on the strip: its words on it, its beats on the axis, the panel left closed",
    (await timelineTab.getAttribute("aria-selected")) === "false" &&
      (await page.locator('[data-testid="timeline-strip"] svg').count()) === 1 &&
      (await page.locator('[data-testid="strip-words"] [data-testid="timeline-caption"]').count()) === 1
  );
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/story-playing.png` });
  const tinyStory = await tinyText(page);
  check("nothing set below 12px while it plays", tinyStory.length === 0, tinyStory.slice(0, 5).join(", ") || "all ≥ 12px");
  await page.getByRole("button", { name: "Pause" }).click();
  // The full chart is a click away, with the story's beats on its axis.
  await page.locator('[data-testid="timeline-strip"] [role="button"]').click();
  await page.locator('[data-testid="timeline-chart"]').waitFor({ timeout: 3000 });
  check("the strip opens the full chart, with the story's beats", (await page.locator('[data-testid="story-event"]').count()) > 3, `${await page.locator('[data-testid="story-event"]').count()} events`);
  await page.getByRole("button", { name: "Close the panel" }).click();
  await toEnd();
  const end = await track.getAttribute("aria-valuetext");
  const takeaway = await page.locator('[data-testid="story-takeaway"]').innerText().catch(() => "");
  check("the story runs to 2035", end === "2035", end);
  check("the end shows a takeaway with the level on the strip", /SL\d/.test(takeaway) && /Replay/.test(takeaway), takeaway.split("\n")[0]);
  // Since the 29 Nov batch (D32): on the public API Proactive's $4B leaves
  // eighteen controls out (seventeen before D33), confidential computing among them, and it ends at
  // SL3, reached when distillation-resistant serving lands (Oct 2032). Until
  // Dec 2026 it ended at SL4. `npm run story-trace` prints the arc.
  const sl = await level();
  check("Proactive Program ends 2035 at SL3, its $4B short of the whole catalogue", sl === "SL3", sl);
  await page.screenshot({ path: `${OUT}/story-end.png` });
  const at2030 = await backTo(2030);
  const sl2030 = await level();
  // SL2 from May 2028, OC3 through distillation, since the threat-first start
  // order (D34, Dec 2026); in today's order it was SL1 to May 2030.
  check("…and is SL2 in 2030, held there by distillation", at2030 && sl2030 === "SL2", `${await track.getAttribute("aria-valuetext")}: ${sl2030}`);
  // The Crash Program (the same rule with twice the capacity, all the money
  // and government help) gets furthest: SL4 from Apr 2033, close to SL5, no
  // further on the public API (D32; it was SL4 from mid-2030). Switching
  // stories mid-playback must work too.
  await page.getByRole("button", { name: /^Stories/ }).click();
  await page.getByRole("menuitem", { name: /Crash Program/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await toEnd();
  const crashSl = await level();
  check("Crash Program ends 2035 at SL4, close to SL5", crashSl === "SL4", crashSl);
  const crashAt2030 = await backTo(2030);
  const crash2030 = await level();
  // SL3 from Sep 2029, only just, OC4 through distillation, since the
  // threat-first start order (D34, Dec 2026); in today's order it was SL2
  // from Oct 2027 to Mar 2031.
  check("…and is SL3 in 2030, only just", crashAt2030 && crash2030 === "SL3", `${await track.getAttribute("aria-valuetext")}: ${crash2030}`);
  await page.getByRole("button", { name: /Stop the story/ }).click();
  await page.locator('[data-testid="playback-bar"]').waitFor({ state: "detached", timeout: 3000 });
  const yearAfter = await page.locator("header").getByLabel(/^Year \d/).first().innerText();
  check("stopping restores the reader's year", yearAfter === yearBefore, `${yearBefore} → ${yearAfter}`);
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");

  // A beat that names a way in pins it: the map draws that path (and the rail
  // and the caption say it is the story's) while the beat's words are on the
  // strip. Budget-constrained, 2028.5: the served model (D32; it said remote
  // intrusion, but the engine has the served model holding OC2 then).
  const beat = await newPage();
  await openAt(beat, "?story=budget-constrained&at=2028.6");
  const pinned = await beat.evaluate(() => ({
    shown: document.querySelector("[data-path-shown]")?.getAttribute("data-path-shown") ?? null,
    rings: document.querySelectorAll("[data-path-marks] [data-ring]").length,
    lines: document.querySelectorAll("[data-path-line]").length,
    words: document.querySelector('[data-testid="strip-words"]')?.textContent ?? "",
    rail: document.querySelector('[data-testid="gets-through"]')?.textContent ?? "",
  }));
  check(
    "a story beat that names a way in draws its path on the map, its words on the strip",
    pinned.shown === "served" && pinned.rings >= 2 && pinned.lines === 1 && /through the served model/.test(pinned.words) && /^The story's path: Served model/.test(pinned.rail),
    `${pinned.shown}, ${pinned.rings} rings; "${pinned.words.slice(0, 40)}…"`
  );
  await beat.screenshot({ path: `${OUT}/story-path.png` });
  check("no console errors on the beat", beat.errors.length === 0, beat.errors.join(" | ") || "clean");
  await beat.closeAll();

  // A first visit: "Watch the 1-min story" plays the Proactive Program at once.
  const fresh = await newPage();
  await fresh.goto(APP, { waitUntil: "domcontentloaded" });
  await fresh.locator('[data-testid="intro-overlay"]').waitFor({ timeout: 20000 });
  await fresh.getByRole("button", { name: /Watch the 1-min story/ }).click();
  await fresh.locator('[data-testid="playback-bar"]').waitFor({ timeout: 5000 });
  const playing = await fresh.locator('[data-testid="story-caption"]').innerText();
  check("the first-run box's story button plays the Proactive Program, no list", /Proactive Program/.test(playing) && (await fresh.getByRole("menuitem").count()) === 0);
  await fresh.closeAll();

  // A shared link lands on the shared posture, not under the first-run box.
  // The link is built from a real saved posture (the app saves on every click).
  const shared = await newPage();
  await openApp(shared);
  // A right-click funds a step (a plain click only opens the block's details).
  await shared.locator('[data-block-id="PER-04"]').first().click({ button: "right" });
  await shared.waitForTimeout(300);
  const link = await shared.evaluate(() => {
    const saved = localStorage.getItem("sl5v2-state");
    const b64 = btoa(saved ?? "{}").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `${location.origin}${location.pathname}#state=${b64}`;
  });
  await shared.closeAll();
  const viewer = await newPage();
  await viewer.goto(link, { waitUntil: "domcontentloaded" });
  await viewer.locator("[data-block-id]").first().waitFor({ timeout: 20000 });
  await viewer.waitForTimeout(400);
  check("a shared link skips the first-run box and shows its banner", (await viewer.locator('[data-testid="intro-overlay"]').count()) === 0 && /shared posture/.test(await viewer.locator('[role="status"]').first().innerText()));
  await viewer.closeAll();
  console.log(`  screenshots → ${OUT}/story-{playing,end,path}.png`);
  await page.closeAll();
}

/** Open the app with query parameters (`src/store/url-params.ts`), past the
 * first-run modal. */
async function openAt(page, query) {
  await page.goto(APP + query, { waitUntil: "domcontentloaded" });
  await page.locator("[data-block-id]").first().waitFor({ timeout: 20000 });
  const modal = page.locator('[data-testid="intro-overlay"]');
  if (await modal.count()) {
    const quiet = page.getByRole("button", { name: /Explore freely/i });
    if (await quiet.count()) await quiet.click();
    else await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached", timeout: 5000 });
  }
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(500);
}

/** The bottom bar's controls, each with its box: none may overlap another or
 * leave the bar. */
const barOverlaps = (page) =>
  page.evaluate(() => {
    const dock = document.querySelector('[data-testid="bottom-dock"]');
    const bar = dock?.firstElementChild;
    if (!bar) return ["no bottom bar"];
    const barBox = bar.getBoundingClientRect();
    const els = [...bar.querySelectorAll('button, [role="slider"], [role="tab"], [data-testid="playback-bar"] > span')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
    });
    const name = (el) => (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 24);
    const out = [];
    const boxes = els.map((el) => ({ el, r: el.getBoundingClientRect() }));
    for (const { el, r } of boxes) {
      if (r.left < barBox.left - 1 || r.right > barBox.right + 1) out.push(`${name(el)} leaves the bar`);
      // Text cut off by the box's own width (an ellipsis on the story name is fine).
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow !== "ellipsis") out.push(`${name(el)} is cut off`);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        if (overlap && !boxes[i].el.contains(boxes[j].el) && !boxes[j].el.contains(boxes[i].el))
          out.push(`${name(boxes[i].el)} overlaps ${name(boxes[j].el)}`);
      }
    return out;
  });

/** Hexagons (their own outline) that are not wholly inside the visible map
 * (its scrolling area, above the status line). */
const hexesOutside = (page) =>
  page.evaluate(() => {
    const area = document.querySelector('[data-testid="map-scroll"]').getBoundingClientRect();
    const out = [];
    document.querySelectorAll("[data-block-id] [data-hex]").forEach((p) => {
      const r = p.getBoundingClientRect();
      if (r.top < area.top - 1 || r.bottom > area.bottom + 1 || r.left < area.left - 1 || r.right > area.right + 1)
        out.push(p.closest("[data-block-id]").dataset.blockId);
    });
    return { out, count: document.querySelectorAll("[data-block-id] [data-hex]").length, area: `${Math.round(area.width)}×${Math.round(area.height)}` };
  });

/** Hexagons that do not show their name: no label drawn, or drawn under 10px. */
const unnamedHexes = (page) =>
  page.evaluate(() => {
    const svg = document.querySelector('svg[aria-label^="Defense catalogue"]');
    if (!svg) return { missing: ["no map"], count: 0, mode: null };
    const vb = svg.viewBox.baseVal;
    const box = svg.getBoundingClientRect();
    const k = Math.min(box.width / vb.width, box.height / vb.height);
    const missing = [];
    const hexes = [...svg.querySelectorAll("[data-block-id]")];
    for (const g of hexes) {
      const labels = [...g.querySelectorAll("text[data-label]")].filter((t) => t.textContent.trim());
      const ok = labels.length > 0 && labels.every((t) => parseFloat(getComputedStyle(t).fontSize) * k >= 9.95);
      if (!ok) missing.push(g.dataset.blockId);
    }
    return { missing, count: hexes.length, mode: document.querySelector("[data-label-mode]")?.getAttribute("data-label-mode") };
  });

/** Whether the map area can scroll (the map is larger than its area). */
const mapScrolls = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-testid="map-scroll"]');
    return !!el && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
  });

/**
 * A small laptop window (1000×750), a projector (1280×720), a laptop
 * (1440×900) and a big screen (1920×1080), with the bottom panel closed and
 * open (a story paused, then the Parameters tab): every hexagon names
 * itself at 10px or more; the map either fits its area or scrolls (drag to
 * pan, −/+ zoom), never hiding a block; the bar's controls don't overlap;
 * nothing else under 12px.
 */
async function fit() {
  console.log("\n[fit] 1000×750, 1280×720, 1440×900, 1920×1080: names on the map, the bar, the panel open and closed");
  for (const viewport of [
    { width: 1000, height: 750 },
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    const size = `${viewport.width}×${viewport.height}`;
    const page = await newPage(viewport);
    const states = [
      { name: "panel closed", query: "" },
      { name: "path shown", query: "?path=1" },
      { name: "story, on the strip", query: "?story=proactive-program&at=2030" },
      { name: "Timeline open", query: "?panel=timeline" },
      { name: "Parameters open", query: "?panel=parameters" },
      { name: "help open", query: "?panel=help" },
    ];
    for (const s of states) {
      await openAt(page, s.query);
      if (s.query === "") {
        // Below 1200px the rail folds into a summary bar and the map takes the
        // width; the header keeps its words.
        const narrow = viewport.width < 1200;
        const summary = await page.locator('[data-testid="rail-summary"]').isVisible();
        const rail = await page.locator("#verdict-rail").isVisible();
        check(`${size}: ${narrow ? "the summary bar stands in for the rail" : "the rail is beside the map"}`, narrow ? summary && !rail : rail && !summary);
        if (narrow) {
          const text = await page.locator('[data-testid="rail-summary"]').innerText();
          check(`${size}: the summary bar says the level, the ladder and the budget`, /SL\d/.test(text) && /OC1/.test(text) && /OC5/.test(text) && /of \$/.test(text), text.replace(/\s+/g, " "));
          await page.getByRole("button", { name: /Show the rail/ }).click();
          check(`${size}: "Show the rail" opens it beside the map`, await page.locator("#verdict-rail").isVisible());
          await page.getByRole("button", { name: /Hide the rail/ }).click();
        }
        const header = await page.evaluate(() => {
          const h = document.querySelector('[data-testid="app-header"]');
          const vis = (el) => !!el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== "none";
          const brand = [...h.querySelectorAll("span")].find((e) => e.textContent === "Explorable");
          const label = h.querySelector('[data-testid="adversary-label"]');
          const oc = h.querySelector('[role="radio"][aria-checked="true"]');
          const overflow = h.scrollWidth > h.clientWidth + 1;
          const red = (c) => {
            const [r, g, b] = (c.match(/\d+(\.\d+)?/g) ?? []).map(Number);
            return r > 150 && r - g > 80 && r - b > 80;
          };
          const cs = getComputedStyle(oc);
          return { brand: vis(brand), label: vis(label) ? label.innerText.replace(/\s+/g, " ") : "", red: red(cs.backgroundColor) || red(cs.borderColor) || red(cs.color), overflow };
        });
        check(`${size}: the header keeps "Explorable", "Adversary" and the tier's name, and fits`, header.brand && /Adversary/.test(header.label) && /Nation-state/.test(header.label) && !header.overflow, header.label);
        check(`${size}: the selected tier is in ink, not red`, !header.red);
        const strip = await page.locator('[data-testid="timeline-strip"]').isVisible();
        check(`${size}: the timeline strip is on screen under the map`, strip);
        // The status line has its own row under the map: no hexagon under it.
        const closed = await panelLayout(page);
        check(`${size}: the status line is under the map, on no hexagon`, closed.statusUnder && closed.covered.length === 0, panelDetail(closed));
        // A block's details panel docks between the map and the rail (at
        // the map region's right edge while the rail is folded), with the
        // rail folded and open below 1200px; the map re-fits beside it: no
        // hexagon under the panel or the status line, every hexagon in view
        // or reachable by the map's scroll at its fitted size, the selected
        // one in view. Main's gutter is 16px, 24px from 1200px.
        const gutter = narrow ? 16 : 24;
        for (const railOpen of narrow ? [false, true] : [true]) {
          const where = narrow ? (railOpen ? ", rail open" : ", rail folded") : "";
          if (narrow && railOpen) await page.getByRole("button", { name: /Show the rail/ }).click();
          await page.waitForTimeout(150);
          await page.locator('[data-block-id="HW-07"]').first().click();
          await page.locator('[data-testid="block-panel"]').waitFor({ timeout: 3000 });
          await mapSettled(page);
          const p = await panelLayout(page);
          check(
            `${size}${where}: the details panel docks ${narrow && !railOpen ? "at the map region's right edge" : "between the map and the rail"}; the map re-fits, every hexagon clear of it and of the status line, in view or reachable by scrolling`,
            panelOk(p, gutter) && p.selectedVisible,
            panelDetail(p)
          );
          const tinyPanel = await tinyText(page);
          check(`${size}${where}: nothing under 12px with the panel open`, tinyPanel.length === 0, tinyPanel.slice(0, 4).join(", ") || "clean");
          if (!railOpen || !narrow) await page.screenshot({ path: `${OUT}/fit-details-${size}.png` });
          await page.keyboard.press("Escape");
          await page.locator('[data-testid="block-panel"]').waitFor({ state: "detached", timeout: 3000 });
          await mapSettled(page);
          if (narrow && railOpen) await page.getByRole("button", { name: /Hide the rail/ }).click();
        }
        // By stage: the same panel beside the matrix, which scrolls sideways
        // under it; the selected tile stays in view.
        await page.getByRole("radio", { name: "By stage", exact: true }).click();
        await page.locator("[data-matrix-body]").waitFor();
        await page.locator('[data-matrix-body] [data-block-id="DET-01"] button').click();
        await page.locator('[data-testid="block-panel"]').waitFor({ timeout: 3000 });
        await page.waitForTimeout(200);
        const ps = await panelLayout(page);
        check(`${size}: By stage, the panel docks beside the matrix; no tile under it, every tile reachable, the selected one in view`, panelOk(ps, gutter) && ps.selectedVisible, panelDetail(ps));
        await page.keyboard.press("Escape");
        await page.getByRole("radio", { name: "Map", exact: true }).click();
        await page.locator('svg[aria-label^="Defense catalogue"]').waitFor();
        await mapSettled(page);
      }
      const named = await unnamedHexes(page);
      check(`${size}, ${s.name}: every hexagon shows its name (≥10px)`, named.count > 0 && named.missing.length === 0, `${named.count} hexes, ${named.mode} labels${named.missing.length ? `; unnamed: ${named.missing.slice(0, 5).join(", ")}` : ""}`);
      const outside = await hexesOutside(page);
      const scrolls = await mapScrolls(page);
      check(
        `${size}, ${s.name}: the map fits its area, or scrolls`,
        outside.out.length === 0 || scrolls,
        outside.out.length === 0 ? `fits ${outside.area}` : `scrolls: ${outside.out.length} hexes beyond ${outside.area}, reachable by drag or scroll`
      );
      const tiny = await tinyText(page);
      check(`${size}, ${s.name}: nothing else under 12px`, tiny.length === 0, tiny.slice(0, 4).join(", ") || "clean");
      if (s.query.includes("path")) {
        const rings = await page.locator("[data-path-marks] [data-ring]").count();
        check(`${size}, ${s.name}: the path's rings and line are drawn`, rings >= 2 && (await page.locator("[data-path-line]").count()) === 1, `${rings} rings`);
      }
      if (s.query.includes("story")) {
        const bar = await barOverlaps(page);
        check(`${size}, ${s.name}: no two bar controls overlap or leave the bar`, bar.length === 0, bar.slice(0, 3).join("; ") || "clean");
        // The words sit on the strip, whole (two lines at most, not cut to one).
        const words = await page.evaluate(() => {
          const p = document.querySelector('[data-testid="strip-words"] [data-testid="timeline-caption"]');
          return p ? { clipped: p.scrollWidth > p.clientWidth + 1, text: p.textContent } : null;
        });
        check(`${size}, ${s.name}: the story's words are on the strip and not cut sideways`, !!words && !words.clipped && words.text.length > 20, words?.text?.slice(0, 50));
      }
      if (s.query.includes("panel=timeline")) {
        const caption = await page.evaluate(() => {
          const p = document.querySelector('[data-testid="timeline-panel"] p');
          return p ? { text: p.textContent, h: p.getBoundingClientRect().height, w: p.getBoundingClientRect().width } : null;
        });
        check(`${size}, ${s.name}: the chart's line is not cut off`, !!caption && caption.w > 200 && caption.h >= 16, caption ? `${Math.round(caption.w)}px wide` : "missing");
      }
      await page.screenshot({ path: `${OUT}/fit-${s.name.split(/[ ,]+/)[0].toLowerCase()}-${size}.png` });
      if (s.query === "") {
        // With no panel open, every hexagon is on screen without scrolling:
        // on a short window the strip folds to one line to make the room.
        check(`${size}, panel closed: every hexagon is on screen, no scrolling`, outside.out.length === 0 && !scrolls, outside.out.length ? `${outside.out.length} below the fold` : `fits ${outside.area}`);
        const folded = (await page.locator('[data-testid="timeline-strip"][data-folded]').count()) === 1;
        check(`${size}: the strip ${viewport.height <= 820 ? "folds to one line on a short window" : "is drawn in full"}`, folded === viewport.height <= 820);
        // Act → see: after a fund (right-click), the level, the money and the
        // last change are all on screen without scrolling the rail (or, with
        // the rail folded below 1200px, in the summary bar), and the chip at
        // the block reads at 12px however small the map is drawn.
        await page.locator('[data-block-id="DEC-01"]').first().click({ button: "right" });
        await page.waitForTimeout(300);
        const ids = viewport.width < 1200 ? ["summary-level", "summary-budget", "summary-change-what", "summary-change-result"] : ["sl-block", "budget-line", "last-change-what", "last-change-result"];
        const seen = await page.evaluate((list) =>
          list.filter((id) => {
            const el = document.querySelector(`[data-testid="${id}"]`);
            const r = el?.getBoundingClientRect();
            return !r || !r.width || r.bottom > window.innerHeight || r.top < 0;
          }), ids
        );
        check(`${size}, after a fund: the level, the money and the last change are in view${viewport.width < 1200 ? " in the summary bar" : ""}`, seen.length === 0, seen.join(", ") || "all in view");
        const tinyAfter = await tinyText(page);
        check(`${size}, after a fund: the chip and the rail stay at 12px or more`, tinyAfter.length === 0, tinyAfter.slice(0, 4).join(", ") || "clean");
        await page.locator('[data-block-id="DEC-01"]').first().focus();
        await page.keyboard.press("Backspace");
      }
    }
    check(`${size}: no console errors`, page.errors.length === 0, page.errors.join(" | ") || "clean");
    await page.closeAll();
  }
  // Zoom, as v1 had it: in grows the map (and its names), Fit returns.
  const page = await newPage({ width: 1440, height: 900 });
  await openAt(page, "");
  const width = () => page.evaluate(() => document.querySelector('svg[aria-label^="Defense catalogue"]').getBoundingClientRect().width);
  const before = await width();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(200);
  const zoomed = await width();
  const scrolls = await mapScrolls(page);
  await page.getByRole("button", { name: "Fit the map" }).click();
  await page.waitForTimeout(200);
  check("zoom in grows the map and lets it scroll; Fit returns", zoomed > before * 1.2 && scrolls && Math.abs((await width()) - before) < 2, `${Math.round(before)} → ${Math.round(zoomed)}px`);
  // The wheel zooms around the cursor: the hexagon under it stays under it.
  const hex = page.locator('[data-block-id="NET-01"] [data-hex]');
  const at = await hex.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(300);
  const after = await hex.boundingBox();
  const drift = Math.hypot(after.x + after.width / 2 - (at.x + at.width / 2), after.y + after.height / 2 - (at.y + at.height / 2));
  check("the wheel zooms the map around the cursor", after.width > at.width * 1.2 && drift < 8, `${Math.round(at.width)} → ${Math.round(after.width)}px wide, ${drift.toFixed(1)}px drift`);
  // At the size that fits, wheeling out is not the map's: it is left alone.
  await page.getByRole("button", { name: "Fit the map" }).click();
  await page.waitForTimeout(200);
  const prevented = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="map-scroll"]');
    const ev = new WheelEvent("wheel", { deltaY: 200, bubbles: true, cancelable: true, clientX: 300, clientY: 300 });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  check("…and leaves the wheel alone when the map can't zoom out further", prevented === false);
  // Dragging the map selects no text.
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(200);
  const box = await page.locator('[data-testid="map-scroll"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + 140, { steps: 6 });
  await page.mouse.up();
  check("dragging the map pans it and selects no text", (await page.evaluate(() => window.getSelection()?.toString() ?? "")) === "");
  await page.closeAll();
  console.log(`  screenshots → ${OUT}/fit-*.png`);
}

/**
 * Present mode, for the talk (SL5Con, a 1920×1080 projector): `?present=1`
 * skips the first-run box and zooms the app to 1.35; only the map, the level
 * (with who gets through) and the timeline strip; Space starts the Proactive
 * Program and pauses it, → steps it, Esc leaves.
 */
async function present() {
  console.log("\n[present] present mode at 1920×1080");
  const page = await newPage({ width: 1920, height: 1080 });
  await page.goto(`${APP}?present=1`, { waitUntil: "domcontentloaded" });
  await page.locator("[data-block-id]").first().waitFor({ timeout: 20000 });
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(600);
  check("?present=1 skips the first-run box", (await page.locator('[data-testid="intro-overlay"]').count()) === 0);
  const zoom = await page.evaluate(() => Number(getComputedStyle(document.querySelector(".sl5")).zoom));
  check("the app is zoomed to 1.35 at 1920px", Math.abs(zoom - 1.35) < 0.01, `zoom ${zoom}`);
  const fills = await page.evaluate(() => {
    const r = document.querySelector(".sl5").getBoundingClientRect();
    return { h: Math.round(r.height), w: Math.round(r.width), scroll: document.documentElement.scrollHeight > innerHeight + 1 };
  });
  check("…and exactly fills the window, without a page scrollbar", Math.abs(fills.h - 1080) <= 2 && Math.abs(fills.w - 1920) <= 2 && !fills.scroll, `${fills.w}×${fills.h}`);
  const shown = await page.evaluate(() => ({
    tabs: document.querySelectorAll('[role="radiogroup"][aria-label="Views"], [data-testid="path-toggle"]').length,
    more: document.querySelectorAll('[data-testid="rail-more"]').length,
    level: document.querySelectorAll('[data-testid="sl-block"]').length,
    ladder: document.querySelectorAll('[data-testid="tier-ladder"]').length,
    strip: document.querySelectorAll('[data-testid="timeline-strip"]').length,
    map: document.querySelectorAll('svg[aria-label^="Defense catalogue"]').length,
  }));
  check(
    "only the map, the level with who gets through, and the timeline: no views, no path toggle, no More",
    shown.tabs === 0 && shown.more === 0 && shown.level === 1 && shown.ladder === 1 && shown.strip === 1 && shown.map === 1,
    JSON.stringify(shown)
  );
  // The view bar (and its zoom) is hidden, so the map carries −, Fit, + in a
  // corner, clear of every hexagon.
  const pz = await page.evaluate(() => {
    const z = document.querySelector('[data-testid="present-zoom"]');
    if (!z) return null;
    const r = z.getBoundingClientRect();
    const hit = [...document.querySelectorAll("[data-block-id] [data-hex]")].some((h) => {
      const b = h.getBoundingClientRect();
      return Math.min(r.right, b.right) - Math.max(r.left, b.left) > 0 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 0;
    });
    const m = document.getElementById("main-view").getBoundingClientRect();
    return { hit, inside: r.left >= m.left && r.right <= m.right + 1 && r.top >= m.top - 1 };
  });
  check("present: the map has its own −, Fit, + in a corner, on no hexagon", !!pz && !pz.hit && pz.inside, JSON.stringify(pz));
  const mapW = () => page.evaluate(() => document.querySelector('svg[aria-label^="Defense catalogue"]').getBoundingClientRect().width);
  const w0 = await mapW();
  await page.locator('[data-testid="present-zoom"]').getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(200);
  const w1 = await mapW();
  await page.locator('[data-testid="present-zoom"]').getByRole("button", { name: "Fit the map" }).click();
  await page.waitForTimeout(200);
  const w2 = await mapW();
  check("present: + grows the map and Fit returns it", w1 > w0 * 1.1 && Math.abs(w2 - w0) < 2, `${Math.round(w0)} → ${Math.round(w1)} → ${Math.round(w2)}px`);
  const named = await unnamedHexes(page);
  check("every hexagon names itself (≥10px before the zoom)", named.count > 0 && named.missing.length === 0, `${named.count} hexes, ${named.mode} labels`);
  const tiny = await tinyText(page);
  check("nothing else under 12px before the zoom (16px on the projector)", tiny.length === 0, tiny.slice(0, 4).join(", ") || "clean");
  await page.screenshot({ path: `${OUT}/present.png` });
  await page.keyboard.press("Space");
  await page.locator('[data-testid="playback-bar"]').waitFor({ timeout: 5000 });
  const story = await page.locator('[data-testid="story-caption"]').innerText();
  check("Space starts the Proactive Program", /Proactive Program/.test(story));
  await page.waitForTimeout(1500);
  await page.keyboard.press("Space");
  const track = page.locator('[data-testid="playback-bar"] [role="slider"]');
  const at = await track.getAttribute("aria-valuetext");
  check("Space again pauses it", (await page.getByRole("button", { name: "Play", exact: true }).count()) === 1, at);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  const stepped = await track.getAttribute("aria-valuetext");
  check("→ steps it forward, beat by beat", stepped !== at, `${at} → ${stepped}`);
  const words = await page.locator('[data-testid="strip-words"]').innerText();
  check("the story's words are on the timeline", words.length > 20, words.slice(0, 60));
  await page.screenshot({ path: `${OUT}/present-story.png` });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => Number(getComputedStyle(document.querySelector(".sl5")).zoom));
  check("Esc leaves present mode", after === 1 && (await page.getByRole("button", { name: "Present" }).count()) === 1, `zoom ${after}`);
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  await page.closeAll();

  // The map under the zoom: pointer positions and boxes are in rendered
  // pixels, the map's scroll in CSS pixels. The wheel keeps the hexagon under
  // the cursor, a drag moves the map with the pointer (not 1.35× faster), and
  // a block's details dock beside the map, over no hexagon.
  const map = await newPage({ width: 1920, height: 1080 });
  await map.goto(`${APP}?present=1`, { waitUntil: "domcontentloaded" });
  await map.locator("[data-block-id]").first().waitFor({ timeout: 20000 });
  await map.evaluate(() => document.fonts?.ready);
  await map.waitForTimeout(600);
  const hex = map.locator('[data-block-id="NET-01"] [data-hex]');
  const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const wheelAt = centre(await hex.boundingBox());
  await map.mouse.move(wheelAt.x, wheelAt.y);
  await map.mouse.wheel(0, -400);
  await map.waitForTimeout(300);
  const zoomedBox = await hex.boundingBox();
  const drift = Math.hypot(centre(zoomedBox).x - wheelAt.x, centre(zoomedBox).y - wheelAt.y);
  check("present: the wheel zooms the map around the cursor", drift < 8, `${drift.toFixed(1)}px drift`);
  // Drag 120 rendered px each way the map has room to scroll.
  const room = await map.evaluate(() => {
    const el = document.querySelector('[data-testid="map-scroll"]');
    return { left: el.scrollLeft, right: el.scrollWidth - el.clientWidth - el.scrollLeft, up: el.scrollTop, down: el.scrollHeight - el.clientHeight - el.scrollTop };
  });
  const dx = room.right >= 100 ? -120 : 120;
  const dy = room.down >= 100 ? -120 : 120;
  const box = await map.locator('[data-testid="map-scroll"]').boundingBox();
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const before = centre(await hex.boundingBox());
  await map.mouse.move(from.x, from.y);
  await map.mouse.down();
  await map.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await map.mouse.up();
  await map.waitForTimeout(150);
  const dragged = centre(await hex.boundingBox());
  const moved = { x: dragged.x - before.x, y: dragged.y - before.y };
  check(
    "present: a drag moves the map with the pointer",
    Math.abs(moved.x - dx) < 4 && Math.abs(moved.y - dy) < 4,
    `pointer ${dx},${dy}; map ${moved.x.toFixed(1)},${moved.y.toFixed(1)}`
  );
  // A block's details: the same panel between the map and the rail, at Fit.
  await map.locator('[data-testid="present-zoom"]').getByRole("button", { name: "Fit the map" }).click();
  await mapSettled(map);
  await map.locator('[data-block-id="PER-04"]').first().click();
  const details = map.locator('[data-testid="block-panel"]');
  await details.waitFor({ timeout: 3000 });
  await mapSettled(map);
  const docked = await panelLayout(map);
  check(
    "present: a block's details dock between the map and the rail; the map re-fits, every hexagon clear of the panel and the status line, in view or reachable",
    panelOk(docked, 24) && docked.selectedVisible,
    panelDetail(docked)
  );
  const pz2 = await map.evaluate(() => {
    const z = document.querySelector('[data-testid="present-zoom"]').getBoundingClientRect();
    const p = document.querySelector('[data-testid="block-panel"]').getBoundingClientRect();
    return z.right <= p.left + 1;
  });
  check("present: the map's −/Fit/+ stays on the map, clear of the panel", pz2);
  await map.screenshot({ path: `${OUT}/present-panel.png` });
  await map.keyboard.press("Escape");
  await details.waitFor({ state: "detached", timeout: 3000 });
  check("present: Escape closes the panel first, and stays in present mode", (await map.evaluate(() => Number(getComputedStyle(document.querySelector(".sl5")).zoom))) > 1.3);
  check("present: no console errors on the map", map.errors.length === 0, map.errors.join(" | ") || "clean");
  await map.closeAll();

  // On a 1280×720 projector (no zoom there): the panel docks the same way;
  // the map, narrowed, scrolls rather than hide a block.
  const small = await newPage({ width: 1280, height: 720 });
  await small.goto(`${APP}?present=1`, { waitUntil: "domcontentloaded" });
  await small.locator("[data-block-id]").first().waitFor({ timeout: 20000 });
  await small.evaluate(() => document.fonts?.ready);
  await small.waitForTimeout(600);
  await small.locator('[data-block-id="HW-07"]').first().click();
  await small.locator('[data-testid="block-panel"]').waitFor({ timeout: 3000 });
  await mapSettled(small);
  const p720 = await panelLayout(small);
  check("present at 1280×720: the details dock between the map and the rail, over no hexagon; every hexagon in view or reachable", panelOk(p720, 24) && p720.selectedVisible, panelDetail(p720));
  await small.screenshot({ path: `${OUT}/present-panel-1280×720.png` });
  check("present at 1280×720: no console errors", small.errors.length === 0, small.errors.join(" | ") || "clean");
  await small.closeAll();
  console.log(`  screenshots → ${OUT}/present{,-story,-panel}.png`);
}

/** prefers-color-scheme: dark gets the dark palette. */
async function dark() {
  console.log("\n[dark] dark palette");
  const page = await newPage(WIDE, "dark");
  await openApp(page);
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector(".sl5")).backgroundColor);
  const lum = (bg.match(/\d+/g) ?? []).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) / 3;
  check("the app paints a dark paper", lum < 60, bg);
  await page.screenshot({ path: `${OUT}/dark-map.png` });
  await page.getByTestId("path-toggle").click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/dark-path.png` });
  await page.getByTestId("path-toggle").click();
  // The details panel and the status line, on the dark paper.
  await hoverAt(page, '[data-block-id="NET-01"] [data-hex]');
  await page.locator('[data-block-id="NET-01"]').first().click();
  await page.locator('[data-testid="block-panel"]').waitFor({ timeout: 3000 });
  await mapSettled(page);
  const panelBg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="block-panel"]')).backgroundColor);
  const panelLum = (panelBg.match(/\d+/g) ?? []).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) / 3;
  check("the details panel is on the dark paper too", panelLum < 60, panelBg);
  await page.screenshot({ path: `${OUT}/dark-panel.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: "By stage", exact: true }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/dark-stage.png` });
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  console.log(`  screenshots → ${OUT}/dark-*.png`);
  await page.closeAll();
}

/**
 * The gate must render INSTEAD of the app, not over it. The whole point is that
 * App never mounts on a narrow viewport — so assert the absence of the
 * catalogue, not just the presence of the gate text.
 */
async function gate() {
  console.log("\n[gate] desktop gate replaces the app below 768px");
  const page = await newPage(NARROW);
  await page.goto(APP, { waitUntil: "domcontentloaded" });
  await page.locator("text=Desktop required").waitFor({ timeout: 15000 });
  check("gate shown at 500px", true, "'Desktop required' present");
  check("app never mounted", (await page.locator("[data-block-id], header").count()) === 0, "no catalogue behind the gate");
  check("intro link offered", (await page.locator("a[href*='intro']").count()) > 0, "phone-readable escape hatch");
  await page.screenshot({ path: `${OUT}/gate.png` });

  // matchMedia subscription: the gate must react to a live resize both ways.
  await page.setViewportSize(WIDE);
  await page.locator("[data-block-id]").first().waitFor({ timeout: 15000 });
  check("widening mounts the app", true, "500 → 1600px");
  await page.setViewportSize(NARROW);
  await page.locator("text=Desktop required").waitFor({ timeout: 10000 });
  check("narrowing restores the gate", true, "1600 → 500px");
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  console.log(`  screenshot → ${OUT}/gate.png`);
  await page.closeAll();
}

/** The second Vite entry point. Unlike the app, it is phone-readable. */
async function intro() {
  console.log("\n[intro] standalone introduction page");
  const page = await newPage();
  await page.goto(INTRO, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 15000 });
  const text = await page.locator("body").innerText();
  check("intro renders content", text.trim().length > 200, `${text.trim().length} chars of copy`);
  check("no console errors", page.errors.length === 0, page.errors.join(" | ") || "clean");
  // The calm look, as in the app: sentence-case labels, no heavy rules, the
  // same paper.
  const look = await page.evaluate(() => {
    const caps = [...document.querySelectorAll(".cap")];
    const upper = caps.filter((el) => getComputedStyle(el).textTransform === "uppercase").length;
    const heavy = [...document.querySelectorAll("*")].filter((el) => {
      const cs = getComputedStyle(el);
      return ["Top", "Bottom"].some((s) => parseFloat(cs[`border${s}Width`]) >= 2 && cs[`border${s}Style`] === "solid" && el.getBoundingClientRect().width > 300);
    }).length;
    return { caps: caps.length, upper, heavy, paper: getComputedStyle(document.body).backgroundColor };
  });
  check("intro labels are sentence case and its rules hairlines", look.caps > 0 && look.upper === 0 && look.heavy === 0, `${look.caps} labels, ${look.upper} in capitals, ${look.heavy} heavy rules`);
  check("intro paper is the app's", look.paper === "rgb(246, 245, 241)", look.paper);
  await page.screenshot({ path: `${OUT}/intro.png` });
  const darkIntro = await newPage(WIDE, "dark");
  await darkIntro.goto(`${INTRO}#ready`, { waitUntil: "domcontentloaded" });
  await darkIntro.getByRole("heading", { level: 2 }).first().waitFor({ timeout: 15000 });
  const darkPaper = await darkIntro.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check("intro dark mode is the app's dark grey", darkPaper === "rgb(30, 31, 34)", darkPaper);
  const ready = await darkIntro.locator("main").innerText();
  check("the last slide describes today's screen (no By stage, no numbered path, no More)", /timeline/i.test(ready) && !/By stage|More ▾|1 · 2 · 3/.test(ready));
  await darkIntro.screenshot({ path: `${OUT}/intro-ready-dark.png` });
  await darkIntro.closeAll();

  // Deep links: every slide is addressable by hash. The expected slide comes
  // from the intro's own slide list, so this follows it as it changes.
  const n = SLIDES.findIndex((s) => s.slug === "the-oc-ladder");
  const target = n >= 0 ? { ...SLIDES[n], n: n + 1 } : SLIDES.length > 2 ? { ...SLIDES[2], n: 3 } : null;
  if (!target) {
    check("intro slide list readable", false, "src/intro/slides/index.ts");
  } else {
    await page.goto(`${INTRO}#${target.slug}`, { waitUntil: "domcontentloaded" });
    const landed = await page
      .getByText(target.title, { exact: false })
      .first()
      .waitFor({ timeout: 10000 })
      .then(() => true)
      .catch(() => false);
    check("hash deep-link lands on the right slide", landed, `#${target.slug} → "${target.title}"`);
    const counterText = await page
      .locator("header span")
      .filter({ hasText: /^\d+\/\d+$/ })
      .first()
      .innerText()
      .catch(() => null);
    const counter = counterText?.match(/^(\d+)\/(\d+)$/);
    check(
      "deep-linked slide is at the right position",
      !counter || Number(counter[1]) === target.n,
      counter ? `counter reads ${counter[0]}, expected ${target.n}/${counter[2]}` : "no N/M counter shown"
    );
    await page.screenshot({ path: `${OUT}/intro-deeplink.png` });
  }

  // Phone width: the intro must not be gated (only the app is desktop-only) AND
  // must actually fit.
  const phone = await newPage({ width: 390, height: 844 });
  await phone.goto(INTRO, { waitUntil: "domcontentloaded" });
  await phone.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 15000 });
  check("intro is not desktop-gated", !(await phone.locator("text=Desktop required").count()), "no gate at 390px");
  const overflow = await phone.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check("no horizontal overflow at 390px", overflow.doc <= overflow.win + 1, `scrollWidth ${overflow.doc} vs viewport ${overflow.win}`);
  await phone.screenshot({ path: `${OUT}/intro-phone.png` });
  console.log(`  screenshots → ${OUT}/intro{,-deeplink,-phone}.png`);
  await phone.closeAll();
  await page.closeAll();
}

const flows = { smoke, views, interact, story, fit, present, dark, gate, intro };

console.log(`driving ${APP}  (flows: ${toRun.join(", ")})`);
const started = Date.now();
// The flow actually executing, not `flow` (the CLI selector — which is "all" for
// a full run and would lose the attribution).
let currentFlow = toRun[0];
try {
  for (const f of toRun) {
    currentFlow = f;
    await flows[f]();
  }
} catch (err) {
  // A timeout or a failed click lands here. Report it as a failure rather than
  // an unhandled rejection, so the exit code still means something.
  console.error(`\n  FAIL ${currentFlow} threw — ${err.message.split("\n")[0]}`);
  failures++;
} finally {
  // Always: an aborted flow used to leave a headless Chromium running.
  await browser.close();
}

const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log(failures ? `\n${failures} check(s) FAILED in ${secs}s` : `\nall checks passed in ${secs}s`);
process.exit(failures ? 1 : 0);
