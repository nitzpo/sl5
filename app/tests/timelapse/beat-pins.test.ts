// A story beat can pin a path (a scenario's approach, or an approach by id),
// which the map draws and the rail calls "the story's path". When the beat's
// words name the way in ("…, through the served model"), the pin must be that
// way in, or the words and the drawing disagree.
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
        if (named) expect(pinned, beat.message).toBe(named);
      });
    }
  }

  it("the Crash Program at mid-2027 and Do Nothing in 2027 pin the served model, as their words say", () => {
    const at = (id: string, year: number) => SCRIPTS.find((s) => s.id === id)!.annotations!.find((a) => a.atYear === year)!;
    expect(pinnedApproach(at("crash-program", 2027.5).highlight)).toBe("served");
    expect(pinnedApproach(at("do-nothing", 2027).highlight)).toBe("served");
  });
});
