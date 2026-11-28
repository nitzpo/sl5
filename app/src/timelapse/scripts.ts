import type { TimeLapseScript } from "./types";

export const SCRIPTS: TimeLapseScript[] = [
  {
    id: "proactive-program",
    name: "Proactive Program",
    description: "Start early: the SL3–SL4 groundwork first, then the top-tier build.",
    type: "scripted",
    // A realistic, well-funded lab that took RAND's 2024 report seriously. It
    // builds the SL3–SL4 programme first (2024–25), starts the research-gated
    // controls and the hardened serving interface once the SL5 Standard and
    // RAND's SL3 guidance exist (2026.5), and breaks ground on the SL5 facility
    // in 2027. No special government partnership (gov_cooperation 0.5, neutral).
    //
    // Same 49 programmes and budget as the Crash Program (~$3,890M of $4,000M at
    // risk_tolerance 0.65, nothing unfunded); only the timing and the world differ.
    //
    // What it buys (second review, Nov 2026, D28; serving rescope, Nov 2026;
    // scripts.test.ts): SL2 contesting SL3 through 2027, SL3 when the hardware
    // root of trust, the weight keys and the inference-channel defenses are in
    // (2028), the hardened serving interface (engineering, not research: RAND
    // RR-A4827-1) in 2029.5, and SL3 most of the way to SL4 in 2030 — OC4 still
    // contested through the served model — because the facility and the
    // research-gated controls are still being built. The user's intuition, an
    // input to test and not a target (D29): "SL4 by 2030 ... probably not 100%,
    // maybe 80–90%". Past 2030 (the axis runs to 2035): the facility lands in
    // 2031, which makes it SL4, only just, right on the bar (OC4 at 0.19999
    // against 0.2); the research-gated controls started in 2026.5 are in by
    // mid-2032 (OC4 about 0.19). It holds SL4 to 2035, with OC5 still contested
    // through an armed break-in on the hardware.
    sliderOverrides: { budget_millions: 4000, org_transformation: 0.5, vendor_cooperation: 0.6, gov_cooperation: 0.5, risk_tolerance: 0.65 },
    deployments: [
      // 2024 — the SL3–SL4 groundwork and every cheap quick win.
      { blockId: "HW-01", startYear: 2024 },
      { blockId: "HW-03", startYear: 2024 },
      { blockId: "PER-01", startYear: 2024 },
      { blockId: "IAM-01", startYear: 2024 },
      { blockId: "END-01", startYear: 2024 },
      { blockId: "CFG-01", startYear: 2024 },
      { blockId: "DET-01", startYear: 2024 },
      { blockId: "SW-01", startYear: 2024 },
      { blockId: "CUS-01", startYear: 2024 },
      { blockId: "GOV-01", startYear: 2024 },
      { blockId: "PER-08", startYear: 2024 },
      { blockId: "PHY-03", startYear: 2024 },
      { blockId: "PER-06", startYear: 2024 },
      { blockId: "PER-02", startYear: 2024 },
      // 2024.5 — weight isolation, the weight keys, the inference channel.
      { blockId: "NET-01", startYear: 2024.5 },
      { blockId: "NET-02", startYear: 2024.5 },
      { blockId: "AI-07", startYear: 2024.5 },
      { blockId: "NET-04", startYear: 2024.5 },
      { blockId: "KEY-01", startYear: 2024.5 },
      { blockId: "PER-03", startYear: 2024.5 },
      { blockId: "NET-07", startYear: 2024.5 },
      { blockId: "DEC-01", startYear: 2024.5 },
      { blockId: "AI-11", startYear: 2024.5 },
      // 2025 — confidential computing, monitoring, vetting, supply chain.
      { blockId: "HW-07", startYear: 2025 },
      { blockId: "AI-01", startYear: 2025 },
      { blockId: "PHY-04", startYear: 2025 },
      { blockId: "HW-05", startYear: 2025 },
      { blockId: "PHY-07", startYear: 2025 },
      { blockId: "SC-08", startYear: 2025 },
      { blockId: "AI-09", startYear: 2025 },
      { blockId: "PER-04", startYear: 2025 },
      { blockId: "PER-09", startYear: 2025 },
      { blockId: "SC-04", startYear: 2025 },
      { blockId: "AI-06", startYear: 2025.5 },
      { blockId: "AI-04", startYear: 2025.5 },
      { blockId: "HW-09", startYear: 2025.5 },
      { blockId: "NET-03", startYear: 2025.5 },
      // 2026.5 — the research-gated controls, once the SL5 Standard names them,
      // and the hardened serving interface with them.
      { blockId: "SRV-01", startYear: 2026.5 },
      { blockId: "AI-10", startYear: 2026.5 },
      { blockId: "ACA-01", startYear: 2026.5 },
      { blockId: "AI-02", startYear: 2026.5 },
      // 2027 — the SL5 build: facility, emanations, one-way links, chip-level hardware.
      { blockId: "PHY-01", startYear: 2027 },
      { blockId: "PHY-02", startYear: 2027 },
      { blockId: "PHY-06", startYear: 2027 },
      { blockId: "NET-05", startYear: 2027 },
      { blockId: "NET-06", startYear: 2027 },
      { blockId: "HW-06", startYear: 2027 },
      { blockId: "HW-04", startYear: 2027 },
      { blockId: "PHY-08", startYear: 2028.5 },
    ],
    annotations: [
      { atYear: 2024, message: "2024: the groundwork starts — identity, patching, custody, dual authorization, the hardware root of trust. Nothing aimed at the top tier yet." },
      { atYear: 2025, message: "The quick wins land first — identity, patching, custody, dual authorization — before any long project finishes" },
      { atYear: 2026.5, message: "The new standards name the controls that still need research: AI-control protocols, verified access control, decorrelated review. They start now, five to six years out. The hardened serving interface starts with them; it needs engineering, not research, and takes about three years.", highlight: { type: "block", id: "AI-10" } },
      { atYear: 2027, message: "The top-tier build breaks ground: a SCIF-grade facility, emanation shielding, one-way links, chip-level tamper protection.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2028, message: "The hardware root of trust lands and unlocks the weight keys, and the inference-channel defenses are in: SL3, OC3 now usually fails — only just.", highlight: { type: "block", id: "KEY-01" } },
      { atYear: 2029, message: "The curve flattens: AI lifts state actors on the served model about as fast as defenses land.", highlight: { type: "block", id: "SRV-01" } },
      { atYear: 2029.5, message: "The hardened serving interface lands. Still SL3: OC4 is still contested, through the served model.", highlight: { type: "block", id: "SRV-01" } },
      { atYear: 2030, message: "$3.9B, 49 programmes: SL3, most of the way to SL4. OC4 is still contested, through the served model, and the facility and the research-gated controls are still being built.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2031, message: "The facility is up: SL4, only just, right on the bar. OC5 is still contested, through an armed break-in that gets to the hardware.", highlight: { type: "block", id: "PHY-01" } },
      { atYear: 2032.5, message: "The controls that needed research, started in 2026, are in at last. They change little: still SL4, only just, and OC5 is still contested.", highlight: { type: "block", id: "AI-10" } },
    ],
  },
  {
    id: "crash-program",
    name: "Crash Program",
    description: "Everything at once from 2024, with national-security help. As far as the catalogue goes.",
    type: "scripted",
    // "Proactive plus": the most aggressive plan the catalogue allows, and not a
    // realistic one. Every programme starts at once in 2024, including the
    // research-gated controls (before the SL5 Standard existed), and the lab has
    // the national-security partnership RAND says SL5 needs (gov_cooperation 0.9:
    // a cleared workforce, state counter-intelligence) and reorganises around
    // security (org_transformation 0.9).
    //
    // The plan is SIZED to the budget: 49 programmes cost ~$3,890M at the shared
    // risk_tolerance 0.65 basis (`min + (1 - rt) * (max - min)`), against the
    // $4,000M cap. Nothing is left unfunded. About a third of it ($1,395M) is
    // PHY-01, the building; about $1,000M is the five research-required controls
    // it builds (HW-04, HW-06, ACA-01, AI-02, AI-10), and $55M the hardened
    // serving interface (SRV-01), which is engineering since the serving rescope.
    //
    // What it buys (second review, Nov 2026, D28; serving rescope, Nov 2026):
    // SL3 when the air gap lands (2026.5), SL4 once confidential computing
    // lands and the hardened serving interface has matured (2028.5), and SL4
    // close to SL5 in 2030 — no further. Four attack steps had no top-tier
    // counter (air-gap bridging, hardware penetration after a break-in,
    // weight-scale output through the API, the own model's manipulation and
    // covert channels). The B1 gap review (Nov 2026) added the air-gap transfer
    // regime (NET-08), which this plan predates and does not build; the served
    // model's API exit, which limits it, stays open by the sources' own account.
    //
    // The schedule is staged so the half-year steps hold the line against OC4
    // (scripts.test.ts): campaign success may drift up by less than a point in
    // a step, as Proactive's may. Since the serving rescope SRV-01 lands in
    // 2027.5, and at 2029.5, where nothing completes, AI drift adds about 0.2
    // points. The schedule was not restaged to hide that.
    //
    // Past 2030: every programme has matured by 2031 and it stays SL4, only
    // just, to 2035 (about 4.84). What limits it then is OC5 by armed break-in
    // and penetration of the hardware security, a step with only a partial
    // counter in the catalogue.
    sliderOverrides: { budget_millions: 4000, org_transformation: 0.9, vendor_cooperation: 0.8, gov_cooperation: 0.9, risk_tolerance: 0.65 },
    deployments: [
      // 2024 — the long-lead foundations plus every cheap quick win.
      { blockId: "HW-01", startYear: 2024 },
      { blockId: "HW-03", startYear: 2024 },
      { blockId: "PER-01", startYear: 2024 },
      { blockId: "IAM-01", startYear: 2024 },
      { blockId: "END-01", startYear: 2024 },
      { blockId: "CFG-01", startYear: 2024 },
      { blockId: "DET-01", startYear: 2024 },
      { blockId: "SW-01", startYear: 2024 },
      { blockId: "CUS-01", startYear: 2024 },
      { blockId: "GOV-01", startYear: 2024 },
      { blockId: "PER-08", startYear: 2024 },
      { blockId: "PHY-03", startYear: 2024 },
      { blockId: "PER-06", startYear: 2024 },
      { blockId: "PER-02", startYear: 2024 },
      // 2024 — the research-gated controls SL5 needs (research_required), started
      // on day one because they take four to six years to land. SRV-01, the
      // hardened serving interface, sits with them: engineering since the
      // serving rescope (18–36 months); its 2024.5 start was left as it was.
      { blockId: "HW-04", startYear: 2024 },
      { blockId: "HW-06", startYear: 2024 },
      { blockId: "SRV-01", startYear: 2024.5 },
      { blockId: "ACA-01", startYear: 2024 },
      { blockId: "AI-02", startYear: 2024 },
      { blockId: "AI-10", startYear: 2024 },
      // 2024.5 — the air gap, the weight keys and the remaining 48-month items.
      { blockId: "NET-01", startYear: 2024.5 },
      { blockId: "NET-02", startYear: 2024.5 },
      { blockId: "AI-07", startYear: 2024.5 },
      { blockId: "NET-04", startYear: 2024.5 },
      { blockId: "KEY-01", startYear: 2024.5 },
      { blockId: "HW-07", startYear: 2024.5 },
      { blockId: "AI-01", startYear: 2024.5 },
      { blockId: "PER-03", startYear: 2024.5 },
      { blockId: "NET-07", startYear: 2024.5 },
      { blockId: "DEC-01", startYear: 2024.5 },
      { blockId: "AI-11", startYear: 2024.5 },
      // 2025 — the physical perimeter and the 24-month tier.
      { blockId: "PHY-01", startYear: 2025 },
      { blockId: "PHY-02", startYear: 2025 },
      { blockId: "PHY-04", startYear: 2025 },
      { blockId: "HW-05", startYear: 2025 },
      { blockId: "PHY-07", startYear: 2025 },
      { blockId: "SC-08", startYear: 2025 },
      { blockId: "AI-09", startYear: 2025 },
      { blockId: "PER-04", startYear: 2025 },
      { blockId: "PER-09", startYear: 2025 },
      { blockId: "SC-04", startYear: 2025.5 },
      { blockId: "AI-06", startYear: 2025.5 },
      // 2026 — 18-month tier, still comfortably inside the 2030 horizon.
      { blockId: "PHY-06", startYear: 2026 },
      { blockId: "NET-05", startYear: 2026 },
      { blockId: "NET-03", startYear: 2026 },
      { blockId: "HW-09", startYear: 2026.5 },
      { blockId: "NET-06", startYear: 2026.5 },
      { blockId: "AI-04", startYear: 2027 },
      { blockId: "PHY-08", startYear: 2027.5 },
    ],
    annotations: [
      { atYear: 2024, message: "2024: everything starts at once — the long-lead foundations, the research-gated controls, every quick win — with the national-security community as a partner." },
      { atYear: 2025, message: "The quick wins land first — identity, patching, custody, dual authorization — before a single mega-project finishes" },
      { atYear: 2026.5, message: "The air gap reaches deployed and the network family lands with it: SL3, OC3 now usually fails — only just", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2027, message: "The curve flattens. Concrete and silicon are still curing, and OC4 is still contested.", highlight: { type: "chain", id: "long-game" } },
      // The biggest steps: the 48-month hardware root of trust completes in 2028
      // and unlocks the weight keys; confidential computing lands in 2028.5; the
      // research-gated controls land 2029–2030.
      { atYear: 2028, message: "The hardware root of trust lands and unlocks the weight keys: stolen disks and stray copies now yield ciphertext. Still SL3: OC4 is still contested, through the served model.", highlight: { type: "block", id: "KEY-01" } },
      { atYear: 2028.5, message: "Confidential computing lands on the accelerators, and the hardened serving interface has matured: SL4, only just.", highlight: { type: "block", id: "HW-07" } },
      { atYear: 2030, message: "$3.9B, everything from 2024, government help: SL4, close to SL5, and no further. A few attack steps still have no top-tier counter in the catalogue.", highlight: { type: "block", id: "HW-04" } },
      { atYear: 2031, message: "Every programme has landed and matured. It stays SL4, only just: OC5 is still contested, through an armed break-in that gets to the hardware, a step nothing in the catalogue counters strongly.", highlight: { type: "block", id: "HW-05" } },
    ],
  },
  {
    id: "reactive-ciso",
    name: "Reactive CISO",
    description: "Deploy defenses only after threats materialize. Always a step behind.",
    type: "scripted",
    // Every story plans at the same risk_tolerance (0.65) so the cost basis is
    // one rule, not per-story special pleading. This budget covers the ~$1,880M
    // the panic deployments below cost at that basis, so nothing caps: the
    // reactive failure mode is lateness, and the story has to isolate it from
    // underfunding to make that point. It ends at about SL3 (SL2, close to the
    // next level): the controls it bought land in 2028–2030, a step behind an
    // attacker AI has been lifting since 2025, and in 2027–2028 it is worse off
    // than when it started.
    //
    // The figure moved from $700M with the 2026 PHY-01 repricing, and that
    // exposed something the old numbers hid. At $700M this story ran with 12 of
    // its 16 blocks frozen by the funding queue, so its breach number was really
    // measuring "late AND broke" — two failure modes at once, only one of which
    // this story is about. Funded to what its own plan costs, lateness is the
    // only thing left, which is the point.
    sliderOverrides: { budget_millions: 1950, org_transformation: 0.3, risk_tolerance: 0.65 },
    deployments: [
      // After the first network probe, ~mid-2025: patching, identity and the
      // network controls that can be bought off the shelf.
      { blockId: "END-01", startYear: 2025.5 },
      { blockId: "IAM-01", startYear: 2025.5 },
      { blockId: "NET-02", startYear: 2025.5 },
      { blockId: "NET-03", startYear: 2025.5 },
      { blockId: "NET-04", startYear: 2025.5 },
      // Physical after an insider scare in 2026. PER-01 (foundational personnel
      // baseline) is finally started here too — it gates PER-02/03/04/06.
      { blockId: "PHY-01", startYear: 2026 },
      { blockId: "PHY-08", startYear: 2026 },
      { blockId: "PER-01", startYear: 2026 },
      { blockId: "PER-02", startYear: 2026 },
      // Industrial-scale distillation through the API is disclosed (Feb 2026):
      // the serving channel gets its defenses.
      { blockId: "AI-07", startYear: 2026 },
      { blockId: "AI-08", startYear: 2026 },
      // Network air gap and a real SOC after a breach attempt
      { blockId: "NET-01", startYear: 2026.5 },
      { blockId: "DET-01", startYear: 2026.5 },

      // Personnel program after an insider event mid-2027
      { blockId: "PER-03", startYear: 2027 },
      { blockId: "PER-04", startYear: 2027 },
      { blockId: "PER-08", startYear: 2027 },
      { blockId: "CUS-01", startYear: 2027 },
      // AI-specific very late — after distillation is detected. PER-06 gates
      // AI-01 and AI-06, so it has to come first.
      { blockId: "PER-06", startYear: 2028 },
      { blockId: "AI-04", startYear: 2028 },
      { blockId: "AI-06", startYear: 2028 },
      { blockId: "AI-01", startYear: 2028.5 },
      // Hardware even later. HW-05 needs no prerequisite; HW-09 and KEY-01
      // (which require the HW-01 foundation this budget never funds) are left
      // out rather than shipped as blocks permanently capped to implementing.
      { blockId: "HW-05", startYear: 2029 },
    ],
    annotations: [
      { atYear: 2024, message: "2024: today's baseline and no plan beyond it — we deploy only after each threat lands." },
      // Was three silent steps waiting for the first incident. The waiting IS
      // the story here, so it should be said out loud.
      { atYear: 2025, message: "Nothing has happened yet, so nothing gets funded. The budget is intact and so is the exposure." },
      { atYear: 2025.5, message: "Network probe detected — scrambling to deploy firewall controls" },
      { atYear: 2026, message: "Industrial-scale distillation through the API is disclosed: the serving channel gets its defenses, late", highlight: { type: "block", id: "AI-07" } },
      { atYear: 2026.5, message: "Breach attempt. Starting air-gap project — won't deploy until 2028.5", highlight: { type: "block", id: "NET-01" } },
      { atYear: 2027, message: "Insider incident. Personnel controls start, but AI capability is already strong: SL1, and OC2 is still contested" },
      { atYear: 2028.5, message: "AI-specific controls started too late — won't mature before 2030", highlight: { type: "block", id: "AI-01" } },
      { atYear: 2030, message: "Everything it bought has landed at last: SL2, close to the next level, and OC3 is still contested — a step behind all the way." },
      { atYear: 2032.5, message: "The AI-insider controls it started in 2028 are finally deployed. They change little: still SL2, and OC3 is still contested.", highlight: { type: "block", id: "AI-01" } },
    ],
  },
  {
    id: "budget-constrained",
    name: "Budget-Constrained",
    description: "$200M limit. Pick the highest-impact blocks only.",
    type: "scripted",
    // Plans at the shared risk_tolerance 0.65 like every other story: 15 cheap
    // blocks for ~$199M of a $200M cap. It holds today's SL2 a little longer
    // than doing nothing — cheap identity, patching and personnel controls are
    // real — but loses OC2 in 2027 and slips every year after as AI lifts the
    // attackers past controls it cannot add to. It ends between Do Nothing and
    // the Reactive CISO.
    sliderOverrides: { budget_millions: 200, org_transformation: 0.4, risk_tolerance: 0.65 },
    deployments: [
      // Highest-impact blocks that fit $200M of upfront capital at rt 0.65
      // (running total in comments). Every deployed block's prerequisites are
      // funded so nothing ships permanently capped. No structural control:
      // the air gap ($85M) plus the enclave it needs ($41M) would be two thirds
      // of the budget, so this programme buys cheap breadth instead.
      { blockId: "IAM-01", startYear: 2024.5 },    // $20M  → $20M
      { blockId: "END-01", startYear: 2024.5 },    // $10M  → $31M
      { blockId: "PER-01", startYear: 2024.5 },    // $21M  → $51M
      { blockId: "PER-06", startYear: 2024.5 },    // $6M   → $57M
      { blockId: "CFG-01", startYear: 2025 },      // $10M  → $67M
      { blockId: "PER-02", startYear: 2025 },      // $7M   → $75M
      { blockId: "CUS-01", startYear: 2025 },      // $10M  → $85M
      { blockId: "DET-01", startYear: 2025.5 },    // $34M  → $119M
      { blockId: "DEC-01", startYear: 2026 },      // $5M   → $124M
      { blockId: "PER-03", startYear: 2026 },      // $21M  → $145M
      { blockId: "AI-11", startYear: 2026 },       // $20M  → $166M
      { blockId: "SW-01", startYear: 2026.5 },     // $12M  → $178M
      { blockId: "PER-04", startYear: 2027 },      // $10M  → $188M
      { blockId: "PER-08", startYear: 2027 },      // $9M   → $196M
      { blockId: "GOV-01", startYear: 2027 },      // $2M   → $199M
    ],
    annotations: [
      { atYear: 2024, message: "2024: a $200M cap — only the highest-impact blocks make the cut." },
      { atYear: 2025.5, message: "Cheap identity, patching and personnel controls land first: SL2, OC2 now usually fails" },
      // The reversal is this story's real lesson: after 2027 the score slips
      // every year as AI lifts the attackers past controls it can't add to.
      { atYear: 2026, message: "From here AI lifts the attackers faster than the budget can add controls" },
      { atYear: 2027, message: "No air gap, no physical perimeter, no hardware encryption — every structural control is unaffordable.", highlight: { type: "chain", id: "zero-day-cascade" } },
      { atYear: 2028.5, message: "Hardware supply chain unprotected — the Poisoned Chip is wide open", highlight: { type: "chain", id: "poisoned-chip" } },
      { atYear: 2030, message: "SL1 by 2030: OC2 is still contested, and every year AI lifts the attackers past what $200M bought." },
      { atYear: 2032, message: "After 2030 the model's AI curve is at the top of its scale and nothing more is bought, so the picture stops moving: still SL1, and OC2 is still contested." },
    ],
  },
  {
    id: "do-nothing",
    name: "Do Nothing",
    description: "No new defenses. Watch AI erode today's.",
    type: "scripted",
    initialBlockStates: {},
    deployments: [],
    annotations: [
      { atYear: 2024, message: "2024: today's baseline, and no plan to add to it. We just watch." },
      { atYear: 2025.5, message: "AI capability emerging — the attackers start climbing the tiers" },
      { atYear: 2027, message: "AI capability strong — today's probabilistic defenses are eroding, and OC2 gets through again", highlight: { type: "chain", id: "patient-distillation" } },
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
    annotations: [
      { atYear: 2024, message: "2024: your current posture, held fixed while time advances." },
      { atYear: 2026, message: "AI capability modest — check which probabilistic defenses are eroding" },
      { atYear: 2028, message: "AI capability very strong — are your hard stops in place?" },
    ],
  },
];
