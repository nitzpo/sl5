import type { TimeLapseScript } from "./types";

/**
 * Every story starts now, from today's typical lab (the 2026 baseline), and
 * reads forward as a plan rather than a missed chance (the user, 29 Nov 2026,
 * Notion row 15: "Change: 2026. Each story starts from today's typical lab, so
 * the stories read as a plan, not a missed chance"). The axis still starts in
 * 2024; stories play 2026 → 2035.
 */
export const STORY_START = 2026;

/**
 * The stories' authored choices, each with its reason. Nothing here was chosen
 * for the date or level it produces (D28/D29); the captions below state what
 * the engine computes, and `tests/store/story-and-saved-posture.test.ts`
 * checks each claim against the rail.
 *
 * Every captioned number is for a reader on the defaults: the standard bar,
 * the default AI pace, AI rising after 2030, builds three-quarters toward
 * slow, the top model on the public API throughout. Stories pin the bar, AI
 * pace, AI after 2030 and propensity, and the lab serving its model; they run
 * at the reader's build pace and under the reader's serving trigger
 * (`story-world.ts`), and their caption says so when those differ.
 *
 * To rewrite them after the numbers move, run `npm run story-trace`
 * (`scripts/story-trace.ts`): each story's arc month by month and every
 * caption checked against it. The claims the tests read are the level ("SL2"),
 * "only just", "OCn now usually fails", "OCn is (still) contested", the way in
 * after an OC ("…, through the served model"), "$X spent", a "$X budget" or
 * "$X cap", and that a highlighted block "lands" or "is in" by its beat.
 *
 * Planned stories (Proactive, Crash, Budget-Constrained) follow the ordering
 * rule in `plan.ts`: research on day one, the rest in half-year waves within
 * management capacity, the budget capping. Proactive and the Crash Program buy
 * in today's order (lower SL tier first, quick wins first) and start
 * threat-first: every half-year the free places go to what most cuts the
 * lowest tier still getting through and the lab's own model (D34).
 * Budget-Constrained starts its own list in order. Their start years are
 * computed, in the world each story is scored in, not written here.
 */
