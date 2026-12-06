// The query parameters that open a given screen (for links and the talk
// deck's screenshots), and that every other parameter survives stripping.
import { describe, it, expect } from "vitest";
import { parseUrlState } from "../../src/store/url-params";
import { useUiStore } from "../../src/store/ui";

describe("url state", () => {
  it("reads the view, the panel, the fold and a paused story", () => {
    expect(parseUrlState("?view=stage&panel=timeline&more=1&story=proactive-program&at=2030")).toEqual({
      state: { view: "matrix", panel: "timeline", more: true, story: "proactive-program", at: 2030 },
      rest: "",
    });
    expect(parseUrlState("?view=map&panel=parameters&more=0").state).toEqual({ view: "clusters", panel: "parameters", more: false });
  });

  it("reads the attack path toggle", () => {
    expect(parseUrlState("?path=1").state).toEqual({ path: true });
    expect(parseUrlState("?path=0&view=stage")).toEqual({ state: { path: false, view: "matrix" }, rest: "" });
  });

  it("ignores values it doesn't know, and keeps unrelated parameters", () => {
    const { state, rest } = parseUrlState("?view=grid&panel=race&at=soon&utm_source=deck");
    expect(state).toEqual({});
    expect(rest).toBe("?utm_source=deck");
  });

  it("leaves an empty query alone", () => {
    expect(parseUrlState("")).toEqual({ state: {}, rest: "" });
  });
});

describe("the default screen", () => {
  it("is the map, with the panel closed and no attack path drawn", () => {
    const s = useUiStore.getState();
    expect(s.catalogueView).toBe("clusters");
    expect(s.panel).toBeNull();
    expect(s.showPath).toBe(false);
    expect(s.detailId).toBeNull();
  });
});
