/**
 * The simulator's terms of art, each defined once, in a line or two: listed on
 * the About page and opened in place by the rail's "?" buttons (a browser
 * tooltip never shows on a projector or a touch screen). From the defender's
 * side, and in words: no percentages.
 *
 * The introduction has its own, longer glossary (`intro/content.ts`).
 */
export interface Term {
  label: string;
  definition: string;
}

export const GLOSSARY = {
  sl: {
    label: "SL (security level)",
    definition:
      "How well your defenses hold, from SL1 to SL5. SL-n means you usually stop attackers up to OC-n this year. It counts human attackers only.",
  },
  onlyJust: {
    label: "Only just",
    definition: "You hold the level, but the strongest tier you stop sits close to the bar.",
  },
  oc: {
    label: "OC tier",
    definition:
      "How capable an attacker is, from OC1, a hobbyist with public tools, to OC5, a top-priority state operation. It describes the attacker, not you.",
  },
  contested: {
    label: "Contested",
    definition:
      "Between the two clear answers: too many of the tier's attempts get through to count it as stopped, but not most of them. “Usually fails” means you stop the tier; “usually succeeds” means it gets through.",
  },
  bar: {
    label: "The bar",
    definition:
      "When a tier counts as stopped: fewer than about one in five of its campaigns succeed (the standard bar). Advanced settings make it stricter or more lenient.",
  },
  attackVector: {
    label: "Attack vector",
    definition: "One technique an attacker can use, such as exploiting an unpatched server or bribing an employee. RAND lists 38.",
  },
  stage: {
    label: "Stage",
    definition: "Where a vector acts: getting in, reaching the weights, or getting them out. Every theft has to do all three.",
  },
  approach: {
    label: "Approach",
    definition: "A broad way of going about it: remote intrusion, an insider, physical access, the supply chain, the served model, or copying its capability through the API (distillation).",
  },
  attackPath: {
    label: "Attack path",
    definition: "One attack vector per stage, chained. For each approach the simulator finds the attacker's easiest path.",
  },
  scenario: {
    label: "Scenario",
    definition: "One attack path told as a story. Scenarios illustrate; your level counts every approach an attacker can try.",
  },
  defenseType: {
    label: "Type of defense",
    definition:
      "Hard stop: removes a step, like an air gap, and holds as AI rises. Probabilistic: lowers the odds, like monitoring or vetting, and stronger attackers erode it. Hybrid: part of each.",
  },
  researchControl: {
    label: "Research control",
    definition:
      "A defense SL5 needs that can't yet be built to that grade, such as chip-level tamper protection. It starts with research, so it takes years.",
  },
  threatFront: {
    label: "Threat front",
    definition:
      "When AI lifts an attacker by a whole tier on the techniques it helps most, such as code and credential attacks. From then on an OC-n attacker there works like OC-(n+1).",
  },
} as const satisfies Record<string, Term>;

export type TermId = keyof typeof GLOSSARY;

/** The About page's order: the level and the attacker first, then how an
 * attack is described, then the defenses. */
export const GLOSSARY_ORDER: readonly TermId[] = [
  "sl",
  "oc",
  "contested",
  "bar",
  "onlyJust",
  "attackVector",
  "stage",
  "approach",
  "attackPath",
  "scenario",
  "defenseType",
  "researchControl",
  "threatFront",
];
