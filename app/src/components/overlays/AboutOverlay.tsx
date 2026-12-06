import { useEffect, useRef } from "react";
import { versionsHref } from "../layout/versions-link";
import { GLOSSARY, GLOSSARY_ORDER } from "../../model/glossary";

export const REPO_URL = "https://github.com/nitzpo/sl5";

/** The "?" page: what this is, how to use it, the words it uses, where the
 * code and the other versions are, and, small at the bottom, who made it.
 * The first-run box is for a first visit; this is for coming back to. */
export function AboutOverlay({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const base = import.meta.env.BASE_URL;

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const link = "font-semibold underline underline-offset-2 hover:text-ink";
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45" onClick={onClose} data-testid="about-overlay">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        tabIndex={-1}
        className="sl5 mx-4 max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-[8px] border border-rule-2 bg-paper p-8 font-archivo text-ink shadow-[0_12px_40px_rgb(0_0_0/0.18)] outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h1 id="about-title" className="text-[24px] leading-tight font-semibold">
            About SL5 Explorable
          </h1>
          <button type="button" onClick={onClose} aria-label="Close" className="h-8 w-8 shrink-0 rounded-full border border-rule-2 text-[16px] hover:border-ink-2">
            ×
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 text-[15px] leading-relaxed text-ink-2">
          <p>
            A simulator for planning how a frontier AI lab keeps its model weights out of attackers' hands. You choose
            which defenses to build, and it shows which attackers they usually stop, from hobbyists to top-priority state
            operations, what still gets through, and how that changes as AI makes attackers stronger.
          </p>
          <p>
            It is built on RAND's <i>Securing AI Model Weights</i> (2024): its attack vectors, its attacker tiers OC1–OC5
            and its security levels SL1–SL5, together with the SL5 Standard. It is an illustrative model, not security
            guidance. Its numbers are judgements, so it shows them in words on purpose.
          </p>
        </div>

        <h2 className="mt-6 text-[16px] font-semibold">How to use it</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-relaxed text-ink-2">
          <li>The map shows every defense, grouped by kind, in rows from the outside in: getting in, reaching the weights, getting them out. Point at one and the line under the map names it, with its cost. Click it and its details open beside the map, with Fund one step; right-click funds a step too.</li>
          <li>On the right: your security level, which attackers get through, and their easiest way in. Each “?” there opens what its words mean.</li>
          <li>Under the map, the timeline shows your level over the years, the stories in your world, and the earliest SL5 if everything started now. Click it for the full chart.</li>
          <li>Parameters sets the world you plan for: how fast AI improves, government and vendor help, your budget, and whether your top model is on a public API.</li>
          <li>“Play a story”, or Stories at the top, plays one minute from 2026 to 2035. Present shows the map, your level and the timeline in large type, for a talk.</li>
        </ul>

        <h2 className="mt-6 text-[16px] font-semibold">The words it uses</h2>
        <dl className="mt-2 flex flex-col border-t border-rule" data-testid="glossary">
          {GLOSSARY_ORDER.map((id) => (
            <div key={id} className="grid grid-cols-[150px_1fr] gap-x-4 border-b border-rule py-2 text-[14px] leading-snug">
              <dt className="font-semibold text-ink">{GLOSSARY[id].label}</dt>
              <dd className="text-ink-2">{GLOSSARY[id].definition}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex flex-col gap-2 text-[15px] text-ink-2">
          <p>
            New here? Start with the{" "}
            <a href={`${base}intro/`} className={link}>
              six-minute introduction
            </a>
            . The code, the data and the full method, with its sources, are on{" "}
            <a href={REPO_URL} target="_blank" rel="noreferrer" className={link}>
              GitHub
            </a>
            . This is version 2;{" "}
            <a href={versionsHref(base)} className={link}>
              all versions
            </a>{" "}
            are listed on the project page.
          </p>
        </div>

        <p className="mt-6 border-t border-rule pt-3 text-[12px] text-ink-2" data-testid="about-credit">
          Made by Nitzan Pomerantz
        </p>
      </div>
    </div>
  );
}
