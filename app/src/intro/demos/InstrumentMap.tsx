// Slide 14: where things are on the simulator's one screen, as a labelled
// schematic. Numbers on the drawing match the list beside it. It describes the
// screen in general terms (the map's layout and its marks keep changing): a
// header with the year and the adversary, the map of defenses, your level on
// the right, and the timeline under the map.

const STEPS = [
  { n: 1, title: "Set the scene", body: "Pick the year and the adversary tier you plan against. OC4, a leading state cyber agency, is the default." },
  {
    n: 2,
    title: "Build your posture",
    body: "The map holds every defense, grouped by kind around the model weights, in rows by the stage of an attack it acts at. Point at a defense and the line under the map names it, with its cost. Click it and its details open beside the map: what it does, what it costs and how long it takes, and Fund one step; right-click funds a step too. The attacker's easiest path can be shown on it when you want it.",
  },
  {
    n: 3,
    title: "Read your level",
    body: "On the right: your security level, which attacker tiers you usually stop, and what still gets through. A “?” beside a heading says what its words mean.",
  },
  {
    n: 4,
    title: "Watch it over time",
    body: "Under the map, the timeline shows your level over the years as AI lifts the attackers, the stories as faint lines, and the earliest year SL5 could hold if everything started now. Play a story to watch one minute from 2026 to 2035. Parameters sets the world you plan for: AI pace, cooperation, budget, serving.",
  },
];

function Badge({ n }: { n: number }) {
  return (
    <span className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full border border-rule-2 text-[12px] font-semibold text-ink-2">
      {n}
    </span>
  );
}

function Box({ n, label, className = "", children }: { n?: number; label: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={`relative rounded-[4px] border border-rule-2 p-2 ${className}`}>
      <div className="flex items-center gap-1.5">
        {n && <Badge n={n} />}
        <span className="cap">{label}</span>
      </div>
      {children}
    </div>
  );
}

/** A few hexagons, some built (filled), standing for a group of defenses. */
function Hexes({ filled }: { filled: number[] }) {
  return (
    <div className="flex gap-[3px]">
      {[0, 1, 2].map((k) => (
        <svg key={k} width={14} height={16} viewBox="0 0 14 16" aria-hidden="true">
          <path d="M7 1 L13 4.5 L13 11.5 L7 15 L1 11.5 L1 4.5 Z" fill={filled.includes(k) ? "var(--mid)" : "none"} stroke="var(--ink-3)" strokeWidth={1} />
        </svg>
      ))}
    </div>
  );
}

export function InstrumentMap() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:gap-12">
      <div
        role="img"
        aria-label="A schematic of the simulator's screen: a header with the year and the adversary tier; the map of defenses around the model weights; your security level, who gets through and what still gets through on the right; and under the map the timeline of your level over the years, with the stories."
        className="text-ink"
      >
        <div className="grid gap-2">
          <Box n={1} label="Year · adversary">
            <div className="mt-2 flex items-center gap-2">
              <span className="h-px flex-1 bg-rule-2" />
              <span className="text-[12px] text-ink-2">OC1 OC2 OC3</span>
              <span className="rounded-[3px] bg-select px-1 text-[12px] text-on-select">OC4</span>
              <span className="text-[12px] text-ink-3">OC5</span>
            </div>
          </Box>
          <div className="grid grid-cols-[1.6fr_1fr] gap-2">
            <div className="grid gap-2">
              <Box n={2} label="The map">
                <div className="mt-2 grid grid-cols-3 items-center gap-2">
                  <Hexes filled={[0]} />
                  <span className="mx-auto flex h-[54px] w-[54px] items-center justify-center rounded-full bg-select text-[12px] leading-tight text-on-select">
                    weights
                  </span>
                  <Hexes filled={[1, 2]} />
                  <Hexes filled={[]} />
                  <span />
                  <Hexes filled={[2]} />
                </div>
              </Box>
              <Box n={4} label="The timeline">
                <svg viewBox="0 0 120 26" className="mt-1.5 block h-[26px] w-full" aria-hidden="true" preserveAspectRatio="none">
                  <polyline points="0,14 30,13 60,11 90,7 120,6" fill="none" stroke="var(--mid)" strokeWidth={1} />
                  <polyline points="0,18 30,19 55,20 120,20" fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
                  <line x1={60} x2={60} y1={0} y2={26} stroke="var(--signal)" strokeWidth={1} />
                </svg>
              </Box>
            </div>
            <Box n={3} label="Your level">
              <span className="display mt-1 block text-[28px]">SL2</span>
              <span className="mt-1 block text-[12px] leading-tight text-ink-2">Who gets through</span>
              <span className="mt-1 block h-[4px] w-4/5 rounded-full bg-ink-3" />
              <span className="mt-1 block h-[4px] w-3/5 rounded-full bg-signal" />
              <span className="mt-2 block text-[12px] leading-tight text-ink-2">What still gets through</span>
              <span className="mt-1 block h-[4px] w-4/5 rounded-full bg-rule-2" />
            </Box>
          </div>
        </div>
      </div>

      <ol className="space-y-3">
        {STEPS.map((s) => (
          <li key={s.n} className="grid grid-cols-[20px_1fr] gap-x-3 border-t border-rule pt-2">
            <Badge n={s.n} />
            <div>
              <p className="text-[16px] font-semibold text-ink">{s.title}</p>
              <p className="text-[14px] leading-[1.5] text-ink-2">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