export const SCRIPTS: TimeLapseScript[] = [
  {
    id: "proactive-program",
    name: "Proactive Program",
    description: "Start now with $4B: research on day one, then the catalogue in waves, whatever best closes today's ways in first. $4B does not buy all of it.",
    type: "scripted",
    startYear: STORY_START,
    // A realistic, well-funded lab that starts now. Authored:
    // - Buys the whole catalogue: none of it is out of a private lab's reach in
    //   its world (neutral government help, vendors leaning in), so nothing is
    //   left out by hand; the budget decides the rest.
    // - $4,000M: the row 14 description the user accepted ("about $4B in
    //   total"). The catalogue costs more than that at the shared cost basis
    //   (risk_tolerance 0.65), so the budget leaves out what today's order
    //   reaches last (`plan.ts`; `scripts.test.ts` lists it): eighteen controls in
    //   Dec 2026, confidential computing among them. The user kept the budget
    //   when the Nov 2026 batch grew the catalogue (Q5), and the captions say
    //   so: on the public API it ends at SL3, where the same plan with the
    //   money for everything holds SL4 from 2034 (`scripts.test.ts`).
    // - 12 programmes in build at once: two for each of the catalogue's six
    //   areas (network, machine, personnel, physical, supply chain, AI). A
    //   judgement, not a source; the SL5Con question "How many major security
    //   programmes can a lab run at once?" is meant to replace it
    //   (`EngineOverrides.waveCapacity`).
    // - Neutral government help (0.5), vendors leaning in (0.6), a lab half
    //   reorganised around security (0.5): as before (D27).
    sliderOverrides: { budget_millions: 4000, org_transformation: 0.5, vendor_cooperation: 0.6, gov_cooperation: 0.5, risk_tolerance: 0.65 },
    // - Threat-first start order (D34): the same controls bought, started
    //   in the order the threat in its world asks for.
    plan: { buys: "catalogue", order: "threat", waveCapacity: 12 },
    annotations: [
      { atYear: 2026, message: "2026: today's typical lab, SL2, only just. A $4B budget buys the catalogue tier by tier and leaves the last eighteen controls out. Research starts on day one; after that, every half-year the free places go to whatever best closes the way in attackers are using now, and the lab's own model going rogue counts too." },
      { atYear: 2026.5, message: "AI moves faster than the first wave: SL1 for now, and OC2 is contested, through the served model. Deception and the device ban lift it back to SL2 for two months at the turn of the year.", highlight: { type: "approach", id: "served" } },
      { atYear: 2027.08, message: "Back to SL1, and OC2 is contested again, through the served model. The air gap and the serving defenses have been building since day one; the facility breaks ground in mid-2027.", highlight: { type: "approach", id: "served" } },
      { atYear: 2027.75, message: "The air gap lands, with the personnel programmes and the kill-switches. Serving the model to the public stays outside it: still SL1, and OC2 is still contested, through the served model.", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2028.5, message: "Mid-2028: the weight enclave and the serving channel's outbound defense are in: SL2, only just, and it holds from here. OC2 now usually fails. For OC3 the easiest way in is now distillation, copying the model through its public API: OC3 is contested, through distillation.", highlight: { type: "approach", id: "capability_copy" } },
      { atYear: 2030, message: "2030: the facility is up, two and a half years after it broke ground: SL2. OC3 is still contested, through distillation, which only research can close. $3.5B spent.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2032.17, message: "Chip-level tamper protection lands, six years after its research started: it waited on the hardware root of trust, started in mid-2028. Still SL2, and OC3 is still contested, through distillation.", highlight: { type: "block", id: "HW-04" } },
      { atYear: 2032.75, message: "Distillation-resistant serving lands, research the plan started on day one: SL3. OC3 now usually fails; OC4 is still contested.", highlight: { type: "block", id: "SRV-03" } },
      { atYear: 2034, message: "It ends at SL3, and OC4 is still contested, through the supply chain. $3.9B spent. With the money for what it left out, the same plan would hold SL4 from 2034." },
    ],
  },
  {
    id: "crash-program",
    name: "Crash Program",
    description: "The same plan with twice the capacity, the money for all of it and national-security help.",
    type: "scripted",
    startYear: STORY_START,
    // "Proactive plus": the most a lab could put behind the same rule.
    // Authored:
    // - Buys the whole catalogue, like Proactive.
    // - The money for all of it: its budget is what the whole catalogue costs
    //   at the shared cost basis, computed from the data
    //   (`plan.budget: "everything"`, `storySliderOverrides` in plan.ts), so
    //   the budget leaves nothing out however the catalogue grows (the user,
    //   Nov 2026, Q5).
    // - 24 programmes in build at once, twice Proactive's: the national-
    //   security partnership brings cleared programme staff, not only money.
    // - The partnership RAND says SL5 needs (gov_cooperation 0.9), vendors
    //   building for it (0.8), a lab reorganised around security (0.9): as
    //   before (D27).
    sliderOverrides: { org_transformation: 0.9, vendor_cooperation: 0.8, gov_cooperation: 0.9, risk_tolerance: 0.65 },
    plan: { buys: "catalogue", order: "threat", waveCapacity: 24, budget: "everything" },
    annotations: [
      { atYear: 2026, message: "2026: today's typical lab, SL2, only just. The research and twenty-four programmes start at once, with the national-security community as a partner and a $5.4B budget, enough for the whole catalogue. Every half-year after that, the free places go to whatever best closes the way in attackers are using now, and the lab's own model going rogue counts too." },
      { atYear: 2026.75, message: "Even so, AI moves faster for a while: SL1, and OC2 is contested, through the served model.", highlight: { type: "approach", id: "served" } },
      { atYear: 2026.92, message: "Weight custody, deception and the device ban land: SL2 again, only just. OC2 now usually fails. OC3 is contested, now through distillation. In mid-2027 AI catches up once more, for three months.", highlight: { type: "block", id: "CUS-01" } },
      { atYear: 2027.75, message: "The air gap, the weight enclave and the personnel programmes land together, and the facility is already up: SL2. OC2 now usually fails. OC3 is still contested, through distillation.", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2030, message: "2030: $4.6B spent. The accelerators' root of trust and confidential computing came in last autumn: SL3, only just. OC3 now usually fails. OC4 is still contested, through distillation.", highlight: { type: "block", id: "HW-07" } },
      { atYear: 2033.25, message: "Hardened serving at public scale lands, months after distillation-resistant serving: SL4, only just. OC5 is still contested, through distillation. Every programme is in: $5.4B spent.", highlight: { type: "block", id: "SRV-02" } },
      { atYear: 2034.5, message: "It holds SL4 to the end, only just. OC5 is still contested, through distillation. Off the public API from 2028, the same programme would hold SL5 from mid-2029." },
    ],
  },
  {
    id: "reactive-ciso",
    name: "Reactive CISO",
    description: "Deploy defenses only after threats materialize. Always a step behind.",
    type: "scripted",
    startYear: STORY_START,
    // The same incident-by-incident story as before, two years later: it
    // started in 2024 and now starts in 2026, so every reaction moves by two
    // years, as Notion row 15 put it ("A lab starting now lands every
    // milestone about 2 years later"). Its order is the incidents', not a
    // rule. Funded to what its own plan costs at the shared basis (~$1,880M of
    // $1,950M), so the only failure mode left is lateness.
    sliderOverrides: { budget_millions: 1950, org_transformation: 0.3, risk_tolerance: 0.65 },
    deployments: [
      // After the first network probe, mid-2027: patching, identity and the
      // network controls that can be bought off the shelf.
      { blockId: "END-01", startYear: 2027.5 },
      { blockId: "IAM-01", startYear: 2027.5 },
      { blockId: "NET-02", startYear: 2027.5 },
      { blockId: "NET-03", startYear: 2027.5 },
      { blockId: "NET-04", startYear: 2027.5 },
      // Physical after an insider scare, 2028. PER-01 (the personnel
      // baseline) is finally started here too: it gates PER-02/03/04/06.
      { blockId: "PHY-01", startYear: 2028 },
      { blockId: "PHY-08", startYear: 2028 },
      { blockId: "PER-01", startYear: 2028 },
      { blockId: "PER-02", startYear: 2028 },
      // Distillation through the API is detected: the serving channel gets its
      // defenses.
      { blockId: "AI-07", startYear: 2028 },
      { blockId: "AI-08", startYear: 2028 },
      // The air gap and a real SOC after a breach attempt.
      { blockId: "NET-01", startYear: 2028.5 },
      { blockId: "DET-01", startYear: 2028.5 },
      // Personnel programme after an insider event.
      { blockId: "PER-03", startYear: 2029 },
      { blockId: "PER-04", startYear: 2029 },
      { blockId: "PER-08", startYear: 2029 },
      { blockId: "CUS-01", startYear: 2029 },
      // AI-specific very late. PER-06 gates AI-01 and AI-06, so it comes first.
      { blockId: "PER-06", startYear: 2030 },
      { blockId: "AI-04", startYear: 2030 },
      { blockId: "AI-06", startYear: 2030 },
      { blockId: "AI-01", startYear: 2030.5 },
      // Hardware even later. HW-05 needs no prerequisite; HW-09 and KEY-01
      // (which require the HW-01 foundation this budget never funds) are left
      // out rather than shipped as blocks permanently capped to implementing.
      { blockId: "HW-05", startYear: 2031 },
    ],
    annotations: [
      { atYear: 2026, message: "2026: today's typical lab, SL2, only just, and no plan beyond it. We deploy only after each threat lands." },
      { atYear: 2026.5, message: "AI moves first: SL1, and OC2 is contested, through the served model. Nothing has happened to us yet, so nothing gets funded.", highlight: { type: "approach", id: "served" } },
      { atYear: 2027.5, message: "A network probe is detected. We scramble to deploy patching, identity and network controls." },
      { atYear: 2028, message: "Distillation through the API is detected: the serving channel gets its defenses, late.", highlight: { type: "block", id: "AI-07" } },
      { atYear: 2028.5, message: "A breach attempt. We start the air-gap project. It won't be in before 2030.", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2029, message: "An insider incident. Personnel controls start, but AI is already strong: SL1, and OC2 is still contested, through the served model." },
      { atYear: 2030, message: "2030: the first of what it bought is in, a step behind. $1.6B spent: still SL1, and OC2 is still contested." },
      { atYear: 2030.5, message: "AI-specific controls start too late. They won't land before 2033.", highlight: { type: "block", id: "AI-01" } },
      { atYear: 2031.5, message: "The facility is up, and the air gap and the SOC have matured. Still SL1: OC2 is still contested, through the served model. Off the public API it would be SL2 by now.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2034, message: "The AI-insider controls it started in 2030 are finally in. They change little: still SL1, and OC2 is still contested, through the served model. $1.9B spent.", highlight: { type: "block", id: "AI-01" } },
    ],
  },
  {
    id: "budget-constrained",
    name: "Budget-Constrained",
    description: "$200M of new security money in all, about $20M a year: well below a typical lab. Buy the best value first, by the engine's own ranking.",
    type: "scripted",
    startYear: STORY_START,
    // The best value under $200M, by a rule: what the rail's "Next defense to
    // fund" would buy, one move after another, from today's typical lab in
    // 2026, against the tier it is trying to hold next, until nothing
    // affordable moves a number (`greedy-plan.ts`; 13 programmes, $195M in
    // Dec 2026).
    // `scripts.test.ts` checks this list is still what that computes. Started
    // in waves at Proactive's capacity (12 at once): a normal lab's. $200M is
    // a total, like every budget here: about $20M a year over the story's
    // 2026–2035 (about $40M a year if spent by 2030), well below the $1B over
    // five years, about $200M a year, a typical lab has for new programmes
    // (engine/defaults.ts; the user kept it, Dec 2026).
    sliderOverrides: { budget_millions: 200, org_transformation: 0.4, risk_tolerance: 0.65 },
    plan: {
      buys: ["DEC-01", "PHY-08", "PER-01", "PER-06", "PHY-03", "PER-02", "AI-07", "PER-09", "SRV-01", "CUS-01", "PHY-10", "PHY-12", "PER-03"],
      order: "listed",
      waveCapacity: 12,
    },
    annotations: [
      { atYear: 2026, message: "2026: today's typical lab, SL2, only just, and a $200M cap. It buys what the next-defense ranking picks, best value per dollar first, until nothing affordable moves a number: thirteen programmes, $195M." },
      { atYear: 2026.75, message: "AI moves faster than the first programmes: SL1, and OC2 is contested, through the served model.", highlight: { type: "approach", id: "served" } },
      { atYear: 2028.5, message: "The serving channel's outbound defense lands: $195M spent, all it will spend. Still SL1, and OC2 is still contested, through the served model.", highlight: { type: "approach", id: "served" } },
      { atYear: 2030.5, message: "Mid-2030: everything it bought has matured. Still SL1, and OC2 is still contested, through the served model. The air gap, the facility and hardware encryption are out of its reach.", highlight: { type: "approach", id: "served" } },
      { atYear: 2034, message: "It ends at SL1, and OC2 is still contested, now through distillation. Off the public API from 2028, it would have been SL2 in 2030." },
    ],
  },
  {
    id: "do-nothing",
    name: "Do Nothing",
    description: "No new defenses. Watch AI erode today's.",
    type: "scripted",
    startYear: STORY_START,
    initialBlockStates: {},
    deployments: [],
    annotations: [
      { atYear: 2026, message: "2026: today's typical lab, SL2, only just, and no plan to add to it. We just watch." },
      { atYear: 2026.5, message: "AI lifts the attackers and today's probabilistic defenses erode: SL1, and OC2 is contested, through the served model.", highlight: { type: "approach", id: "served" } },
      { atYear: 2030, message: "2030, nothing added: still SL1, and OC2 is still contested, now through remote intrusion. A real decline, not a collapse.", highlight: { type: "chain", id: "zero-day-cascade" } },
      { atYear: 2032.75, message: "AI keeps rising after 2030, more slowly, so the slide goes on: SL1, only just. Even OC1 is getting close to the bar." },
      { atYear: 2034.5, message: "Still SL1, only just. Had AI levelled off in 2030, it would have stayed where it was then." },
    ],
  },
  {
    id: "current-state",
    name: "Your Current Config",
    description: "Advance time on your existing defense posture.",
    type: "passthrough",
    startYear: STORY_START,
    annotations: [
      { atYear: 2026, message: "2026: your current posture, held fixed while time advances." },
      { atYear: 2027, message: "AI capability strong — check which probabilistic defenses are eroding" },
      { atYear: 2028, message: "AI capability very strong — are your hard stops in place?" },
      { atYear: 2031, message: "AI keeps rising after 2030, more slowly, so a posture held fixed keeps slipping." },
    ],
  },
];
