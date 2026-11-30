// Slide 14: where things are on the simulator's one screen, as a labelled
// schematic. Numbers on the drawing match the list beside it. Follows the
// layout since the calm pass (Nov 2026): the map first, a three-part rail
// with More, and the Timeline and Parameters panel under the map.

const STEPS = [
  { n: 1, title: "Set the scene", body: "Pick the year and the adversary tier you plan against. OC4 is the default." },
  {
    n: 2,
    title: "Build your posture",
    body: "The catalogue opens as a map: each category's defenses around the model weights. Click a defense to advance it; right-click steps back. By stage lays them out by attack stage and numbers the easiest attack path still open: 1 get in, 2 reach the weights, 3 get out.",
  },
  {
    n: 3,
    title: "Read the verdict",
    body: "Your level in one sentence, who gets through (each attacker tier, in words) and what still gets through. The next defense to fund, the budget and the rest are under More.",
  },
  {
    n: 4,
    title: "Watch it over time",
    body: "Under the map, the Timeline shows your level over the years as AI lifts the attackers, and plays the stories. Parameters sets the world you plan for: AI pace, cooperation, budget, serving.",
  },
  { n: 5, title: "Look closer", body: "Approaches, one lane each, and the race of lead times against the threat front." },
];

function Badge({ n }: { n: number }) {
  return (
    <span className="mono inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center bg-ink text-[12px] font-semibold text-paper">
      {n}
    </span>
  );
}

function Box({ n, label, className = "", children }: { n?: number; label: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={`relative border border-ink p-2 ${className}`}>
      <div className="flex items-center gap-1.5">
        {n && <Badge n={n} />}
        <span className="cap text-ink">{label}</span>
      </div>
      {children}
    </div>
  );
}

/** A few hexagons, some built (filled), standing for a category. */
function Hexes({ filled }: { filled: number[] }) {
  return (
    <div className="flex gap-[3px]">
      {[0, 1, 2].map((k) => (
        <svg key={k} width={14} height={16} viewBox="0 0 14 16" aria-hidden="true">
          <path d="M7 1 L13 4.5 L13 11.5 L7 15 L1 11.5 L1 4.5 Z" fill={filled.includes(k) ? "var(--ink)" : "none"} stroke="var(--ink)" strokeWidth={1} />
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
        aria-label="A schematic of the simulator's screen: a header with the year and adversary tier; the catalogue as a map of defenses around the model weights, with a By stage view that numbers the attack path; under it a panel with the Timeline and Parameters; a rail on the right with your security level, who gets through, what still gets through, and More; and tabs for approaches and the race."
        className="text-ink"
      >
        <div className="grid gap-2">
          <Box n={1} label="Year · adversary">
            <div className="mt-2 flex items-center gap-2">
              <span className="h-[2px] flex-1 bg-ink" />
              <span className="mono text-[12px] text-ink-2">OC1 OC2 OC3</span>
              <span className="mono border border-signal px-1 text-[12px] text-signal-ink">OC4</span>
              <span className="mono text-[12px] text-ink-3">OC5</span>
            </div>
          </Box>
          <div className="grid grid-cols-[1.6fr_1fr] gap-2">
            <div className="grid gap-2">
              <Box n={2} label="Map · By stage">
                <div className="mt-2 grid grid-cols-3 items-center gap-2">
                  <Hexes filled={[0]} />
                  <span className="mx-auto flex h-[54px] w-[54px] items-center justify-center rounded-full bg-ink text-[12px] leading-tight text-paper">
                    weights
                  </span>
                  <Hexes filled={[1, 2]} />
                  <Hexes filled={[]} />
                  <span className="mono text-center text-[12px] text-signal-ink">1 · 2 · 3</span>
                  <Hexes filled={[2]} />
                </div>
              </Box>
              <Box n={4} label="Timeline · Parameters">
                <svg viewBox="0 0 120 26" className="mt-1.5 block h-[26px] w-full" aria-hidden="true" preserveAspectRatio="none">
                  <polyline points="0,20 30,19 55,14 75,10 120,8" fill="none" stroke="var(--ink)" strokeWidth={1.5} />
                  <polyline points="0,8 40,10 80,13 120,14" fill="none" stroke="var(--signal)" strokeWidth={1.5} />
                </svg>
              </Box>
            </div>
            <Box n={3} label="Verdict">
              <span className="display mt-1 block text-[28px]">SL2</span>
              <span className="mt-1 block text-[12px] leading-tight text-ink-2">Who gets through</span>
              <span className="mt-1 block h-[4px] w-4/5 bg-ink" />
              <span className="mt-1 block h-[4px] w-3/5 bg-signal" />
              <span className="mt-2 block text-[12px] leading-tight text-ink-2">What still gets through</span>
              <span className="mt-1 block h-[4px] w-4/5 bg-rule-2" />
              <span className="mt-2 block border-t border-rule pt-1 text-[12px] text-ink-2">More ▾</span>
            </Box>
          </div>
          <Box n={5} label="Approaches · Race" />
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
