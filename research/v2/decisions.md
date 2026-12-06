# v2 decision log

A chronological record of the decisions behind SL5 Explorable v2, made between 26 November and 6 December 2026. It expands the orchestrating agent's working log. For each decision it gives the options that were on the table, what was chosen, why, who decided, and what was rejected.

- **User** means the repository owner. **Agent** means the orchestrating Claude session or one of the subagents it ran (reviewers, designers, implementers).
- Quotes are the user's own words, verbatim, typos included.
- **Status:** *Active* (holds in the shipped code), *Superseded* (replaced by a later decision), *Reversed* (undone), or *Done* (a one-off that is finished).
- Where this log and the code disagree, the code and [`../scoring-model.md`](../scoring-model.md) win.

The review pages linked below are claude.ai artifacts. They are **private to the repository owner**; everyone else should read the copies in this folder.

## Index

| # | Date | Decision | Decided by | Status |
|---|---|---|---|---|
| [D1](#d1-commission-an-independent-review-of-v1) | 26 Nov | Review v1 with three parallel reviews | User asked, agent structured | Done |
| [D2](#d2-model-first-then-visuals) | 26 Nov | Fix the model first, then the visuals | User | Active |
| [D3](#d3-grow-the-catalogue) | 26 Nov | Grow the catalogue | User | Superseded by D13 |
| [D4](#d4-breach-is-per-campaign-not-cumulative) | 26 Nov | Breach = one campaign against this year's posture | User | Active |
| [D5](#d5-numbers-are-deliberately-vague) | 26 Nov | Bands and words, no percentages | User (principle), agent (vocabulary) | Active |
| [D6](#d6-scope-includes-rogue-ai) | 26 Nov | Scope: weights first, rogue AI included | User asked, agent recommended | Active |
| [D7](#d7-a-threat-relative-security-level) | 26–27 Nov | Threat-relative SL, after a design and an independent review | User | Active |
| [D8](#d8-the-bar-is-1-in-5-and-configurable) | 27 Nov | "Holds" = under 1 in 5, configurable | User | Active |
| [D9](#d9-every-attacker-tries-every-approach) | 27 Nov | Every attacker tries every approach it can afford | User (overruled the agent) | Active |
| [D10](#d10-rogue-ai-option-a) | 27 Nov | SL5 also requires holding the own-model insider | User | Superseded by D32 |
| [D11](#d11-sl-is-a-level-plus-a-progress-bar) | 27 Nov | SL shown as a level plus a progress bar | User accepted agent's pick | Active |
| [D12](#d12-coverage-survives-as-programme-completeness) | 27 Nov | Keep coverage as "programme completeness" | Agent | Active (see D25) |
| [D13](#d13-rebuild-the-backbone-on-rands-attack-vectors) | 27 Nov | Rebuild the model on RAND's attack vectors | User accepted agent's recommendation | Active |
| [D14](#d14-the-vector-map-is-independently-reviewed) | 27 Nov | Independent review of the vector map | Agent | Done |
| [D15](#d15-seven-model-decisions-all-recommended) | 28 Nov | Seven model decisions, "all recommended" | User | Active, except 4 (reversed) |
| [D16](#d16-terminology) | 28 Nov | Vector / stage / approach / attack path / scenario | User | Active |
| [D17](#d17-engine-choices-inside-the-approved-frame) | 28 Nov | Detection, floor, AI uplift, meters | Agent | Active |
| [D18](#d18-visual-direction-swiss-catalogue-first) | 26–27 Nov | Swiss look; stage matrix and clusters; no floor plan | User | Active |
| [D19](#d19-defender-side-framing) | 27 Nov | Everything written from the defender's side | User | Active |
| [D20](#d20-ship-v1-and-v2-side-by-side) | 28 Nov | v1 frozen, v2 beside it, version picker | User | Active |
| [D21](#d21-prs-go-up-ready-for-review) | 28 Nov | PRs ready for review, not draft | User | Active |
| [D22](#d22-implementation-phases-and-code-review) | 27–28 Nov | Phased build, then an independent code review | Agent | Done |
| [D23](#d23-sl5-must-be-reachable-with-the-catalogue) | 28 Nov | SL5 reachable with the full catalogue; research-required flags | User | Active (`bbc2c18`); open questions |
| [D24](#d24-recalibrate-the-sobering-numbers) | 28 Nov | Recalibrate against evidence about today's labs | User asked | Active (`bbc2c18`); open questions |
| [D25](#d25-a-setting-for-the-scoring-method) | 28 Nov | Setting: attack-path analysis or control coverage | User | Active (`22af6de`) |
| [D26](#d26-document-the-research-in-the-repo) | 28 Nov | Put the research in the repo | User | This folder |
| [D27](#d27-proactive-ends-at-sl4-sl5-by-2030-takes-a-crash-program) | 28 Nov | Split Proactive; add the Crash Program | User | Active; numbers moved by D32 |
| [D28](#d28-an-independent-review-of-the-31-map-changes-ship-the-honest-picture-then-close-the-gaps) | 28 Nov | Review of the map changes; ship the honest picture | User | Active |
| [D29](#d29-close-what-the-sources-close-the-gap-review) | 28 Nov | The gap review: NET-08, PHY-09, the double count | User | Active |
| [D30](#d30-the-timeline-runs-to-2035-engine-overrides-for-the-talk) | 28–29 Nov | Timeline to 2035; overrides for the talk | User | Active; AI after 2030 changed by D32 |
| [D31](#d31-research-round-2-serving-the-own-model-the-ai-curve-standard-v013) | 29 Nov | Research round 2: SRV-01, PHY-10, Standard v0.1.3 | User | Active |
| [D32](#d32-the-29-november-walkthrough-the-batch-srv-03-the-budget-and-the-calm-ui) | 29 Nov – 1 Dec | The walkthrough, the batch, SRV-03, the budget, the calm UI | User | Active; END-02 / PHY-08 applied in D33 |
| [D33](#d33-end-02-phy-08s-soft-gate-and-four-small-ui-decisions) | 5 Dec | END-02, PHY-08's soft gate, four small UI decisions | User | Active |
| [D34](#d34-the-stories-start-threat-first-the-labs-own-model-counts) | 6 Dec | The stories start threat-first; the lab's own model counts | Agent, on the owner's G, the study and its review | Active, for the owner's review |

---

## 26 November: review and model semantics

### D1. Commission an independent review of v1

- **Ask (user):** "Think about the concept and if we've missed something, if we made any structural mistake, or technical mistake about cybersecurity or some improvements regarding cybersecurity". On visuals: "Try to use skills or get inspiration online … Use subagents as needed."
- **Chosen (agent):** three reviews run in parallel against v1 at commit `ec5d9bd`:
  1. security domain, with the catalogue checked against the SL5 Standard and RAND;
  2. quantitative model, with probes that ran the real engine;
  3. visual research online.

  The three were merged into one report with mockups that used real engine output. It is preserved as [`2026-11-review.md`](2026-11-review.md); the original was the private artifact https://claude.ai/artifact/2KnTxitQ29385dWgeVH81h.
- **Outcome:** ten headline findings and six open questions for the user (D2–D7 below).

### D2. Model first, then visuals

- **Options:** fix the model first, so new views show correct numbers (recommended); or build the new "Attack Flow" view first.
- **Chosen:** model first. User: "Yes".
- **Status:** active. The build ran Phase 1 (correctness), then Phase 2A (vector engine), then Phase 3 (UI).

### D3. Grow the catalogue

- **Options:** keep 47 blocks and 7 chains, or grow to about 53 blocks and 12 chains (SW-01, IAM-01, KEY-01, CUS-01, DET-01, DEC-01, and chains such as "The Golden Key" and "The Trusted Dependency").
- **Chosen:** grow. User: "Yes".
- **Status:** superseded by D13. The blocks were added, but chains stopped being the scoring basis, so the new chains were never written. The shipped catalogue has 56 blocks (47 + 15 new − 8 absorbed + 2 merged ids).

### D4. Breach is per campaign, not cumulative

- **Options** (review question 2):
  - one determined campaign against this year's posture;
  - cumulative, "breached by 2030".

  v1's headline was neither: the worst single chain, with no time window.
- **Chosen:** per campaign. User: "Anyway I think it's simpler to represent "per campaign" and not cumulative".
- **Rejected:** the review's proposed cumulative "breached by year T" line was never built.

### D5. Numbers are deliberately vague

- **User:** "We can't really statistically analyze and provide any concrete probabilities. The numbers should be somewhat vague and represent points, capability, chance etc."
- **Vocabulary options:**
  - percentages (v1);
  - RAND's 1–5 feasibility score;
  - the seven ICD 203 estimative words;
  - a three-state verdict.
- **Chosen:** a three-state verdict per attacker tier, *usually fails / contested / usually succeeds*, with the ICD 203 word in the hover. The UI shows no probability percentages. Money and lead times are shown as ranges.
- **Decided by:** the user set the principle; the agent and the SL reviewer chose the words.
- **Rejected:**
  - the design's "holds / contested / loses". The reviewer warned that "holds" at 19% for a *single* operation reads as "safe".
  - the design's "at risk" qualifier. It reads as "under attack", so it became `marginal`.

### D6. Scope includes rogue AI

- **User:** "Is it part of the sl5 standard to some extent? Remember that sl5 now also deals with rogue ai (look online)".
- **Research (agent):** see [`scope-and-rogue-ai.md`](scope-and-rogue-ai.md). The SL5 Standard (v0.1.x) names misaligned AI as "a distinct form of insider threat" but has no controls specific to it. The SL5 Task Force's AI705 work scores four losses, L-1 to L-4.
- **Chosen (agent recommendation, accepted through D10 and D15.7):**
  - **Primary:** confidentiality of the weights (L-1). This is what the SL measures.
  - **Secondary**, as meters outside the SL:
    - capability leakage (distillation, part of L-2);
    - integrity (sabotage, L-3);
    - the AI insider (the own model getting out, L-1 and L-4).
- **Not built:** the scope research also proposed AI-13 sabotage audits, AI-14 a containment playbook, AI-15 compute attestation and PER-10 insight compartmentalisation. AI-09 to AI-12 were built; the other four were not.

### D7. A threat-relative security level

- **Problem:** v1's SL was a coverage index, 0.3·min + 0.7·mean of category scores, with no reference to any attacker. RAND's SL-n means "robust against OC-n".
- **User:** "Yes, but you need to dig into this and possibly discuss or at least give for review to another agent".
- **Process:** one agent wrote a deep design with 13 probes. An independent agent reviewed it: "adopt with changes … Cut about half the engine machinery." Details are in [`threat-relative-sl.md`](threat-relative-sl.md).
- **Converged rule:** tier *n* holds if one campaign by an OC-*n* attacker succeeds less often than the bar τ. SL is the highest *n* with every tier up to *n* held.
- **Rejected from the design:**
  - persistence ρ derived from the OC time horizons;
  - the campaign-level AI uplift U = 1, which merged OC4 into OC5 by 2030;
  - the unsourced 0.45 hard-stop band;
  - the illustrative OC5-only chains, which changed no verdict;
  - the separate AC/Containment-Level axis;
  - UI hysteresis.

## 27 November: SL rules, the vector backbone, visuals

### D8. The bar is 1 in 5, and configurable

- **Options:**
  - τ = 20%, which is RAND's score-1 boundary and the ICD 203 "very unlikely" edge;
  - a literal reading of "likely thwart", up to about 45%;
  - stricter bars.
- **Chosen:** 1 in 5 by default, framed as a modelling choice ("about 1 in 5"), not as "RAND says infeasible". The agent's example for the user: the Proactive story reached SL4 at 1 in 5 but only SL3 at 1 in 10. User: "OK; maybe this should be configurable somewhere ? (advanced settings, parameters, etc.)". The shipped presets are strict 1/10, standard 1/5 and lenient 1/3, under "How strict is 'stops'" in Parameters.
- **Rejected:** ≈45%. It would let a posture "hold" against a nation-state that succeeds four times in ten.

### D9. Every attacker tries every approach

- **Agent proposal:** the SL reviewer's "simplest viable alternative", bounded breadth. OC1–OC3 use their one easiest route, OC4 its two easiest and OC5 its three easiest: m = (1, 1, 1, 2, 3). The agent's analogy: "a burglar tries the front door; a professional crew tries the door, the window and the roof together".
- **User:** "I don't understand this. A cyber operation may try hunderds of "doors" until it finds a path. or am i misunderstanding?"
- **Agent's clarification:**
  - a "route" is a whole attack *strategy*, and the "hundreds of doors" are already counted inside each strategy's chance;
  - the open question was how many strategies an attacker can run at full strength at once.
- **The two options then put to the user:**
  - *Breadth depends on resources* (agent's preference): one strategy for a hobbyist, two for a nation-state service, three for a top-priority operation, with an Advanced setting to switch to "every strategy".
  - *Everyone tries every strategy*: simpler to explain; low tiers still fail at what they can't afford. The catch: the score depends on how many strategies are written down. The reviewer measured two new routes pushing a solid posture from SL4 to SL3.
- **User:** "i definitely don't agree with you. top-priority operation DEFINITELY will try all strategies; for nation-state i'm not sure how many but could be more than 2. and for lower tier some of the strategies are not really relevant or 0% chance".
- **Agent's response:** the catalogue-size catch was handled by keeping the list of strategies **closed**, so variants inside a strategy add nothing.
- **Chosen:**
  - every tier tries every strategy on a *closed* list;
  - within a strategy it uses its best variant;
  - strategies combine as a union, 1 − ∏(1 − p);
  - low tiers are kept out only by capability (RAND's low feasibility scores), not by a breadth cap.
- **Evidence:** the reviewer's follow-up probes (r6–r8) showed the union is monotone and that adding a variant inside a strategy changes nothing. They also showed it creates **no SL4/SL5 gap on its own**; that has to come from data. See [`threat-relative-sl.md`](threat-relative-sl.md#4-the-union-across-strategies-probe).
- **Rejected:**
  - bounded breadth m = (1, 1, 1, 2, 3);
  - worst chain only;
  - persistence-weighted retries.

### D10. Rogue AI: option A

- **Options:**
  - **A:** SL5 also requires holding the "own model as insider" approach. Below SL5 it is reported but not required.
  - **B:** keep a separate Containment Level on its own AI-capability scale (AC1–AC5), independent of SL.
- **Chosen:** A. User: "A yes".
- **Why:** the SL5 Standard calls misaligned AI an insider threat whose mitigations "substantially overlap with nation-state defenses". The reviewer argued that a parallel ladder adds two acronyms for policymakers, rests on an unverified source, and reuses the attacker AI curve a fourth time.
- **Rejected:** B, the AC/CL ladder.
- **Status:** superseded by D32 (29 Nov, Notion row 5): the SL counts human attackers only, as RAND 2024 defines it, and the own model has its own rogue-AI meter.

### D11. SL is a level plus a progress bar

- **User:** "In the original simulator, i could reach sl2.3; do you keep this feature? or are you going to change it to discrete?"
- **Context given:** v1's 2.3 came from the coverage score, which any click nudged, even one irrelevant to the attacker. That score survives as programme completeness. Under a threat-based SL, a defense that blocks no approach the attacker would use leaves the SL where it is. That is deliberate.
- **Options:**
  - (A) **Whole levels only**, "SL2 (marginal)": honest and vague, but many clicks won't move it, which can feel unresponsive. This was the design's choice.
  - (B) **Continuous**, "SL 2.3": the strongest attacker held off, measured between tiers. 2.3 means OC2 is stopped and the posture is about a third of the way to stopping OC3. It never gets worse when a defense is added.
  - (C) **Level + progress bar**, "SL2 ▰▰▰▱▱▱ toward SL3": the same calculation as B, drawn as a bar.
- **Chosen:** C, with the decimal shown on hover. The agent recommended it because it keeps the sense of progress of v1's 2.3 and fits the vague-numbers rule; the user replied "your pick sounds good". A `marginal` mark flags a held tier that sits close to the bar.

### D12. Coverage survives as "programme completeness"

- **Chosen (agent, on the design's and the reviewer's advice):** keep v1's coverage number, renamed and demoted to a secondary readout. It answers a real question, how much of the catalogue is built, but says nothing about which attackers are stopped.
- **Status:** active. D25 adds a setting to make it the headline again.

### D13. Rebuild the backbone on RAND's attack vectors

- **User challenge:** "But i'm wondering if that whole algorithm would work well. Do we really have attack paths that are this good? and covering all cases? i'm not sure. How was the original standard / docs talking about this? Think about it - if there is a control that doesn't have an attack path through it, it will never matter to anything in our simulator. then why is it there at all?..."
- **What the sources say (agent):**
  - RAND builds its levels from about 38 attack vectors in 9 categories (Table 5.1), each with an expert feasibility score for each OC tier (Table 5.2).
  - A measure goes in the lowest SL whose OC can feasibly use the vector it counters, where feasible means a score above 1.
  - The SL5 Standard is a control overlay on NIST SP 800-53, not a set of attack paths.
- **Options:**
  - **A.** Use RAND's vectors as the backbone. Every control maps to the vectors it counters, and a test fails if one maps to none, which answers "why is it there?" by construction. The attacker tries every category it can afford. The chains become stories.
  - **B.** Keep chains, but write about 30 of them to cover everything. Still arbitrary authoring, just more of it.
  - **C.** A pure checklist: SL is whichever RAND or SL5 benchmark list you've completed. Faithful to the sources, but static. It ignores attacker capability, AI uplift and the year, which is most of what makes this an explorable.
- **Chosen:** A. The agent recommended it ("the version a security expert can't easily dismiss"; effort L, mostly data work), and the user replied "yes let's go with your recommednation".
  - Every block must counter at least one vector, or be flagged, merged or dropped.
  - The old chains become illustrative **scenarios** that do not score.
  - In v1, 28 of 47 blocks sat on no chain.
- **Rejected:** B and C, for the reasons above. v1 had patched the gap with "supporting families", where blocks earned partial credit for sharing a group with a chain step. The review had flagged that credit as nonsense, for example link encryptors reducing API distillation.

### D14. The vector map is independently reviewed

- **Chosen (agent):**
  1. one agent transcribed Table 5.2 and mapped the controls;
  2. a second agent checked the transcription against the RAND PDF and audited 80 links;
  3. the mapping was revised;
  4. it went to the user as a review page before any engine code: https://claude.ai/artifact/HHF2qoBJJuv7ydggFPig5X (private).
- **Findings:**
  - All 38 rows matched the PDF.
  - About 15 links were corrected.
  - Scoring every category as a whole theft gave an undefended lab a 96% loss to OC1.

  See [`vector-model/README.md`](vector-model/README.md).

## 28 November: the seven decisions, terminology, release

### D15. Seven model decisions, "all recommended"

The vector review page put seven questions to the user, each with a recommendation. The user answered "all recommended". The exact text shown is in [`vector-model/review/review-page-decisions.json`](vector-model/review/review-page-decisions.json).

1. **Score attacks as approaches made of three stages.**
   - Six approaches: remote intrusion, insider, physical, supply chain, served model, AI insider.
   - Within each, the engine finds the attacker's easiest attack path, one vector each for *get in → reach the weights → get them out*. The campaign is the union across approaches.
   - *Rejected:* each vector as a complete theft. RAND scores steps that "contribute to" theft (Box 5.1); scored as whole thefts, an undefended lab loses to OC1 96% of the time.
2. **Diminishing returns.**
   - The best strong counter multiplies a vector's chance by about 0.3. Further counters multiply by ×0.8, then ×0.9, then ×0.95.
   - Partial counters together never beat one strong counter.
   - *Rejected:* independent multiplication, which rewards piling up weak controls and splitting one block into two (a v1 finding).
3. **A RAND score of 1 reads as a 2% chance.**
   - *Options:* 10%, 5%, 2%, 0%.
   - At 5% an undefended lab still loses to a hobbyist about 3 times in 10, so SL1 would fail against OC1, which contradicts RAND's "SL1 likely thwarts OC1".
4. **SL5 unreachable, plus a "future capabilities" switch.**
   - The recommendation was to keep SL5 honest by default and add 3–5 clearly labelled R&D blocks (FUT-01…05) behind a toggle, to show what SL5 would take.
   - **Reversed on 28 Nov** (D23).
5. **Catalogue changes.**
   - *6 merges:* AI-03 → AI-07/08; HW-10 → HW-06; PER-07 → PER-02; PER-05 → PER-03; SC-02/05/06 → SC-08; PHY-05 → PHY-08.
   - *5 new blocks:* END-01 patching and endpoints; CFG-01 configuration integrity; GOV-01 governance and investor vetting; ACA-01 access-control verification; SRV-01 hardened weight-access interface.
   - *5 reclassifications to hybrid:* AI-06, HW-07, SC-07, HW-05, AI-04.
   - *Rescopes:* IAM-01, AI-05, AI-01.
6. **"Needs government."**
   - Military or police seizure (V-PHYS-7) and access approved by the lab's own leadership or owners (V-HUM-5) have no lab-level counter.
   - They keep scoring, carry a badge, and are reduced by the government-partnership setting, so users see that part of SL5 is a policy question.
   - *Rejected:* dropping them, which would hide the policy dependency.
7. **The AI insider.**
   - It is scored against the current year's AI capability band, AC = 1 + 4·aiCap (an authored assumption), with a separate "propensity to try" setting (`ai_propensity`, default 0.5).
   - Sabotage and integrity stay outside the SL, in their own meter.
   - *Considered, not adopted:* the reviewer's "AC+1 stress" toggle.

### D16. Terminology

- **User:** "is a route an attack path? maybe its bad terminology".
- **Chosen:** the agent proposed five terms, noting that "route" had been covering two different things, and the user replied "ok". "Avenue" and "line of attack" were considered for "approach" and rejected; "approach" is plain English and doesn't clash with "path". The terms are used in UI, code and data:
  - **attack vector:** one technique (RAND's term);
  - **stage:** get in / reach the weights / get them out;
  - **approach:** a broad way in (insider, remote intrusion, physical, supply chain, served model, AI insider). Never "route";
  - **attack path:** one vector per stage chained together; the engine finds the easiest one per approach;
  - **scenario:** a path told as a story (the old chains).
  - **simulator:** the app itself (29 Nov 2026). User: "yes rename to simulator". "Instrument" had come in with the v1 intro (#16) without a decision.
- **Note:** the reviewed draft data predates this and still says "route". It is kept here as [`vector-model/approaches-draft.json`](vector-model/approaches-draft.json).

### D17. Engine choices inside the approved frame

These were made by the agent in the Phase 2 spec, inside the user's decisions. They are documented in `scoring-model.md`.

- **Detection.**
  - The campaign tries approaches in descending order of success. A failed attempt is caught with probability *q*, and that ends the campaign: `P = Σ_k p_k · Π_{j<k} (1 − p_j)(1 − q)`.
  - *q* grows with DET-01 and DEC-01 up to about 0.5, and erodes with AI.
  - The SL reviewer's probe showed detection is a real lever for balanced postures and does nothing when one approach dominates.
- **Residual floor:** once per campaign, never per vector. v1 applied it per chain, so floors added up across chains.
- **Attacker AI uplift:** a per-vector `ai_shift`, giving effective tier = OC + shift·aiCap. AI is counted once per number.
- **Distillation** (V-ML-5) leaves the SL and breach and becomes the capability-leakage meter. The model-served toggle switches the served-model approach on and off.
- **Sabotage** (V-SELF-5) becomes the integrity meter.

### D18. Visual direction: Swiss, catalogue first

Full record with images: [`visual-directions.md`](visual-directions.md).

- **Round 1** (in the review): attack-flow lanes, in a dark ops-room look and a light field-manual look, plus a "briefing dossier" intro.
- **Review question 4.** User: "Let's think of more alternatives and compare all the alternatives". Round 2 added four directions (blueprint, wargame, transit map, Swiss signal) and a scored comparison: https://claude.ai/artifact/MmfzgFFbzfHuZ8HKWkh9kF (private).
- **Mistake.** Only the attack-flow view had been mocked. User: "But you only designed the view with the lines per attack story. Where is the catalog? I think you missed the point". Round 3 mocked the catalogue first: stage matrix, facility floor plan, evolved clusters.
- **User decisions:**
  - "Stage matrix is pretty good, but maybe also the evolved clusters. maybe we should have both views available" → both views ship.
  - "Facility plan is nice in theory but i would completely skip it" → dropped.
  - "THe designs later a bit too catchy, but the first one (the recommended) is decent" → Swiss signal. Transit, blueprint, wargame and ops room were rejected.
  - Intro: "the new breifing intro is cool in it's CONTENT, but i don't like this style too much … remember that the simulator is for the defenders to plan defences, not plan attacks..." → keep the content, drop the dossier styling (D19). The agent had built the style from intelligence-dossier conventions (classification banners, an actor file, a threat-tier stamp) and agreed it dressed the tool up as the attacker's file.

### D19. Defender-side framing

- **Chosen (user, through D18):** every label is written from the defender's side: "Where you're exposed", "Approaches still open", "Next defense to fund", "What still gets through".
- **Banned:** "Attack flow", "Seven ways in", "victory", dossier styling, threat-actor files, stamps.
- **Result:** the v2 intro was rewritten as a 14-slide deck in the app's Swiss style.

### D20. Ship v1 and v2 side by side

- **User:** "i want to keep the old version as v1, and this as v2; so they both should be accesible somehow from my github pages. possibly even with a page coming in with selection of which version to choose, maybe nicely designed with thumbnails or some styling".
- **Chosen:**
  - v1 is frozen at commit `ec5d9bd` and served at `/sl5/v1/`; v2 is at `/sl5/v2/`.
  - A Swiss-style version picker with thumbnails sits at `/sl5/`.
  - Old links (`/sl5/?state`, `/sl5/intro/`) redirect to v1.
  - v2 uses its own storage keys (`sl5v2-state`, `sl5v2-scenarios`, `sl5v2_intro_seen`), because both versions share one origin.
  - Commit `ffde5b6`.

### D21. PRs go up ready for review

- **User:** "main moved forward with automated code review, so when you open a pr put it in review (not draft) and listen and handle comments coming in".
- **Chosen:** PRs are opened ready for review. PR #27 carries all v2 work.

### D22. Implementation phases and code review

| Phase | Commit | What |
|---|---|---|
| 1 | `35540c0` | Correctness fixes: one scoring pipeline, a real budget cap, engine-ranked CISO picks, the review's copy fixes |
| Pages | `ffde5b6` | v1 and v2 side by side, version picker |
| 2A | `e2e3fe6` | The vector engine and the threat-relative SL ([phase spec summary](process-and-lessons.md#phases)) |
| 3 | `8e0037f` | The v2 interface: Swiss catalogue, verdict in words, defender-side intro |
| Docs | `9eba10c` | README versions, model doc, research banners |
| Review fixes | `f68d5d8` | Fixes for the independent code review's two medium findings |
| Scoring mode | `22af6de` | The scoring-method setting (D25) |
| Research docs | `504535e` | This folder (D26) |
| Recalibration | `bbc2c18` | SL5 reachable with the catalogue, research-required flags, evidence-based baseline, defender AI (D23, D24) |
| Proactive split | `cf6ff16` | Realistic Proactive; the old schedule becomes the Crash Program (D27) |
| Second review | `9d027aa` | The 31 map changes reviewed independently and applied; SL5 out of reach of today's catalogue (D28) |
| Gap review | `47b7d61` | NET-08, the V-NET-1 split, PHY-09, the KEY-01/HW-04 double count (D29) |
| Timeline and overrides | `8081656` | Axis to 2035; `EngineOverrides` for the SL5Con live rerun (D30) |
| Research round 2 | see git log | SRV-01 as engineering, PHY-10, SL5 Standard v0.1.3 text (D31) |

The independent code review of `ffde5b6..8e0037f` found two medium bugs, both fixed with tests:
1. a story played over a shared link could overwrite the reader's saved posture;
2. old share links loaded new blocks as `not_started` instead of at their baseline.

`f68d5d8` also fixed its five lower-severity findings: stories now pin the bar, AI timeline, propensity and serving so captions match the rail; the drawer shows budget-capped states; next-defense costs show only what is left to pay; the race view stopped recomputing every frame; and the Versions link works in dev.

It found nothing serious in the engine: about 10,800 random property trials with no monotonicity violations and no NaN.

## 28 November: feedback after v2 shipped

### D23. SL5 must be reachable with the catalogue

- **User:** "Sl5 should be reached with the catalog. Sl5 is not possible is because research is require for some of the Controls".
- **Chosen:**
  - The full catalogue, at maturity, must reach SL5.
  - What makes SL5 unreachable *today* is research and lead time on the research-heavy controls, not the maths.
  - Retire the invented FUT-01…05 blocks and the future-capabilities toggle. Flag the existing research-heavy controls with `research_required` instead.
- **Reverses:** D15.4.
- **Why D15.4 was wrong:** it treated RAND's 2024 "Achieving SL5 is currently not possible" as a property of the catalogue. The constraint is that some controls cannot yet be built.
- **What was done** (commit `bbc2c18`, with D24; details in [`scoring-model.md`](../scoring-model.md) Parts 3, 7 and 12):
  - **FUT blocks retired.** `blocks-future.json` and the toggle are gone from the data, engine, store, view bar, Parameters and Race view. Old saves and share links drop the FUT ids and the toggle. The catalogue is 56 blocks.
  - **Seven controls flagged `research_required`**, each with a one-line `research_note`: HW-04 chip-level tamper protection, HW-06 execution integrity verification, SRV-01 the hardened weight-access and serving interface, ACA-01 access-control verification, AI-02 decorrelated multi-model review, AI-10 AI-control protocols and SC-03 adversarial content screening. Where the data called the work research-grade, lead times were lengthened (for example SRV-01 18–36 → 36–60 months, AI-10 12–24 → 36–60), so a programme that starts them in 2026 lands them in 2029–2032. The drawer and the tile's label show the flag. Otherwise they are ordinary blocks.
  - **Erosion is read relative to what a control was built for.** `erosion tier = max(1, tier − DESIGN_TIER_RELIEF × (first_required − 1))`, with `DESIGN_TIER_RELIEF` = 0.75. Before, every SL5-grade probabilistic control kept 40% of its effect against OC5 at every stage, so even the mature catalogue could not hold OC5. Without the relief it is SL4.80 in 2026.
  - **The served approach got an exit stage.** Model extraction (V-ML-4) used to skip *reach* and *get out*, which left a floor no counter could pass. It now exits through a new structural vector, V-X-5 (weight-scale volume out through the API), metered by AI-07 (strong) and SRV-01 (partial).
  - **31 vector-map links changed**, mostly strong counters on the controls the SL5 benchmark relies on, the research-required ones above all. They are listed with reasons in `scoring-model.md` Part 12.
- **Result** (default world, model served):
  - The mature catalogue is **SL5 in 2026, 2028 and 2030, but marginal**: OC5 succeeds 0.17–0.19 of the time against a bar of 0.20. In a favourable world it is clear (0.07–0.08).
  - **Without the research-required controls it is not SL5:** SL4.84 in 2026, SL3.94 in 2030. Without SRV-01 alone there is no SL5.
  - The Proactive story reaches SL5 in 2030 only because it starts the research controls in 2024.
  - So research and lead time keep SL5 out of reach today, not the arithmetic.
- **Status:** active. The open questions it raised are listed [under D24](#open-questions-from-the-recalibration).

### D24. Recalibrate the "sobering" numbers

- **User:** "The sobering numbers don't sound to good. Are you sure about them?"
- **Evidence:** in the v2 calibration as first shipped (default world, model served):
  - the 2026 baseline was SL1 and marginal, falling below SL1 by 2028;
  - the Proactive story reached only SL3 in 2030;
  - the full catalogue never passed SL3 with the model served;
  - even with the FUT blocks, in a favourable world, it touched SL5 only in 2026.
- **Diagnosis (agent):** the numbers were too pessimistic. Three causes were suspected, and probes on the binding paths tested them:
  1. **The baseline undercounted what labs already run. Confirmed.** No block started as `deployed`, and `partially_deployed` maps to *implementing*, so identity, patching and the SOC counted at 0.4.
  2. **AI helped only the attacker. Confirmed, but a small effect.** The baseline's collapse came mostly from under-credit meeting AI-lifted feasibility.
  3. **The calibration blocked SL5. Confirmed** (the single-stage served approach, partial-only counters on every binding stage, erosion read without regard to what a control was built for; see D23).

  **Refuted:** the residual floor (0.03 at OC5, never binding) and the structural placeholders as such. They bound only because their counters were weak, so the fix went into the counters, not into p.
- **Chosen:** recalibrate against evidence-based targets (where labs stand against RAND's levels today), add a modest, capped defender-AI term, and fix data and structure rather than global constants.
- **Targets**, from public evidence: RAND's 2024 report and its Aug 2026 SL3 report, Anthropic's ASL-3, GovAI on RSP v3, Google DeepMind's Frontier Safety Framework, IFP, the SL5 Task Force and Ladish. The sources and confidence levels are in [`scoring-model.md`](../scoring-model.md#calibration-targets-and-evidence).
  - A typical frontier lab in 2026 is **SL2, contesting SL3**, mostly through an insider (moderate confidence).
  - Held fixed, it **declines by about a level by 2030, not below SL1** (low–moderate).
  - The **full catalogue, matured, is SL5** in 2026 and 2030, marginal allowed, with no invented blocks (moderate on direction; the margin is authored).
  - **Without the research-required controls, not SL5** (moderate).
  - Stories: Do Nothing declines; Budget-Constrained between; Reactive ≈ SL3; Proactive SL4, and SL5 by 2030 only if its research started in 2024.
- **What was done** (commit `bbc2c18`):
  1. **Evidence-based baselines.** Six controls start `deployed`, each citing its evidence: IAM-01, END-01, CFG-01, DET-01, SW-01 and AI-08. NET-04 is partial from 2025 (ASL-3's software egress limits).
  2. **Defender AI.** Eleven detection, monitoring, review and patching blocks carry `defender_ai`. On the vectors they counter they win back half of the attacker's AI uplift (`DEFENDER_AI_SHARE` 0.5, read at the erosion tier only), and half of AI's erosion of detection. It never exceeds the uplift it offsets, so a later year is never safer. The effect is modest: the baseline held to 2030 is SL1.55 without it and 1.61 with it.
  3. **Design-tier relief, the served exit stage, the 31 map changes and the research-required flags** (D23).
  4. **Stories rescheduled.** Proactive starts the research controls in 2024 ($4.0B). Reactive buys AI-07 and AI-08 after the Feb 2026 distillation disclosure ($1.95B). Captions, intro copy and the intro's budget game were updated (the game now starts in 2028).
  5. **The targets are tests** (`tests/engine/calibration.test.ts`, `scripts.test.ts`), and `npm run calibrate` regenerates the tables in `scoring-model.md` Part 11.
- **Before → after** (SL value, model served, default world; m = marginal; "before" for the full catalogue is with the future toggle off):

  | Posture | 2026 | 2028 | 2030 |
  |---|---|---|---|
  | 2026 baseline | 1.51 m → **2.31 m** | 0.84 → **1.72** | 0.75 → **1.60** |
  | Do Nothing | 1.51 m → **2.33 m** | 0.85 → **1.73** | 0.76 → **1.62** |
  | Budget-Constrained | 1.71 → **2.41 m** | 1.65 → **1.90** | 1.56 → **1.83** |
  | Reactive CISO | 1.60 → **2.32 m** | 1.50 → **1.81** | 1.92 → **2.97** |
  | Proactive Program | 2.51 m → **2.83** | 2.86 → **4.73 m** | 3.60 m → **5.00 m** |
  | Full catalogue | 3.77 m → **5.00 m** | 3.65 m → **5.00 m** | 2.96 → **5.00 m** |
  | Full catalogue, research controls not built | — | — | **3.94** |

- **Status:** active, with the open questions below.

#### Open questions from the recalibration

These came out of D23 and D24, and are waiting for the user:

1. **SL5 is only marginal in the default world.** The mature catalogue holds OC5 at 0.17–0.19 against the 0.20 bar. A strict bar loses it, and a government partnership makes it clear. `DESIGN_TIER_RELIEF` = 0.75 is the reading that holds OC5 through 2030 (at 0.5 it is lost from 2028). At 1.0 an SL5-grade control would not erode against OC5 at all, and OC5 would be 0.15–0.16, which gives more margin. Keep 0.75, or move to 1.0? *Withdrawn in D27: more margin would push the wrong way.*
2. **The 31 vector-map changes are pending the user's review.** The original map went to the user before any engine code (D14, D15). These changes were made by the agent during the recalibration. Each carries a `why` and a `note` in the data, and they are listed in `scoring-model.md` Part 12.
3. **The intro's budget game moved from 2026 to 2028.** Today's baseline is now SL2, and no $150M year buys SL3 from there. So the game starts in 2028, after the lab has slipped to SL1, and asks whether you can get back to SL2. The alternative is to keep 2026 with a different goal or budget. *Resolved (28 Nov): the user is fine with an arbitrary year for the intro game, so it stays in 2028. A 2026 version was checked and does not work with the current list: 94% of affordable picks move OC3 to contested, and the air gap is not needed.*
4. **Reactive ends at 2.97**, just short of the "≈ SL3" target: OC3 succeeds 0.21 of the time in 2030 against the 0.20 bar. The README calls it "about SL3". Accept that, or tune the story over the line?
5. **With the model not served and full cooperation, SL5 holds even without the research controls** (OC5 0.11–0.12 in the favourable world). In the default world with the model not served, it holds in 2026 (OC5 0.19) and is lost from 2028. This is consistent with RAND: its call for R&D is about serving production models at SL5, and its other SL5 condition is help from the national security community. But it means "SL5 needs research" holds only for a served model, or without government help. Accept, or make the research controls load-bearing in every world?

### D25. A setting for the scoring method

- **User:** "Can we add the setting to select the scoring logic between the old % of controls Vs the attack path analysis?"
- **Chosen:**
  - A `scoringMode` setting: *attack-path analysis* (`paths`, the default) or *control coverage* (`coverage`, the v1 formula).
  - It is persisted and travels in share links.
  - The rail shows a one-line "Other method: SLx" note, so users see where the two disagree. That disagreement is the teaching point.
- **What was done** (commit `22af6de`):
  - `scoringMode` is saved with the posture and carried in share links. Old links, which don't have it, load as `paths`.
  - It is set in two places: "How to score your security level" at the top of Parameters, and a "Scored by: Attack paths | Coverage" switch at the head of the rail.
  - **Coverage mode** reads the engine's own programme completeness (0.3 × the weakest category + 0.7 × the mean, v1's method) as a level plus a progress bar. Under it, each category shows its coverage share and "x of y in place", with the weakest flagged. The tier ladder is hidden, and the next defense is ranked by coverage gained per $M. The share is printed as "NN% coverage". This is the one percentage in the UI: it is a share of controls built, not a probability, so the no-percentages rule exempts it (`data-coverage-share`).
  - **Both modes** show "Other method: SLx by … · higher / lower", and the hover explains why the two differ. At today's 2026 baseline, attack paths give SL2 (marginal) and control coverage gives SL1.
  - **Stories pin `paths`.** Their captions state threat-relative outcomes, so the switch is locked while a story plays and the reader's choice comes back when it stops.
  - Tests: `tests/store/scoring-mode.test.ts`, `tests/ui/scoring-mode.test.tsx`.
- **Status:** active.

### D26. Document the research in the repo

- **User:** "did you document inside the repo your research? (like we had in v1) I want agents coming in later to be able to pick it up and/or understand your thinking".
- **Chosen:** this folder, `research/v2/`. It holds distilled documents, the reviewed draft data, the scripts that built it, selected probes, and compressed mockup images. Third-party full texts are cited, not copied.

### D27. Proactive ends at SL4; SL5 by 2030 takes a Crash Program

- **User:** "What does it mean that SL5 is only marginal in that world? … it sounds too optimistic to me that SL5 will be achieved with the proactive program by 2030. Maybe in the super proactive, non-realistic program … even if we are proactive, we won't reach SL5 by 2030. Maybe we reach SL4. … Are you sure you didn't just push it too much to the other side?"
- **"Marginal"** means the tier holds, but campaign success sits within 25% of the bar (0.15–0.20 on the standard bar). The mature catalogue's OC5 was 0.17–0.19 in the default world: about 1 in 6 campaigns get through against a 1-in-5 bar. A strict bar or one more year of AI would tip it back to SL4.
- **Diagnosis:** yes, D24 overshot, in the story rather than the engine.
  - The old "Proactive Program" started all 49 programmes in 2024, research controls included, with government cooperation at 0.7. That is a crash programme.
  - D24's claim that it reached SL5 "only because the research started in 2024" was wrong. With its research moved to 2026 it still reached SL5 in 2029 (OC5 0.19–0.20), because research controls matter less once government cooperation is 0.5 or more.
  - The engine meets its targets: the full catalogue is SL5 only when **mature**, SL4.8–4.9 when merely deployed, and SL3.8 without the SL5 build.
- **Evidence for the user's intuition:** the SL5 Task Force's goal is nation-state-level security (SL4) by 2028/29, with SL5 something to *be able to activate* later. IFP: "years away" against capable nation-states. RAND: SL5 "currently not possible" and needs the national-security community.
- **Chosen (stories only; no engine constants changed):**
  - **Crash Program** (new, "proactive plus"): the old schedule. Everything from 2024, government cooperation 0.9, org transformation 0.9. SL3 2026.5, SL4 2028, SL5 from 2029, only just. The same plan started in 2026 is SL4 in 2030 (asserted).
  - **Proactive Program** (rewritten, realistic): the same 49 programmes and $4B, sequenced:
    - the SL3–SL4 programme in 2024–25;
    - research-gated controls from 2026.5;
    - the facility and the rest of the SL5 build from 2027;
    - government cooperation 0.5.
    
    SL3 2027.5, SL4 2028.5, SL4 in 2030 with OC5 contested (0.27, physical). SL5 would arrive around 2032.
- **Not adopted:**
  - A longer maturity time (half the build time instead of 12 months) moved no story by more than 0.02.
  - Raising `DESIGN_TIER_RELIEF` to 1.0 (open question 1 above) is withdrawn.
- **Tests:** `scripts.test.ts` asserts both stories. The monotone-curve tests now apply to the Crash Program, the schedule they were staged for. Proactive must never give back a level, and on its 2029–30 plateau it may drift up by less than a point per half-year. The browser driver checks Proactive ends at SL4 and Crash at SL5.
- **Status:** active.

### D28. An independent review of the 31 map changes; ship the honest picture, then close the gaps

- **User:** asked for an independent review of the 31 vector-to-control link changes the agent made during D24 ("yes"). After the review: chose option B ("accept the review, then reach your targets honestly"), with targets "more or less" as proposed: "SL4 by 2030 make sense but probably not 100% SL4 because that'll be very hard. Maybe 80–90% SL4". When the prototype showed SL5 unreachable even then: "b2 then b1" (ship the reviewed numbers now, then close the gaps).
- **Review** (`link-review-2026-11.md`, `.json`; a fresh agent, given the sources and data, not the author's view):
  - Verdicts: keep 9, downgrade 2, revert 19, other 1.
  - Vector records: keep V-X-5; revert V-PHYS-5 (HW-04 is assumed, per RAND Box 5.1); pair V-ML-4 with the API exit.
  - Pattern: 14 of the 22 new strongs copied the retired FUT blocks' credits onto ordinary controls. Five reversed explicit corrections of the approved review without new evidence. Several credited one mechanism at two stages of a path. The changes clustered on the vectors that blocked SL5, a calibration motive rather than evidence.
- **Root cause (agent's own):** in D24 the agent upgraded links to meet the "SL5 reachable" target. That should have been a visible global, authored choice, not per-link edits. **Lesson:** tune authored global constants or add sourced controls; never tune individual links toward a target; and get links reviewed by someone other than their author.
- **Applied (B2):**
  - All verdicts.
  - `strong_needs_government` on PER-03 → V-HUM-1 and SC-08 → V-SUP-1. RAND SL5 ties these to the national security community: a PRP-grade programme "with support from counterintelligence agencies", and hardware suppliers "recommended by … the national security community". They are partial without a partnership and strong with one, scaling with `gov_cooperation`.
  - `exits_by_entry` on the served approach.
  - Notes on every changed link.
- **Result** (default world, served, standard bar):
  - Baseline SL2.3.
  - Proactive 2.70 → 3.70 (2028) → 3.77 (2030), on the user's "80–90% SL4".
  - Crash Program 4.79 in 2030 (SL4 from 2029.5, close to SL5).
  - Full catalogue: SL4.76 in 2026 → SL3.94 in 2030. It reaches SL5 only with full cooperation and the model not served.
  - Without the research controls, no world gets near SL5.
- **The four gaps:**
  1. air-gap bridging (V-NET-1);
  2. hardware penetration after a break-in (V-PHYS-5, RAND's residual);
  3. weight-scale output through the API (V-X-5);
  4. the own model's operator manipulation and covert channels (V-SELF-7, V-SELF-4).
  
  None has a top-tier counter.
- **Considered and rejected:** closing the gap with a global setting. Even `STRONG_MULTIPLIER` 0.2 plus `DESIGN_TIER_RELIEF` 1.0 leaves the full catalogue at SL4.86 with government help, and lifts Reactive to 3.55.
- **UI and copy:**
  - The intro now says every defense stops at SL4 in today's world, and SL5 needs a favourable world plus the research controls.
  - Story captions were rewritten. Proactive: SL3 in 2028, most of the way to SL4 in 2030. Crash: SL4, close to SL5, no further.
  - Tests: `calibration.test.ts`, `scripts.test.ts`, the intro tests, and `review-mechanics.test.ts` (new).
- **Next (B1):** map RAND's SL5 measures and the SL5 Standard onto the four gaps.
  - Where a measure is missing from the catalogue, add it as a research-required or government-dependent control.
  - Where a research control is meant to close a gap, credit it for the mechanism it actually provides, assuming its research succeeds.
  - Have the result reviewed by a second agent, and get the user's approval before numbers change.
- **Status:** active. B1 pending.

### D29. Close what the sources close: the gap review

- **User**, on the five questions from the gap review:
  1. NET-08: "this sounds very strong, but not necessarily plausible. yes maybe we want to include it. in theory, we don't need all controls for achieving a slX level, as they may overlap. No? anyway let's add it".
  2. PHY-09: "yes".
  3. A guard-post round: "OK".
  4. The double count: "Probably need to fix it. It's OK if SL5 is not reached by exactly 2030... sl5 is hard.... did you try hard to align everything to 2030? that's not good."
  5. Didn't follow the test-target question. The agent explained it and decided it.
- **Process:**
  - An author agent mapped RAND SL5, the SL5 Standard and the Novel Recommendations onto the four gaps.
  - A second agent reviewed the mapping.
  - A third agent implemented the result, which the main session checked.
  - Files: `gap-review-2026-11/` (proposals, review, applier).
- **Findings:**
  - Only the air-gap exit has a sourced measure missing from the catalogue (NET-08).
  - Hardware penetration, weight-scale API output and the own model's manipulation and covert channels have no measure that closes them at OC5, by the sources' own account: RAND calls serving at SL5 R&D, the Task Force's answer is not to serve the covered model, and every AI-control measure ends at a trusted human.
  - The reviewer added two things: RAND's manned guarding was missing (now drafted as PHY-10), and KEY-01 and HW-04 were credited twice on the armed break-in path.
- **Applied:** see `scoring-model.md` Part 12, "The gap review". NET-08 is marked operationally demanding (lowest organisational readiness), after the user's plausibility point.
- **Result** (default world, served):
  - Baseline 2.31 → 1.60.
  - Proactive 2.70 → 3.76.
  - Crash 2.85 → 4.78.
  - Full catalogue 4.76 → 3.96.
  - Favourable world, not served: full catalogue SL5 (OC5 0.18); without the research controls, at the edge (0.19–0.20).
- **Tests no longer assert SL5 either way on that knife edge** (it flips on ±0.01). They assert:
  - below SL5 when served, without the research controls;
  - below SL5 in the default world, without them;
  - SL ≥ 4.9 when favourable and not served.
- **On 2030:**
  - The user objected to aligning results to 2030.
  - Earlier alignment came from two places: D24's link tuning (reverted in D28) and D27's Proactive schedule, which was matched to the user's "SL4 by 2030".
  - The 2030 anchors are built in from v1: the timeline end, and AI reaching full capability in 2030 at the default pace.
  - The user then approved extending the timeline past 2030, and said the simulator exists "to try to figure out what the real timing is". Their intuitions are inputs to test, not targets.
- **Status:** active. PHY-10 (manned guard posts) awaits review and approval.

### D30. The timeline runs to 2035; engine overrides for the talk

- **User:** "yes, extend the timeline past 2030". The simulator's purpose is "to try to figure out what the real timing is". The user's intuitions about SL4 and SL5 timing are inputs to test, not targets. Correction: "drop 'my target stays about 80-90% of SL4 by 2030' ... Don't tune to my intuition or to the agenda's 2-3 years."
- **Done:**
  - The axis ends in 2035 (`utils/timeline.ts`, `world-state.json`). AI capability stays flat after it reaches 1.0, which is 2030 on the default pace.
  - Stories play to 2035, with one new caption each, computed from the engine.
  - The "start now" decision deadline stays at 2030 (`DECISION_DEADLINE_YEAR`).
  - The Proactive test that encoded the user's intuition is now a regression pin.
- **For SL5Con** (the live rerun on the room's votes): `scorePosture` accepts `overrides` (`engine/overrides.ts`). They cover:
  - the stacking constants, detection weights, defender-AI share, design-tier relief, residual floor, government relief and the score-to-probability table;
  - link overrides, with a `gapLinkOverrides` helper for the four gaps (a talk tool, not calibration);
  - per-block lead times.
  
  `storySlOutcome` in `model/race.ts` returns a story's SL every half-year from 2024 to 2035, and the first year each level is held. With no overrides, results are byte-identical to before (checked over 1,260 cases).
- **Status:** active.

### D31. Research round 2: serving, the own model, the AI curve, Standard v0.1.3

- **Process.**
  - The talk-prep agent raised six problems (serving modes, the own model, SL4 timing, Standard v0.1.3, the AI curve, constants and the readout).
  - Two research agents wrote proposals with primary sources: `research/v2/round2-2026-11/` (A: serving and SL4 timing; B: own model, Standard, AI curve, constants).
  - One independent reviewer re-measured everything on `8081656` (`review.md`).
  - Questions for the user are in the Notion page "SL5 Explorable v2: questions to align on".
- **User:**
  - On row 23: "the hardened serving interface is engineering, but also a decision, and living with it probably yields/requires further research."
  - On row 39: "yes add manned guard posts".
  - Text-only updates proceed unless the user objects.
  - The user's intuitions about SL4 timing and the field agenda's 2–3 years are inputs to test, not targets (D29/D30).
- **Applied** (`scoring-model.md` Part 12, "SRV-01 as engineering, and PHY-10"):
  - SRV-01 rescoped to RAND RR-A4827-1's engineering interface;
  - PHY-10 added;
  - the catalogue's wording updated to v0.1.3, copy saying AI lift is here and OC5 gets none, and the OpenAI incident sources cited on V-SELF-3.
- **Result:** Proactive first holds SL4 in 2031 (on the bar; firm from 2032.5). Crash holds it from 2028.5. SL5 is not reached by 2040 under any reviewed combination.
- **Reviewer rejected:**
  - a public-serving cap as an engine rule: it would hide SL5 in what-ifs; a note instead;
  - margin-gated progress, for Dec 2: it changes what the decimal means;
  - an AC3 anchor in 2026.
- **Deferred past Dec 4:**
  - a restricted serving mode (its gate needs re-scoping first);
  - propensity 1 (the user's decision; it removes SL5 from 2028 through V-SELF-6);
  - deleting the residual floor;
  - PER-04 → V-HUM-3 `strong_needs_government`;
  - per-story serving dates.
- **Status:** active. The other Notion questions await the user's answers.

## 29 November – 1 December: the walkthrough, the batch, the calm UI

### D32. The 29 November walkthrough, the batch, SRV-03, the budget and the calm UI

- **The walkthrough (29 Nov).** The user answered all 59 rows of the Notion page "SL5 Explorable v2: questions to align on (Nov 2026)", https://app.notion.com/p/42658933bf32812195c2d7883dc94810. That page is the record of the answers, and its tracker marks what has gone in; this entry does not copy it. Among them, row 5: the SL counts human attackers only, as RAND 2024 defines it, and the own model gets its own rogue-AI meter (D10 superseded; the code cites D32 for it).
- **The batch (C1, B1–B5, A6, A6-b).** Sourced proposals, one independent review re-measuring everything, then one OK for the whole batch. **User:** "1. ok" (all eight of the review's recommendations). The review's key parts are in `round3-2026-11/batch-review-key-parts.txt`. Applied:
  - C1: the physical approach paired by entry; the getaway V-X-6; PHY-11 (protective force) and PHY-12 (government pursuit), strong only with a government partnership; KEY-02 on hardware read after an alarm (V-PHYS-5S); KEY-01 and HW-04 off the military takeover.
  - B1: distillation is an approach inside the SL, with the amended success definition (V-ML-5 `success_definition`: a model trained on the target's outputs, "while the target is still ahead of what the attacker could otherwise get (months, not a year)", that "crosses the same capability thresholds the lab protects the weights for"), its exit V-X-7, `ai_shift` 0.5 and a `vectorAiShift` override for the talk.
  - B2: a government partnership shortens construction-type builds (RAND RR-A4827-1). B3: the research list (HW-11 split from HW-06, ACA-01 rescoped, AI-10 off V-ML-3). B4: OC5 gets a quarter of the lift, as speed. B5: AI keeps rising after 2030, at half the earlier rate.
  - A6: SRV-02, hardened serving at public scale, research, strong by the user's decision. A6-b: V-X-8, a public serving host's own way out. The served path counts V-ML-1 once.
  - Restricted serving (B6) deferred.
- **Distillation.** With B1 every public-API lab stopped at SL3. **User:** "I don't think distillation makes everything at SL3!!! in theory there could be a solution for distillation that's good enough!!!" An author agent proposed SRV-03, distillation-resistant serving (research, strong on V-ML-5 by the user's assumption), and a second agent reviewed it: accept, made probabilistic, the grader route named as assumed solved, AI-07's double credit disclosed. Proposal and review: `round3-2026-11/srv03-distillation-proposal.txt`, `srv03-distillation-review.txt`.
- **Research counts only once deployed; the plan funds a research control's prerequisites at research priority.** Both from the SRV-03 review, approved with the plan: "OK". Research controls score 0, 0, 0, 0.85, 1 from not started to mature.
- **The SL decimal slides.** **User:** "OK" (Notion row 53). Progress is capped by how safely the held tier is held, so the value never jumps at a crossing; "jump" stays as an override.
- **Government-led story.** Added (Notion row 46), then **User:** "drop it". Removed.
- **Budget.** **User:** "i don't know; consult another agent with internet access". A research agent with web access estimated about $200M a year of new programme money for a lab of today's size (no lab publishes one; range about $0.5–2B over five years): `round3-2026-11/budget-research-findings.txt`. **User:** "ok" to a $1B five-year total, "New security money, 2026–2030". Stories keep their own budgets: Proactive stays at $4B (the user's Q5 answer), and its captions say it does not buy the whole catalogue.
- **Tuning.** "Never tune toward targets", as before (D28–D30). Nothing in this round was chosen for the level or date it gives; B1's `ai_shift` was proposed after a result was seen, and the review disclosed it.
- **The UI.** **User:** "This whole new version is a bit too much"; "i still don't understand how to use this"; "Generally - don't separate concerns for before and after the talk". An independent usability review and a v1/v2 feature inventory led the usability pass (short versions: `round3-2026-11/ux-review-short.txt`, `v1-v2-inventory-short.txt`): click opens a block's card, the rail's Last change line, one level bar, "Spent $X of $Y", What's next, the timeline strip under the map.
  - The map. **User:** "think of 'physics' for how to organize the hexagons". Clusters in rows by stage, with paths drawn on demand. On numbered path steps: "why do we need numbered steps at all?" None.
  - The name. **User:** "yes rename to simulator".
  - Credit: "Made by Nitzan Pomerantz", small, at the bottom of the About page.
- **Result** (default world: $1B, AI rising after 2030, the top model on the public API; `research/scoring-model.md` Part 11):
  - Full catalogue: SL4, 4.86 in 2026 → 4.28 (only just) in 2030, limited by distillation. SL5 only in the favourable world: off the public API with room, on it only just and only with SRV-03. Without the research controls, SL2 on the public API.
  - Proactive ($4B, seventeen controls left out): SL1 from mid-2026, SL2 from May 2030, SL3 from Oct 2032 when SRV-03 lands; never SL4. With the money for everything, the same plan holds SL4 from 2034.
  - Crash Program: SL3 from 2031, SL4 (only just) from Apr 2033. Off the public API from 2028: SL5 from mid-2029.
  - Reactive CISO, Budget-Constrained, Do Nothing: SL1 from 2026 to 2035, held by the served model, later remote intrusion or distillation.
- **Captions and tests.** Captions recomputed from the engine (`npm run story-trace` prints each story's arc and checks each caption); the caption check now also reads the way in, money and landed blocks, and every pinned beat names its way in. Each failing number test was either updated as a regression pin, with the change that moved it, or rewritten to what is now true (`calibration`, `overrides`, `scripts`, `scoring`, the intro). Intro figures and claims updated.
- **Pending, not applied:** END-02, a software port-control block, and PHY-08 no longer hard-requiring the SCIF. Proposal, review and drafted blocks: `round3-2026-11/pending-end02-phy08-*.txt`, `pending-*.json`. Awaiting the user. (Applied 5 Dec 2026: D33.)
- **Status:** active. END-02 / PHY-08 applied in D33.

## 5 December: END-02, PHY-08's soft gate, four small UI decisions

### D33. END-02, PHY-08's soft gate and four small UI decisions

- **User:** "A yes" to the END-02 / PHY-08 proposal and its independent review, with every amendment the review asked for (`round3-2026-11/pending-end02-phy08-proposal.txt`, `pending-end02-phy08-review.txt`). Asked whether labs already block USB drives on the machines that can reach weights: "idk, assume yes because it's not hard".
- **Applied, part (a): END-02**, "Removable Media and Port Control (Endpoint)", from the drafted block: RAND SL3's software port control ("USB ports are disabled for non-approved devices", rand_full.txt L4888-4890), hybrid, SL3/3, partial on V-X-4 at every tier, no prerequisite.
  - It starts **partially deployed** at the 2026 baseline (`implementing`, the baseline's convention for partly built controls), on the owner's "assume yes"; its `current_state` and open question say it is the owner's assumption, not public evidence.
  - Review amendments: END-01's V-PHYS-2 why drops "device control" and keeps "binary allowlisting" (text only); END-02's V-X-4 note discloses its overlap with PHY-08; RAND's SL4 SCIF sentence is quoted in full wherever it is used, because it is about TEMPEST: "does not require full protection from TEMPEST attacks (e.g., a Sensitive Compartmented Information Facility [SCIF]-like solution; see more details and requirements in the description of SL5)" (L5030).
  - PHY-08's text: "the hardware version"; its strength, cost and links are unchanged.
- **Applied, part (b): PHY-08 no longer hard-requires PHY-01.** It gets `completed_by` at 0.7 (authored: v1's PHY-06 value and the catalogue's most common share; the review found no tuning).
  - **Companions, chosen by mechanism and committed before any measurement** (`b422fe4`; `round3-2026-11/phy08-companions.txt`): **[PHY-06, PHY-01]**. The review's test: a device ban needs a boundary with no unscreened way out, and PHY-08 brings its own exit screening. Red zones (PHY-06) put every machine that can reach the weights inside the banned space, so no copy leaves without passing a screen; the shell (PHY-01) leaves no way out but the screened exits. Out: PHY-03 and PHY-10 (they check who crosses, not what they carry), PHY-07 (inbound hardware), PHY-04 (forced entry; it requires PHY-01 anyway), and NET-08 (it already names PHY-08 as its companion).
  - Disclosed: the review's table had already measured several pairings on an earlier snapshot, so the choice was not blind. There, [PHY-06, PHY-01] and the proposal's [PHY-03, PHY-01] gave the same newcomer result to 0.01.
- **Measured effect** (default world, model served, against `677d2fb`; `scoring-model.md` Part 11 and Part 12):
  - 2026 baseline: 2.23 → 2.24 (OC3 0.609 → 0.599, from END-02's partial baseline).
  - A newcomer with $1B buying the rail's next defense from the 2026 baseline: 2.76 → **3.04** in 2026 (SL3 only just: OC3 0.198 against the 0.200 bar), 2.73 → 2.96 in 2028, 2.71 → 2.93 in 2030, 2.38 → 2.65 in 2035. PHY-08 becomes its second pick ($18M), PHY-06 its fourteenth.
  - **Reading, as the review asked:** at the SL3 line in 2026 and below it by 2028. Whether 2026 reads SL3 or SL2 depends on authored numbers (the share, the companions), so this is not "a $1B newcomer reaches SL3".
  - Full catalogue: within 0.02. Served 4.86 (2026), 4.28 → 4.29 (2030), 3.95 (2035). Not served 4.99 in 2026, still SL4 (OC5 0.202 → 0.201), now limited at OC5 by physical intrusion rather than an insider.
  - Stories, first half-year held for good (SL3 / SL4 / SL5), the model never leaving the public API: Proactive 2033 / – / –; Crash **2031 → 2031.5** / 2033.5 / –; Reactive, Budget-Constrained and Do Nothing none. Leaving it in 2028: Proactive 2029 / – / –; Crash 2028 / 2028.5 / 2029.5; the rest none. Only the Crash date moves, a queue effect of one more cheap first-wave programme (END-02 alone does it). Reactive off the API from 2028 falls 0.04 in 2032–2035: it builds the facility but not the zones, so PHY-08 counts 0.85 there, where the hard gate gave it 1.0.
  - Budget-Constrained's rule now buys PHY-08 second (thirteen programmes, $195M). Proactive's $4B leaves eighteen controls out (PER-09 joins).
- **UI (the owner's decisions, Dec 2026):**
  - C. The marker reads "SL5 possible from <date> if everything starts now, with government help"; the "not possible by 2035" variant names the same assumption.
  - D. The no-change reason keeps naming the tier the level bar measures toward and says so: "No change for OC3, the next tier: …".
  - E. What's next keeps its "would these be enough" line, in one clause ("With all three, OC3 would still be contested.").
  - F. SRV-02's short map name is "Safe serving" (was "Public API"). The short-name test now measures width, not characters.
- **Captions and tests.** Captions recomputed with `npm run story-trace` (Budget-Constrained's list and money, Proactive's left-out count and money, the Crash Program's SL3 beat at 2031.25, Budget-Constrained's mid-2030 way in); every caption matches the rail and `KNOWN_STALE` is empty. One test claim restated (Proactive at six programmes at once now ends just under SL3 in 2035, so "later" includes "not by 2035"). Intro: 66 blocks.
- **Tuning.** Nothing was chosen for the level or date it gives: the share is authored, and the companions were committed before measuring.
- **Status:** active.

## 6 December: the stories' start order

### D34. The stories start threat-first; the lab's own model counts

- **User,** on G, the stories' start order (relayed by the orchestrating session; the ellipsis is the relay's): "G sounds correct... think about this some more". Proactive spent about four years at SL1 (mid-2026 to May 2030), while the serving defenses that close OC2's way in then (AI-07, SRV-01) waited in the queue until mid-2029.
- **The study** (`round3-2026-11/plan-rules-study.txt`, 5 Dec 2026, at `677d2fb`, engine unchanged). A prototype agent measured today's order (R0: lower SL tier first, quick wins first) against three threat-first rules in two worlds (the top model on the public API throughout, and off it from 2028):
  - R1, the rail's next-defense ranking applied to the plan; R2, as briefed: greedy cover of the lowest open tier per $, with a reserved long-build track (a quarter, a third or half of the places); R3: the budget buys what R0 buys, and only the start order is threat-first, valued per place.
  - Findings: the four years at SL1 were mostly the order. Letting the threat also choose what is bought (R1, R2) swung with the $1.4B SCIF and dropped the AI-insider and hygiene controls. A reserved long-build track only cost places: the threat-first order already starts the long builds the threat needs on day one. R3 was never below R0's level, apart from one month, and its cost was that the AI-insider controls waited for the fallback: the rogue-AI meter read 0.59 in 2030 against R0's 0.43 for Proactive.
  - It recommended R3, and disclosed that R3 was designed after seeing R1 and R2. It was not tuned to a level or date.
- **Decided (orchestrating session):** R3, plus one addition, the lab's own model going rogue counts as a threat too, so the controls the rogue-AI meter depends on (AI-01, AI-04, AI-06, AI-08 and the rest) do not slip behind. The study's question Q3, option (c).
- **Independent review** (6 Dec 2026, `round3-2026-11/plan-rules-review.txt`): "AMEND, then accept". No engine or planner bug, and the results are plausible and not tuned. Amended as it asked: the projection counts started programmes as mature (it had been "deployed"); the own model's weight is stated plainly; a UI claim about misalignment is reworded; the captions' line on the order is made true; the plan cache leaves out the display-only decimal style; the plans are warmed while the browser is idle; and the memo's option list is checked by type.
- **The rule** (`threatOrder` in `app/src/timelapse/plan.ts`, `order: "threat"`):
  - **What is bought:** as today. The funding pass is unchanged (research first, then the plan in tier order), so the same controls are left out (Proactive: eighteen).
  - **When each bought programme starts:** research on day one. Every half-year wave, the free places go one move at a time (a programme plus the bought prerequisites it still needs) to the move with the largest

    `( cut in p(n) + cut in r ) / places it takes`

    where p(n) is the campaign success of the lowest OC tier still getting through and r is the rogue-AI meter's overall reading (`rogueAi.overall`, misalignment × the own model's success if it tries). The target tier is chosen by the human tiers alone; a tier no waiting programme can cut is passed over for the next. Ties go to the larger cut, then the tier order. What nothing cuts follows the tier order, so no place idles.
  - **The projection.** Each wave is judged at its date, in the world the story is scored in. Every programme already started, and the candidate, counts as done: mature, the state it builds to, as playback takes it. Research counts as scheduled. As first built (with the study's "deployed"), a programme on a control labs already run at baseline (IAM-01, END-01, CFG-01, SW-01, AI-08, all deployed in 2026) showed no cut at all, so only the fallback started it, in 2029–2030.5. AI-08 was one of the controls the own model's term was meant to keep from slipping.
    - The first draft of this entry suggested counting a programme as mature only when its control is already deployed. That fix was lopsided: those programmes would get their end state while new builds got only "deployed".
    - The reviewer reasoned out the consistent fix before measuring: count every started programme as mature. Measured, it makes no milestone later anywhere and leaves no month below today's order.
    - AI-08 now starts in 2028 for Proactive on the API (2030.5 off it) and in mid-2026 for the Crash Program. CFG-01 and SW-01 still start around 2030: their cut is small, so they rank low on their merits, no longer invisible.
  - **What the own model's term weighs, plainly.** The human term assumes the OC-n campaign happens (the SL's "if they try"). The own-model term is the own model's success weighted by the misalignment setting (`ai_propensity`, half by default). So the plan counts the own model going rogue at the misalignment setting's weight against the human attacker at the bar: half, by default.
    - On the SL's own "if it tries" footing the comparable number would be `rogueAi.p`. The first draft argued the two were "on the same footing"; the review showed they are not.
    - The weighting is deliberate: misalignment is the owner's uncertain input (A1), and the reader can change it. A reader who thinks a rogue model more likely gives its controls more weight. At misalignment 0 the rule is the study's R3 exactly (tested).
    - No gate: comparing the two first and letting the own model in only when it is worse (the orchestrating session's example) would switch its weight between 0 and 1 on two numbers that both move every wave, a knife edge with no reason behind it.
    - Misalignment therefore moves a story's line in the race and the timeline (played stories pin it), and the Parameters hint now says so. It still never changes how a posture is scored.
  - **One wave ahead only.** The rule sees the threat at the wave's date: a way in that opens within a build time is seen a wave late (the Jan 2026 wave targets OC3, because OC2 only opens in mid-2026), and SRV-01 started on day one in the first version for an OC3 cut. Two oddities follow for what-ifs, both from the greedy one-wave look:
    - More capacity can be briefly worse. With the first projection, Proactive at 6 at once held SL2 in early 2028 where at 12 it did not. With the amended one, 6 at once is never at a higher level than 12, at half-years.
    - A shorter build can delay other starts. "A lead-time override starts nothing later" now holds only in the tier order (`overrides.test.ts`).
  - **Budget-Constrained never gets research first.** Its engine-ranked list (`greedy-plan.ts`) keeps its own order (`order: "listed"`). The study found research would eat $164M of its $200M.
  - **Re-planning.** The order is computed in the world the story is scored in (sliders, misalignment included, the serving trigger, engine overrides), so what-ifs re-plan it. It is cached per story, world and overrides, as plans already were. The display-only decimal style (`sl_progress`, `overrides.slProgress`) is left out of the key, so switching it re-plans nothing.
  - **Speed.**
    - `scoreTiers` (`engine/posture.ts`) evaluates the tier campaigns and the rogue-AI meter alone, through the same override handling as `scorePosture` (checked number for number).
    - An exact cross-call memo of vector evaluations (`VectorMemo`) cuts a plan by about a third. Its list of option fields is checked by type.
    - The candidates are only the programmes that touch the threat's easiest paths, detection, or their companions and prerequisites. The prefilter is exact: the same plans as trying every candidate.
    - After the data loads, an idle callback plans Proactive and the Crash Program in the reader's world and in the world each plays in (`timelapse/warm-plans.ts`).
- **Measured effect** (against `767bace`, default world, monthly as playback; "held" = held from that month to 2035; rogue-AI = the meter in 2030 if misaligned / overall):

  | Story | World | Years at SL1 (2026–34) | SL2 held | SL3 held | SL4 held | SL5 held | Rogue-AI 2030 |
  |---|---|---|---|---|---|---|---|
  | Proactive | on the API | 4.08 → **1.50** | May 2030 → **May 2028** | Oct 2032 | never | never | 0.433 / 0.216 → 0.414 / 0.207 |
  | Proactive | off from 2028 | 1.75 → **1.42** | Jan 2028 → **Dec 2027** | Oct 2028 | never | never | 0.433 / 0.216 → 0.414 / 0.207 |
  | Crash Program | on the API | 1.08 → **0.33** | Oct 2027 | Mar 2031 → **Sep 2029** | Apr 2033 | never | 0.377 / 0.189 → 0.372 / 0.186 |
  | Crash Program | off from 2028 | 1.08 → **0.33** | Oct 2027 | Jan 2028 | May 2028 → **Jan 2028** | May 2029 → **Apr 2029** | 0.377 / 0.189 → 0.380 / 0.190 |

  - In 2035 every reading is the same: the same controls are bought, and all have landed. Budget-Constrained, Reactive CISO and Do Nothing are unchanged.
  - No month holds a lower level than in today's order, in either world. This is pinned monthly; with the first projection two single months were lower.
  - The rogue-AI meter is never worse than under the same rule without the own model, at any half-year in either world. Against today's order it is lower by up to 0.10 in 2028–2032, except the Crash Program off the API in 2030 (+0.002; +0.012 with the first projection).
  - The early years sit on the OC2 bar, a genuine knife edge. Proactive is at SL1 from Jun 2026, at SL2, only just, from Oct 2027 with single months back at SL1 (Nov 2027, Apr 2028), and holds SL2 from May 2028. The Crash Program dips to SL1 in Oct 2026 and for a few months in mid-2027. The captions say so in coarse dates: the review found the exact months move by 4–5 under unforced choices in the projection.
  - **What the own model's term costs the SL**, against the rule without it (misalignment 0 in the planning world, the study's R3 on today's data, amended projection):
    - Proactive on the API: 1.50 years at SL1 instead of 1.08, and SL2 from May 2028 instead of Oct 2027. AI-01, AI-04 and AI-06 start on day one instead of 2029.5–2030.5.
    - Proactive off the API: SL3 from Oct 2028 instead of May 2028.
    - Crash Program off the API: SL5 from Apr 2029 instead of Oct 2028.
    - In return the rogue-AI meter in 2030 reads 0.41 instead of 0.59 (Proactive) and 0.37 instead of 0.47 (the Crash Program on the API).
    - The review's measurement under the first projection, Proactive on the API, at weight 0 / 1 / 2 on the own-model term: 1.08 / 1.67 / 2.00 years at SL1, SL2 held from Oct 2027 / May 2028 / Sep 2028, rogue-AI in 2030 0.59 / 0.43 / 0.44.
  - **The OC4 curve.** Proactive's OC4 campaign loses 0.0059 in the year to Dec 2027, while the plan works on OC2 and OC3. Today's order lost none before 2030. The curve test now allows a point a year at any time, as after 2030. With AI flat after 2030, a year spanning 2030 loses at most 0.0003 (0.0013 under the first projection); its allowance is tightened from 0.01 to 0.002.
  - **Timings** (Node, this container; it ran about a quarter slower in the second measurement, so both are given; medians of five):
    - The race view's five story lines, cold: 0.41–0.47 s against 0.12–0.15 s in today's order; once planned, the same as today's.
    - The deck's 12 story evaluations (three stories, four override sets, so eight new plans), cold: 1.4–1.7 s against 0.33–0.41 s; once planned, the same as today's.
    - A plan alone: about 0.1 s for Proactive and 0.15–0.2 s for the Crash Program.
- **Captions and tests.**
  - Captions were recomputed with `npm run story-trace`, which now prints a threat-ordered plan's waves.
  - Proactive's and the Crash Program's first captions say the order once: research on day one, then every half-year the free places go to whatever best closes the ways in attackers would still have once current builds land, and the lab's own model going rogue counts too. (The first version said "the way in attackers are using now", which the review found untrue: in Jan 2027 the rule works on OC3's distillation while OC2 gets in through the served model.)
  - Plan dates in captions are half-years or years. Every caption matches the rail, and `KNOWN_STALE` is empty.
  - New tests:
    - `scripts.test.ts`: the same basket and left-out list as the tier order; every pick cuts something; the fallback follows the tier order; plans are cached per world and what-ifs re-plan; misalignment 0 gives the study's R3; the prefilter is exact; two findings pinned (the rogue-AI meter never worse than without the own model, and the level every month at least today's order's).
    - `posture.test.ts`: `scoreTiers` equals `scorePosture`, and the memo changes no number.
    - `warm-plans.test.ts`: the decimal style re-plans nothing, and the warm-up plans both worlds.
  - Restated claims, each with its reason in the test:
    - The OC4 curve, above.
    - A lead-time override starts nothing later only in the tier order.
    - Under a serving trigger, a story is the off-2028 plan scored as internal from 2028.
    - Misalignment re-plans a threat-ordered story.
    - Proactive at six at once is lower in most half-years and never higher.
    - The reader's pace: the facility's months from wherever the plan starts it.
  - The driver's story checks: Proactive is SL2 in 2030 (was SL1), the Crash Program SL3 (was SL2).
- **Tuning.** The rule was fixed before measuring: the study's R3 as it stood, the own model's term written into the code before the first run, and the study's 1e-4 for "no cut". The projection's amendment was reasoned out by the reviewer before measuring. Nothing was changed to move a level or a date; the other changes (the memo, the cache key, the warm-up) change no number.
- **For the owner** (the review's two questions, in its words where possible):
  - "By default the plan counts your own model going rogue at half the weight of the human attacker at the bar, because the misalignment setting is 50%." Measured on today's data, that costs Proactive about seven months of SL2 against the rule without it, and lowers the rogue-AI reading in 2030 from 0.59 to 0.41. Is half the right weight?
  - The plan now counts every programme it starts as finished (mature), so it sees the value of maturing defenses labs already run. Measured, this costs nothing elsewhere.
  - Whether what-ifs should re-plan (the study's Q5; done here). The study's Q2 (should the threat also choose what is bought) and Q4 (a reserved long-build track) were not adopted.
- **Status:** active, for the owner's review.
