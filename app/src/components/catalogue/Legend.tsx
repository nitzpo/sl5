import type { ReactNode } from "react";
import type { BlockState, DefenseType } from "../../engine/types";
import { STATES, STATE_WORDS, TYPE_WORDS } from "../../model/names";
import { useUiStore } from "../../store/ui";
import { useScore } from "../../store/derived";
import { HexGlyph, HourglassIcon } from "../marks/Marks";

const TYPES: DefenseType[] = ["hard_stop", "probabilistic", "hybrid"];
/** One line per type, for the key. */
const TYPE_DEFS: Record<DefenseType, string> = {
  hard_stop: "stops the attack outright once built, and holds as AI rises",
  probabilistic: "makes the attack less likely to work; erodes against stronger attackers",
  hybrid: "part hard stop, part probabilistic",
};
const STATE_DEFS: Record<BlockState, string> = {
  not_started: "nothing built yet",
  investing: "money committed, design under way",
  implementing: "being built; counts for part of its effect",
  deployed: "built and in force",
  mature: "in force and run as routine",
};

/** A small hexagon: the map's own glyph, so the legend matches what's drawn. */
function MiniHex({ type = "hard_stop", state = null, planned = null, neutral = false }: { type?: DefenseType; state?: BlockState | null; planned?: BlockState | null; neutral?: boolean }) {
  return (
    <svg width="16" height="18" viewBox="-9 -10 18 20" aria-hidden="true" className="shrink-0" style={neutral ? { filter: "grayscale(1)" } : undefined}>
      <HexGlyph cx={0} cy={0} r={8.5} type={type} state={state} planned={planned} stroke={1.4} />
    </svg>
  );
}

function Item({ glyph, label, testId }: { glyph: ReactNode; label: string; testId?: string }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap" data-testid={testId}>
      {glyph}
      <span>{label}</span>
    </span>
  );
}

/** A row of the key: the glyph, its name, and one line on what it means. */
function KeyRow({ glyph, name, def }: { glyph: ReactNode; name: string; def: string }) {
  return (
    <>
      <span className="flex items-center justify-center">{glyph}</span>
      <span className="font-semibold text-ink">{name}</span>
      <span>{def}</span>
    </>
  );
}

/**
 * The legend: one line that matches what the map draws — colour is the type
 * of defense, fill is how far it is built (all five states), the hourglass
 * is "start now", and hatching is "set but not built" (on the line only while
 * some block is) — and a Key with a one-line definition of each, the path's
 * marks and the relation lines.
 */
export function Legend() {
  const open = useUiStore((s) => s.keyOpen);
  const setOpen = useUiStore((s) => s.setKeyOpen);
  const score = useScore();
  const hatched = score.budgetExceededIds.size + score.dependencyUnmetIds.size > 0;
  return (
    <div className="flex flex-col gap-1.5 text-[12px] text-ink-2" aria-label="Legend" role="group">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2.5" data-testid="legend-types">
          {TYPES.map((t) => (
            <Item key={t} glyph={<MiniHex type={t} state="deployed" />} label={TYPE_WORDS[t].toLowerCase()} />
          ))}
        </span>
        <span className="flex items-center gap-[3px] whitespace-nowrap" data-testid="legend-states">
          {STATES.map((st) => (
            <span key={st} title={STATE_WORDS[st]}>
              <MiniHex state={st} neutral />
            </span>
          ))}
          <span className="ml-1">not started → mature</span>
        </span>
        {hatched && <Item glyph={<MiniHex state="not_started" planned="deployed" neutral />} label="set, not built" testId="legend-planned" />}
        <Item glyph={<HourglassIcon size={12} />} label="start now" testId="legend-start-now" />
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
        <div id="legend-key" className="grid max-w-[760px] grid-cols-[22px_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 rounded-[3px] border border-rule bg-paper p-2.5 leading-snug" data-testid="legend-key">
          <span className="col-span-3 text-[12px] font-semibold text-ink">Colour: the type of defense</span>
          {TYPES.map((t) => (
            <KeyRow key={t} glyph={<MiniHex type={t} state="deployed" />} name={TYPE_WORDS[t]} def={TYPE_DEFS[t]} />
          ))}
          <span className="col-span-3 mt-1 text-[12px] font-semibold text-ink">Fill: how far it is built</span>
          {STATES.map((st) => (
            <KeyRow key={st} glyph={<MiniHex state={st} neutral />} name={STATE_WORDS[st]} def={STATE_DEFS[st]} />
          ))}
          <KeyRow
            glyph={<MiniHex state="not_started" planned="deployed" neutral />}
            name="Hatched"
            def="set further than it is built: past your budget, or waiting on a block it needs"
          />
          <span className="col-span-3 mt-1 text-[12px] font-semibold text-ink">Marks</span>
          <KeyRow glyph={<HourglassIcon size={13} />} name="Start now" def="a long build: start it now to have it in time" />
          <KeyRow
            glyph={
              <svg width="20" height="10" viewBox="0 0 20 10" aria-hidden="true">
                <path d="M1 5 H16" stroke="var(--relation)" strokeWidth="1.6" />
                <path d="M14 2 L18 5 L14 8 Z" fill="var(--relation)" />
              </svg>
            }
            name="Requires"
            def="on hover, or while its details are open: it cannot be deployed before the block the arrow comes from"
          />
          <KeyRow
            glyph={
              <svg width="20" height="10" viewBox="0 0 20 10" aria-hidden="true">
                <path d="M1 5 H19" stroke="var(--relation)" strokeWidth="1.2" strokeDasharray="3 2" />
              </svg>
            }
            name="Enhances"
            def="on hover, or while its details are open: it makes the other block stronger"
          />
          <span className="col-span-3 mt-1 text-[12px] font-semibold text-ink">The easiest attack path (when shown)</span>
          <span className="col-span-3">
            <PathMarkKey long />
          </span>
        </div>
      )}
    </div>
  );
}

/** The path's four marks, as drawn on the map. */
export function PathMarkKey({ long = false }: { long?: boolean }) {
  const ring = (stroke: string, width: number, dash?: string) => (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <path d="M8 1.5 L13.6 4.75 L13.6 11.25 L8 14.5 L2.4 11.25 L2.4 4.75 Z" fill="none" stroke={stroke} strokeWidth={width} strokeDasharray={dash} />
    </svg>
  );
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="path-key">
      <span className="flex items-center gap-1 whitespace-nowrap" title="Built, it would stop this step of the path">
        {ring("var(--signal)", 1.8, "3 2")} {long ? "would stop a step if built" : "would stop it"}
      </span>
      <span className="flex items-center gap-1 whitespace-nowrap" title="Built, and it stops this step">
        {ring("var(--ink)", 2.2)} stops it
      </span>
      <span className="flex items-center gap-1 whitespace-nowrap" title="No block stops this step outright; this one does the most against it">
        {ring("var(--signal)", 1)} {long ? "nothing stops it outright; this does the most" : "does the most"}
      </span>
      <span className="flex items-center gap-1 whitespace-nowrap" title="Already built and slowing this step">
        {ring("var(--ink-3)", 1)} {long ? "already slows it" : "slows it"}
      </span>
    </span>
  );
}
