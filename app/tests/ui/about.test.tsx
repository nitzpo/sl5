// @vitest-environment jsdom
//
// The "?" button opens the About page: what this is, who made it, the code.
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AboutOverlay, REPO_URL } from "../../src/components/overlays/AboutOverlay";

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
});
