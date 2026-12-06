// A story beat can pin a path (a scenario's approach, or an approach by id),
// which the map draws and the rail calls "the story's path". The beat's words
// must name that way in ("…, through the served model"), or the reader sees a
// path drawn that nothing on screen explains, or words and drawing disagree.
import { describe, it, expect } from "vitest";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { loadModel } from "../load-data";

const model = loadModel();
const approachIds = new Set(model.approaches.map((a) => a.id));

/** The way in a beat's words name after "through". */
const WORDS: [RegExp, string][] = [
  [/through the served model/, "served"],
  [/through remote intrusion/, "remote"],
  [/through physical intrusion/, "physical"],
  [/through (an )?insider/, "insider"],
  [/through the supply chain/, "supply_chain"],
  [/through distillation/, "capability_copy"],
];

function pinnedApproach(h: { type: string; id: string } | undefined): string | null {
  if (!h) return null;
  if (h.type === "approach") return h.id;
  if (h.type === "chain") return model.scenarios.find((s) => s.id === h.id)?.approach ?? null;
  return null;
}

describe("story beats that pin a path", () => {
  for (const script of SCRIPTS) {
    for (const beat of script.annotations ?? []) {
      const h = beat.highlight;
      if (!h || h.type === "block") continue;
      it(`${script.id} ${beat.atYear}: pins a real approach, the one its words name`, () => {
        const pinned = pinnedApproach(h);
        expect(pinned, `${h.type} ${h.id}`).not.toBeNull();
        expect(approachIds.has(pinned!), pinned!).toBe(true);
        const named = WORDS.find(([re]) => re.test(beat.message))?.[1];
        expect(named, `${beat.message}: names no way in`).toBeDefined();
        expect(pinned, beat.message).toBe(named);
      });
    }
  }

  it("the Crash Program in late 2026 and Do Nothing in mid-2026 pin the served model, as their words say", () => {
    const at = (id: string, year: number) => SCRIPTS.find((s) => s.id === id)!.annotations!.find((a) => a.atYear === year)!;
    expect(pinnedApproach(at("crash-program", 2026.75).highlight)).toBe("served");
    expect(pinnedApproach(at("do-nothing", 2026.5).highlight)).toBe("served");
  });

  it("Budget-Constrained in mid-2028 pins the served model, the way in that holds OC2 then (it said remote intrusion until Dec 2026)", () => {
    const beat = SCRIPTS.find((s) => s.id === "budget-constrained")!.annotations!.find((a) => a.atYear === 2028.5)!;
    expect(pinnedApproach(beat.highlight)).toBe("served");
  });
});
