// @vitest-environment jsdom
//
// The "?" button opens the About page: what this is, who made it, the code.
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { AboutOverlay, REPO_URL } from "../../src/components/overlays/AboutOverlay";
import { IntroOverlay } from "../../src/components/overlays/IntroOverlay";
import { InstrumentMap } from "../../src/intro/demos/InstrumentMap";

afterEach(() => cleanup());

describe("About page", () => {
  it("says what this is, who made it, and links the code, intro and versions", () => {
    let closed = false;
    render(<AboutOverlay onClose={() => (closed = true)} />);
    expect(screen.getByRole("dialog", { name: "About SL5 Explorable" })).toBeTruthy();
    expect(screen.getByText(/Made by Nitzan/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "GitHub" }).getAttribute("href")).toBe(REPO_URL);
    expect(screen.getByRole("link", { name: "six-minute introduction" }).getAttribute("href")).toMatch(/intro\/$/);
    expect(screen.getByRole("link", { name: "all versions" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(closed).toBe(true);
  });

  it("says a click opens a block's details beside the map, and pointing names it on the line under it", () => {
    render(<AboutOverlay onClose={() => {}} />);
    const text = screen.getByRole("dialog", { name: "About SL5 Explorable" }).textContent ?? "";
    expect(text).toMatch(/details open beside the map, with Fund one step; right-click funds a step too/);
    expect(text).toMatch(/the line under the map names it/);
    expect(text).not.toMatch(/\bcard\b|⋯/);
  });
});

describe("the first-run box and the intro's last slide", () => {
  it("describe the details panel beside the map, not a card", () => {
    render(<IntroOverlay onClose={() => {}} />);
    const box = screen.getByTestId("intro-overlay").textContent ?? "";
    expect(box).toMatch(/Click a block\s*to open its details beside the map/);
    expect(box).not.toMatch(/\bcard\b|⋯/);
    cleanup();
    render(<InstrumentMap />);
    expect(screen.getByText(/Click it and its details open beside the map/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\bcard\b|⋯/);
  });
});
