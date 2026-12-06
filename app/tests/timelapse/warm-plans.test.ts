// Planning the threat-ordered stories ahead of need (D34): the display-only
// decimal style never re-plans them, and the idle warm-up plans them in the
// worlds the race and playback ask for.
import { describe, it, expect } from "vitest";
import { SCRIPTS } from "../../src/timelapse/scripts";
import { scheduleOptionsFor, storySchedule, storySliderOverrides } from "../../src/timelapse/plan";
import { storyWorld } from "../../src/timelapse/story-world";
import { warmStoryPlans, whenIdle } from "../../src/timelapse/warm-plans";
import { DEFAULT_SLIDERS } from "../../src/engine/defaults";
import type { Sliders } from "../../src/engine/types";
import { loadBlocks, loadModel } from "../load-data";

const model = loadModel();
const proactive = SCRIPTS.find((s) => s.id === "proactive-program")!;

describe("planning the stories ahead of need", () => {
  it("the decimal style, display only, never re-plans a story", () => {
    const blocks = loadBlocks();
    const own = storySliderOverrides(proactive, blocks);
    const slide = storySchedule(proactive, blocks, scheduleOptionsFor({ ...DEFAULT_SLIDERS, ...own, sl_progress: "slide" } as Sliders, undefined, { model }));
    const jump = storySchedule(proactive, blocks, scheduleOptionsFor({ ...DEFAULT_SLIDERS, ...own, sl_progress: "jump" } as Sliders, { slProgress: "jump" }, { model }));
    expect(jump).toBe(slide);
  });

  it("warms the threat-ordered stories in the reader's world and the world each plays in", () => {
    const blocks = loadBlocks();
    const sliders = { ...DEFAULT_SLIDERS, ai_propensity: 0.9 } as Sliders;
    warmStoryPlans({ blocks, model, sliders, modelServedExternally: true });
    for (const s of SCRIPTS.filter((x) => x.plan?.order === "threat")) {
      const readers = scheduleOptionsFor({ ...sliders, ...storySliderOverrides(s, blocks) }, undefined, { model, modelServedExternally: true });
      const played = storyWorld(s, { sliders }, blocks);
      const playing = scheduleOptionsFor(played.sliders, undefined, { model, modelServedExternally: played.modelServedExternally });
      // Two worlds (the story pins misalignment, the reader's is 0.9), each
      // planned once: asked again, the same plans come back.
      const a = storySchedule(s, blocks, readers);
      const b = storySchedule(s, blocks, playing);
      expect(a).not.toBe(b);
      expect(storySchedule(s, blocks, readers)).toBe(a);
      expect(storySchedule(s, blocks, playing)).toBe(b);
    }
  });

  it("runs its task once, later, and can be cancelled", async () => {
    let ran = 0;
    whenIdle(() => ran++);
    const cancel = whenIdle(() => ran++);
    cancel();
    expect(ran).toBe(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(ran).toBe(1);
  });
});
