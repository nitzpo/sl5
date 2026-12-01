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
 * the default AI pace, builds three-quarters toward slow, the top model on the
 * public API throughout. Stories pin the bar, AI pace and propensity, and the
 * lab serving its model; they run at the reader's build pace and under the
 * reader's serving trigger (`story-world.ts`), and their caption says so when
 * those differ.
 *
 * Planned stories (Proactive, Crash, Budget-Constrained) follow the ordering
 * rule in `plan.ts`: research on day one, the rest in half-year waves within
 * management capacity, quick wins first, the budget capping. Their start
 * years are computed, not written here.
 */
export const SCRIPTS: TimeLapseScript[] = [
  {
    id: "proactive-program",
    name: "Proactive Program",
    description: "Start now: research on day one, then the catalogue in waves, quick wins first.",
    type: "scripted",
    startYear: STORY_START,
    // A realistic, well-funded lab that starts now. Authored:
    // - Buys the whole catalogue: none of it is out of a private lab's reach in
    //   its world (neutral government help, vendors leaning in), so nothing is
    //   left out by hand; the budget decides the rest.
    // - $4,000M: the row 14 description the user accepted ("about $4B in
    //   total"). The catalogue costs more than that at the shared cost basis
    //   (risk_tolerance 0.65), so the budget leaves out what the rule reaches
    //   last (`plan.ts`; `scripts.test.ts` lists it). The user kept the budget
    //   when the Nov 2026 batch grew the catalogue (Q5), and the caption says
    //   so.
    // - 12 programmes in build at once: two for each of the catalogue's six
    //   areas (network, machine, personnel, physical, supply chain, AI). A
    //   judgement, not a source; the SL5Con question "How many major security
    //   programmes can a lab run at once?" is meant to replace it
    //   (`EngineOverrides.waveCapacity`).
    // - Neutral government help (0.5), vendors leaning in (0.6), a lab half
    //   reorganised around security (0.5): as before (D27).
    sliderOverrides: { budget_millions: 4000, org_transformation: 0.5, vendor_cooperation: 0.6, gov_cooperation: 0.5, risk_tolerance: 0.65 },
    plan: { buys: "catalogue", order: "tier", waveCapacity: 12 },
    annotations: [
      { atYear: 2026, message: "2026: today's typical lab, SL2, only just. Day one: research starts on the controls that need it, and the first twelve programmes break ground — the quick wins, the air gap, the facility. The budget stays at $4B, less than the whole catalogue costs, so the controls the plan reaches last are left out." },
      { atYear: 2027.5, message: "AI moves faster than the first wave: SL1 for now, and OC2 is still contested, through the served model. Nothing large has landed yet.", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2028, message: "The air gap, the weight enclave and custody land: back to SL2.", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2029.5, message: "The facility is up, with its zones, data diodes and behavioural monitoring: SL3, only just. OC3 now usually fails.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2030, message: "2030: SL3, and OC4 is still contested, through the served model. A quarter of the queue is still waiting for a free place.", highlight: { type: "block", id: "SRV-01" } },
      { atYear: 2031.5, message: "The research started on day one lands. It changes little: still SL3, and OC4 is still contested, through the served model.", highlight: { type: "block", id: "HW-04" } },
      { atYear: 2034, message: "Confidential computing lands on the accelerators, three and a half years after it reached the front of the queue: SL4, only just. OC5 is still contested, through physical intrusion.", highlight: { type: "block", id: "HW-07" } },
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
    plan: { buys: "catalogue", order: "tier", waveCapacity: 24, budget: "everything" },
    annotations: [
      { atYear: 2026, message: "2026: everything starts that the plan can run at once — the research, and twenty-four programmes — with the national-security community as a partner. SL2, only just." },
      { atYear: 2027.5, message: "Even so, AI moves faster for a while: SL1, and OC2 is still contested, through the served model.", highlight: { type: "chain", id: "patient-distillation" } },
      { atYear: 2028, message: "The air gap, the weight enclave and the personnel baseline land: SL2.", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2028.5, message: "Two-person integrity lands and the personnel controls mature: SL3, only just. OC3 now usually fails.", highlight: { type: "block", id: "PER-02" } },
      { atYear: 2029.5, message: "The facility is up: still SL3, and OC4 is still contested, through the served model.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2030, message: "2030: SL3, and OC4 is still contested, through the served model. The hardened serving interface, queued behind the quick wins, is months away.", highlight: { type: "block", id: "SRV-01" } },
      { atYear: 2030.5, message: "The hardened serving interface lands: SL4, only just. OC5 is still contested, through the served model.", highlight: { type: "block", id: "SRV-01" } },
      { atYear: 2031.5, message: "The research started on day one lands: still SL4, and OC5 is still contested, now through physical intrusion.", highlight: { type: "block", id: "HW-04" } },
      { atYear: 2033.5, message: "Every programme has landed, $4.8B in all. It stays SL4 to the end: OC5 is still contested.", highlight: { type: "block", id: "HW-05" } },
    ],
  },
  {
    id: "government-led",
    name: "Government-led programme",
    description: "A national-security programme from day one: the government's partnership, cleared people and sites first, then the rest of the catalogue.",
    type: "scripted",
    startYear: STORY_START,
    // The story set had no government-led programme (Notion row 46). Designed
    // from the sources, not toward a result. Authored:
    // - A full national-security partnership from the start
    //   (gov_cooperation 1). RAND 2024: "Realizing all SL5 measures will likely
    //   require assistance from the national security community"
    //   (rand_full.txt L2630). It makes the government-dependent links strong
    //   (PER-03, SC-08, PHY-11, PHY-12) and shortens facility, clearance and
    //   guard builds the most (B2: RR-A4827-1's national-priority schedule,
    //   "about 14 months" with "staff ... drawn from existing cleared
    //   personnel").
    // - Those government-dependent controls go first in the queue
    //   (`plan.governmentFirst`): a programme the government leads starts with
    //   what only it can supply. Read from the data (`governmentDependent`).
    // - The money for all of it (`plan.budget: "everything"`, computed from
    //   the data). RR-A4827-1's national-priority scenario is limited by
    //   schedule and scarce expertise ("cannot be substantially accelerated
    //   through additional funding alone"), not by money; that the government
    //   funds the whole catalogue is the authored reading of it.
    // - 24 programmes in build at once, as the Crash Program: programme staff
    //   come from existing cleared personnel (RR-A4827-1). Authored.
    // - Vendors building for it (0.8): the national security community vets
    //   suppliers (RAND 2024: "provides a short list of highly trusted
    //   providers", L5359), but chip roadmaps stay the vendors'. A lab run
    //   inside a national-security framework (0.9). Both authored, as the
    //   Crash Program's.
    // Same plan rule as the others (`plan.ts`); research on day one.
    sliderOverrides: { org_transformation: 0.9, vendor_cooperation: 0.8, gov_cooperation: 1, risk_tolerance: 0.65 },
    plan: { buys: "catalogue", order: "tier", waveCapacity: 24, budget: "everything", governmentFirst: true },
    annotations: [
      { atYear: 2026, message: "2026: a national-security programme from day one. What only the government can make whole starts first — vetting through its clearance system, the facility builds on its sites, the protective force and government response, trusted suppliers — with the research beside them, and twenty-four programmes in build at once." },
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
      { atYear: 2026, message: "2026: today's typical lab and no plan beyond it — we deploy only after each threat lands." },
      { atYear: 2027, message: "Nothing has happened to us yet, so nothing gets funded. The budget is intact and so is the exposure." },
      { atYear: 2027.5, message: "Network probe detected — scrambling to deploy firewall controls" },
      { atYear: 2028, message: "Distillation through the API is detected: the serving channel gets its defenses, late", highlight: { type: "block", id: "AI-07" } },
      { atYear: 2028.5, message: "Breach attempt. Starting the air-gap project — it won't be in before 2030", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2029, message: "Insider incident. Personnel controls start, but AI capability is already strong: SL1, and OC2 is still contested" },
      { atYear: 2030, message: "2030: the first of what it bought is in, a step behind: SL1, and OC2 is still contested." },
      { atYear: 2030.5, message: "AI-specific controls started too late — they won't land before 2033", highlight: { type: "block", id: "AI-01" } },
      { atYear: 2031.5, message: "The facility is up and the air gap and the SOC have matured: SL2, only just. OC3 is still contested.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2034, message: "The AI-insider controls it started in 2030 are finally in. They change little: still SL2, and OC3 is still contested.", highlight: { type: "block", id: "AI-01" } },
    ],
  },
  {
    id: "budget-constrained",
    name: "Budget-Constrained",
    description: "$200M limit. Buy the best value first, by the engine's own ranking.",
    type: "scripted",
    startYear: STORY_START,
    // The best value under $200M, by a rule: what the rail's "Next defense to
    // fund" would buy, one move after another, from today's typical lab in
    // 2026, against the tier it is trying to hold next, until nothing
    // affordable moves a number (`greedy-plan.ts`; 13 programmes, $193M).
    // `scripts.test.ts` checks this list is still what that computes. Started
    // in waves at Proactive's capacity (12 at once): a normal lab's.
    sliderOverrides: { budget_millions: 200, org_transformation: 0.4, risk_tolerance: 0.65 },
    plan: {
      buys: ["DEC-01", "PHY-03", "PER-01", "PER-06", "PER-02", "PER-09", "PHY-10", "CUS-01", "SRV-01", "PER-03", "NET-06", "HW-05", "SC-04"],
      order: "listed",
      waveCapacity: 12,
    },
    annotations: [
      { atYear: 2026, message: "2026: a $200M cap. It buys what the next-defense ranking picks, best value per dollar first, until nothing affordable moves a number: thirteen programmes, $193M." },
      { atYear: 2027, message: "Deception, mantraps and custody land first: SL2, only just. OC2 now usually fails.", highlight: { type: "block", id: "DEC-01" } },
      { atYear: 2028.5, message: "AI lifts OC2 past it through remote intrusion: SL1, and OC2 is still contested.", highlight: { type: "chain", id: "zero-day-cascade" } },
      { atYear: 2029, message: "The hardened serving interface lands, and it is back on the bar against OC2. No air gap, no facility, no hardware encryption: every structural control is out of reach.", highlight: { type: "block", id: "SRV-01" } },
      { atYear: 2031, message: "Everything it bought has matured, and it ends right on the bar against OC2: about one campaign in five gets through, as AI peaks." },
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
      { atYear: 2027, message: "AI capability strong — today's probabilistic defenses are eroding: SL1, and OC2 is still contested, through remote intrusion.", highlight: { type: "chain", id: "patient-distillation" } },
      { atYear: 2028.5, message: "AI capability very strong — OC3 attackers get through on several approaches" },
      { atYear: 2030, message: "Full AI capability, nothing added: SL1, and OC2 is still contested. A real decline, not a collapse." },
      { atYear: 2032, message: "After 2030 the model's AI curve is at the top of its scale, so with nothing added the picture stops moving: still SL1, and OC2 is still contested." },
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
    ],
  },
];
