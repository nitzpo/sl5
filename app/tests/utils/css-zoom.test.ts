// Present mode zooms the app with CSS zoom; the map's wheel, drag and card
// placement divide rendered pixels by it (`src/utils/css-zoom.ts`).
import { describe, it, expect } from "vitest";
import { cssZoom } from "../../src/utils/css-zoom";

const box = (offsetWidth: number, rendered: number) =>
  ({ offsetWidth, getBoundingClientRect: () => ({ width: rendered }) }) as unknown as HTMLElement;

describe("cssZoom", () => {
  it("is rendered pixels per CSS pixel", () => {
    expect(cssZoom(box(1000, 1350))).toBeCloseTo(1.35);
    expect(cssZoom(box(800, 800))).toBe(1);
  });

  it("is 1 for an element with no layout (jsdom, or not yet drawn)", () => {
    expect(cssZoom(box(0, 0))).toBe(1);
    expect(cssZoom(box(500, 0))).toBe(1);
  });
});
