/**
 * The CSS zoom an element is drawn at: rendered pixels per CSS pixel.
 *
 * Present mode zooms the whole app (`zoom` on its root, see
 * `use-present-mode.ts`). Under a zoom, pointer positions (`clientX`) and
 * `getBoundingClientRect()` are in rendered pixels, while `scrollLeft`,
 * `clientWidth` and CSS `left`/`top` stay in the element's own CSS pixels.
 * Divide a rendered offset by this before mixing it with those. It is 1 when
 * nothing is zoomed.
 *
 * Measured against `offsetWidth` (border box, scrollbar included), the same
 * box `getBoundingClientRect()` measures, so a scrollbar does not skew it.
 */
export function cssZoom(el: HTMLElement): number {
  const css = el.offsetWidth;
  if (!css) return 1;
  const k = el.getBoundingClientRect().width / css;
  return Number.isFinite(k) && k > 0 ? k : 1;
}
