// Present mode zooms the app with CSS zoom; the map's wheel, drag and
// scroll-into-view divide rendered pixels by it (`src/utils/css-zoom.ts`).
// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { cssZoom } from "../../src/utils/css-zoom";
import { useElementWidth } from "../../src/utils/use-element-width";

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

describe("useElementWidth", () => {
  it("reads the element's width in its own CSS pixels, under present mode's zoom too", () => {
    const zoomed = { current: box(1000, 1350) };
    expect(renderHook(() => useElementWidth(zoomed, 720)).result.current).toBeCloseTo(1000);
    const plain = { current: box(800, 800) };
    expect(renderHook(() => useElementWidth(plain, 720)).result.current).toBe(800);
    const unlaid = { current: box(0, 0) };
    expect(renderHook(() => useElementWidth(unlaid, 720)).result.current).toBe(720);
  });
});
