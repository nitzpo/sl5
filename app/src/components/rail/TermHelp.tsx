import { GLOSSARY, type TermId } from "../../model/glossary";

/**
 * A small "?" that opens the words it sits next to, in place: one line each
 * from the glossary. A click, not a hover: browser tooltips never show on a
 * projector or a touch screen. The caller owns the open state, so the
 * definitions can sit under its heading row rather than inside it.
 */
export function TermToggle({ terms, open, onToggle }: { terms: readonly TermId[]; open: boolean; onToggle: () => void }) {
  const names = terms.map((t) => GLOSSARY[t].label).join(", ");
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`${open ? "Hide" : "What is"}: ${names}`}
      title={open ? "Hide the definitions" : `What these mean: ${names}`}
      onClick={onToggle}
      data-term-toggle
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[12px] leading-none font-normal ${
        open ? "border-select bg-select text-on-select" : "border-rule-2 text-ink-2 hover:border-ink-2 hover:text-ink"
      }`}
    >
      ?
    </button>
  );
}

/** The definitions a `TermToggle` opens. */
export function TermDefinitions({ terms }: { terms: readonly TermId[] }) {
  return (
    <dl className="mb-2 flex flex-col gap-1 rounded-[3px] bg-tint px-2.5 py-1.5 text-[12px] leading-snug" data-testid="term-definitions">
      {terms.map((t) => (
        <div key={t}>
          <dt className="inline font-semibold text-ink">{GLOSSARY[t].label}: </dt>
          <dd className="inline text-ink-2">{GLOSSARY[t].definition}</dd>
        </div>
      ))}
    </dl>
  );
}
