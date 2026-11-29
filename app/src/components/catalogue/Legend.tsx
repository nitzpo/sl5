import type { ReactNode } from "react";
import { useUiStore } from "../../store/ui";
import { TypeBar } from "../marks/Marks";

function Item({ glyph, label, title }: { glyph: ReactNode; label: string; title?: string }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap" title={title}>
      {glyph}
      <span>{label}</span>
    </span>
  );
}

function StateSwatch({ fill, mature }: { fill: number; mature?: boolean }) {
  return (
    <span className="relative inline-block h-[13px] w-[13px] overflow-hidden rounded-[2px] border border-ink-3 bg-paper" aria-hidden="true">
      <span className="absolute inset-x-0 bottom-0 bg-ink-2" style={{ height: `${fill * 100}%` }} />
      {mature && <span className="absolute inset-[2px] rounded-[1px] border border-paper" />}
    </span>
  );
}

function TypeSwatch({ type }: { type: "hard_stop" | "probabilistic" | "hybrid" }) {
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      <TypeBar type={type} width={5} height={14} fill={`var(--type-${type === "hard_stop" ? "hard" : type === "probabilistic" ? "prob" : "hyb"})`} />
    </span>
  );
}

/**
 * The legend on one short line (how built a block is, choke points, start
 * now) and a Key button for the rest: the three defense types, not funded,
 * and, in By stage, the path marks.
 */
export function Legend({ paths = true }: { paths?: boolean }) {
  const open = useUiStore((s) => s.keyOpen);
  const setOpen = useUiStore((s) => s.setKeyOpen);
  return (
    <div className="flex flex-col gap-1.5 text-[12px] text-ink-2" aria-label="Legend" role="group">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1 whitespace-nowrap" title="Not started, investing, implementing, deployed">
          <StateSwatch fill={0} />
          <StateSwatch fill={0.2} />
          <StateSwatch fill={0.4} />
          <StateSwatch fill={1} />
          <span className="ml-0.5">not started → built</span>
        </span>
        <Item
          glyph={
            <span className="flex h-[15px] min-w-[15px] items-center justify-center rounded-[2px] border border-signal px-[2px] text-[12px] leading-none text-signal-ink" aria-hidden="true">
              3
            </span>
          }
          label="choke point"
          title="On the easiest path of this many approaches"
        />
        <Item
          glyph={<span className="h-0 w-0 border-t-[9px] border-l-[9px] border-t-ink-2 border-l-transparent" aria-hidden="true" />}
          label="start now"
          title="A long build: start it now to have it in time"
        />
        <button
          type="button"
          aria-expanded={open}
          aria-controls="legend-key"
          onClick={() => setOpen(!open)}
          className="whitespace-nowrap text-ink underline decoration-rule-2 underline-offset-2 hover:decoration-ink"
        >
          {open ? "Hide key" : "Key"}
        </button>
      </div>
      {open && (
        <div id="legend-key" className="flex flex-wrap items-center gap-x-4 gap-y-1" data-testid="legend-key">
          <Item glyph={<TypeSwatch type="hard_stop" />} label="hard stop" title="Stops the attack outright when it is in place" />
          <Item glyph={<TypeSwatch type="probabilistic" />} label="probabilistic" title="Makes the attack less likely to work" />
          <Item glyph={<TypeSwatch type="hybrid" />} label="hybrid" title="Partly a hard stop, partly probabilistic" />
          <span className="flex items-center gap-1 whitespace-nowrap">
            <StateSwatch fill={1} mature />
            <span>mature</span>
          </span>
          <Item glyph={<span className="inline-block h-[13px] w-[17px] rounded-[2px] border border-dashed border-ink-2" aria-hidden="true" />} label="not funded, or waiting on another block" />
          {paths && (
            <>
              <Item
                glyph={
                  <span className="flex gap-[2px]" aria-hidden="true">
                    {[1, 2, 3].map((n) => (
                      <span key={n} className="flex h-[15px] w-[15px] items-center justify-center rounded-full bg-signal-ink text-[12px] leading-none font-semibold text-paper">
                        {n}
                      </span>
                    ))}
                  </span>
                }
                label="the easiest attack path: get in, reach the weights, get out"
              />
              <Item
                glyph={<span className="inline-block h-[13px] w-[17px] rounded-[2px] border border-dashed border-signal" aria-hidden="true" />}
                label="a gap: nothing built stops that step yet"
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
