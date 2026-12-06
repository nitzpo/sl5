import { useEffect, useRef } from "react";
import { usePlaybackStore } from "../../timelapse/playback-store";
import { firstStory } from "../../timelapse/first-story";
import { markIntroSeen } from "../../store/intro-seen";

interface IntroOverlayProps {
  onClose: () => void;
}

/** The first-run modal, written for the people this is for: defenders
 * planning what to build. The introduction is the primary way in; a story
 * and free exploration are secondary. "Watch the 1-min story" plays the
 * Proactive Program at once: a second list to choose from was one step too
 * many (the other stories are under "Play a story" and Stories). */
export function IntroOverlay({ onClose }: IntroOverlayProps) {
  const startScript = usePlaybackStore((s) => s.startScript);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      markIntroSeen();
      onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  function dismiss() {
    markIntroSeen();
    onClose();
  }

  function playStory() {
    dismiss();
    startScript(firstStory());
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45"
      onClick={dismiss}
      data-testid="intro-overlay"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="intro-title"
        tabIndex={-1}
        className="sl5 mx-4 w-full max-w-[620px] rounded-[8px] border border-rule-2 bg-paper p-8 shadow-[0_12px_40px_rgb(0_0_0/0.18)] font-archivo text-ink outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cap">SL5 Explorable</div>
        <h1 id="intro-title" className="mt-2 text-[26px] leading-[1.15] font-semibold">
          Plan the defenses that keep a frontier model's weights out of reach.
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
          You are planning security for a frontier AI lab. Pick the defenses to fund, watch which attacker tiers they
          stop, and see what still gets through — against attackers from hobbyists to top-priority state operations,
          as AI makes each of them stronger.
        </p>

        {/* The primary path: the long-form introduction answers "why does any
            of this matter" before the simulator asks for choices. */}
        <a
          href={`${import.meta.env.BASE_URL}intro/`}
          onClick={markIntroSeen}
          data-primary="true"
          className="mt-6 flex items-center justify-between gap-3 rounded-[4px] bg-select px-5 py-4 text-on-select hover:opacity-90"
        >
          <span>
            <span className="block text-[16px] font-semibold">Start with the six-minute introduction</span>
            <span className="mt-0.5 block text-[13px] text-on-ink-2">Why model weights are a target, and how to read this tool</span>
          </span>
          <span className="text-[20px]">→</span>
        </a>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={playStory}
            title={`${firstStory().name}: ${firstStory().description}`}
            className="rounded-[3px] border border-rule-2 px-4 py-2.5 text-[14px] font-medium hover:border-ink-2"
          >
            ▶ Watch the 1-min story
          </button>
          <button type="button" onClick={dismiss} className="rounded-[3px] border border-rule-2 px-4 py-2.5 text-[14px] font-medium hover:border-ink-2">
            Explore freely
          </button>
        </div>

        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-rule pt-3 text-[13px] leading-snug">
          <dt className="font-semibold">Click a block</dt>
          <dd className="text-ink-2">to open its details beside the map: what it is, what it costs, and Fund one step. Right-click funds it one step too.</dd>
          <dt className="font-semibold">Read your level</dt>
          <dd className="text-ink-2">on the right: your security level, who still gets through, and what still gets through. A “?” there explains its words; the rest is under More.</dd>
          <dt className="font-semibold">The easiest path</dt>
          <dd className="text-ink-2">"Show the easiest attack path" over the map draws how your adversary gets in, reaches the weights and gets out, and marks the block that would stop each step.</dd>
          <dt className="font-semibold">Under the map</dt>
          <dd className="text-ink-2">the timeline shows your level over the years as AI lifts attackers, and plays the stories; Parameters sets the world you plan for.</dd>
        </dl>

        <p className="mt-5 text-[12px] text-ink-2">
          Based on{" "}
          <a href="https://www.rand.org/pubs/research_reports/RRA2849-1.html" target="_blank" rel="noopener" className="underline">
            RAND, Securing AI Model Weights
          </a>
          ,{" "}
          <a href="https://sl5.org/sl5-standard" target="_blank" rel="noopener" className="underline">
            the SL5 Standard
          </a>{" "}
          and{" "}
          <a href="https://ai-2027.com" target="_blank" rel="noopener" className="underline">
            AI 2027
          </a>
          . An illustrative model, not security guidance.
        </p>
      </div>
    </div>
  );
}
