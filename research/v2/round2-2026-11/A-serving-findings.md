# Serving as a decision, and SL4 timing: findings and proposals

Prepared 28 Nov 2026 on a snapshot of HEAD `9d027aa`. **No SL4 target:** the user's intuitions and the agenda's 2–3 years are inputs to test, not targets (D29; user correction, 28 Nov). Nothing in the repo was edited. These are proposals: under D28 they need an independent review and the user's approval before any number changes.

Files in this folder:

- `proposals.json` — the changes, machine-readable
- `engine-patch.diff` — P1; all 436 tests pass with HEAD data
- `data-patch.diff` — P2 and the restricted-mode stages; three engine tests fail with it, as expected
- `probe/` — the probe scripts. Apply the engine patch, then run `node app/scripts/run-ts.mjs app/scripts/probe-serving/<file>.ts`. The probes apply the data change in memory (`modes.ts → build()`).

(Saved by the main session from the agent's report, because the harness would not let the agent write report files.)

## 1. Summary

1. **The sources agree that serving a covered model to the public is outside SL5. They disagree about whether that is permanent.**
   - The SL5 Standard rules it out by definition.
   - RAND RR-A4827-1 shows that inference at OC5 grade for cleared users is an engineering problem, and calls the trade-offs "likely unacceptable in globally served and commercially focused" settings.
   - RAND 2024 expected public APIs to run under SL5 on ML-HSMs, once the R&D was done.
   - One correction to the talk agent: it is RAND 2024 that states the public-API-on-HSMs expectation. The 2026 report does not repeat it.
2. **The serving decision mostly moves the SL4 date. It does not move SL5.**
   - With P1 and P2, Proactive first holds SL4 in 2031 if its top model stays public (HEAD: 2032.5), in 2029.5 with restricted access, and in 2029 if internal only.
   - Crash first holds SL4 in 2028.5 public, and in 2028 restricted or internal.
   - Neither story reaches SL5 by 2040 in any mode. Once serving is restricted, the physical approach keeps OC5 at 0.21–0.25.
3. **The SL4 gap with the agenda comes mostly from lead times and Proactive's sequencing, not from AI uplift.**
   - Stories plan every block at its longest lead time. At the shortest, Crash holds SL4 in 2026.5, which is the agenda's 2–3 years.
   - Removing attacker AI uplift moves SL4 by at most 1.5 years.
   - Under the agenda's definition (implement the SL4 measures), v2's data puts SL4 later: Crash 2030, Proactive 2033. HW-04, chip-level tamper protection, is tagged first_required 4 but is research-required with a 48–72-month lead time.
4. **Serving is the biggest single lever on Proactive's SL4 date.** Public through 2030 gives SL 3.92 in 2030 and SL4 from 2031. Restricted by 2029.5 gives SL4 from 2029.5. (The user's intuitions and the agenda's 2–3 years are inputs to test, not targets; user correction, 28 Nov.)

## 2. Sources

Read status:

- FULL: read in full by the agent.
- PART: a fetched summary, or part of the page.
- NOT RE-READ: taken from the talk agent's list without rechecking.

| # | Source | Date | Status | Key quotes |
|---|---|---|---|---|
| S1 | SL5 Standard v0.1 (release 0.1.3), https://standard.sl5.org/ (PDF /SL5-Standard.pdf) | Mar 2026, updated 13 Nov 2026 | FULL (threat model, architecture, SC-7, SC-7(10), SC-7(21), open questions, changelog) | Value comes "increasingly from conducting internal automated R&D ... more so than from serving the model to customers". "The SL5 Network is air-gapped from external networks and supports model development, training, and internal deployment operations." SC-7: "Not applicable - SL5 Network contains no publicly accessible system components". SC-7(21): "Boundary protection mechanisms enable code deployment and API access while preventing weight exfiltration." SC-7(10): bandwidth caps "assume[] covered models are substantially larger than required outputs crossing the boundary; if this assumption does not hold, alternative controls are required." The mission is to "activate that security level within six months of choosing to do so" (not "3–6 months"). "preserving optionality for SL5 by 2028/2029 requires starting now." |
| S2 | RAND RR-A4827-1, Comer et al., *Highly Secure Inference Data Centers*, https://www.rand.org/pubs/research_reports/RRA4827-1.html | 4 Aug 2026 | FULL (the 51-page PDF, through a fetched copy; the landing page returns 403 to curl) | "No fundamental research breakthroughs are required." "$37 million to $50 million for a proof-of-concept facility and $277 million to $345 million for a larger, enterprise-scale version". "in as few as 14 months". "Under normal conditions ... two to two and a half years to deploy the SIDC, with an additional year to complete accreditation". "3 MW of compute (about 400 inference accelerators) ... (not commercial scale but ample for the use cases envisioned here)". Users: "A national security official in a classified facility ... via a classified network"; people screen inputs and outputs; 3–5 minutes of overhead per request. "likely unacceptable in globally served and commercially focused, low-latency environments". "none of the motivations above requires applying this high-security standard ... to commercial data centers providing global-scale services." Channel controllers: "$15 million to $22.5 million"; "prototype development (one year), followed by scaling and integration ... (ten months, partially overlapping)"; "cannot be substantially accelerated through additional funding alone". Footnote: "we do not use the SL5 designation". Models are "trained in nonsecure facilities". |
| S3 | RAND RR-A2849-1, *Securing AI Model Weights* (`research/rand_full.txt`) | 2024 | FULL | "More R&D is needed to enable organizations to support production models while meeting SL5 security requirements ... (HSM)-like devices". "We expect all production deployments (public API, internal, and on-premises) to use specialized HSMs ... We are unaware of an existing implementation". At SL4: "Specialized hardware for all external interfaces ... FPGAs ... ASICs". "While inference is (indirectly) accessible to the public, more-flexible interfaces are restricted". The SL4 TEE "does include protections against physical attacks (current implementations of confidential computing in GPUs do not)". "protecting models that are interacting with the internet against the most capable threat actors is currently not feasible ... may take significant time (e.g., five years)". "Harden interfaces for model access against weight exfiltration" is one of the priorities of which "most are feasible to achieve within about a year given prioritization". |
| S4 | *AI Security Priorities: A Field-Wide Agenda*, arXiv 2607.26069 (RAND, Irregular, Redwood, PANW, Hoover; S. Nevo senior author) | 23 Jun 2026 | FULL (the SL and confidential-computing sections) | Quote verified exactly: "AI labs can reasonably achieve SL-3 (defending against moderately sophisticated attackers) within approximately one year and SL-4 (defending against highly sophisticated attackers) within 2-3 years through private investment. However, achieving SL-5 (defense against nation-state adversaries with billion-dollar budgets) requires an estimated minimum of five years and necessitates active support from national security communities." Its only citation is RAND 2024, which gives no such durations. "SL-5 security requires air-gapped facilities at secure locations". "The gap between confidential computing demos and production systems is substantial." Its tier labels are looser than RAND's OC4 ("Standard operations by leading cyber-capable institutions", about $10M and a year). |
| S5 | Anthropic, *Risk Report: August 2026*, https://www.anthropic.com/aug-2026-risk-report | Aug 2026 | FULL (§1.2, §2.3, §4.5.7, §6.4, App. 6.6) | "we do not believe any frontier AI developer currently meets this bar; we do not either". "we do not expect to meet our ambitious industry-wide recommendations (specifically, security that can reliably stop attacks from well-resourced state actors) in time". ASL-3 scopes out "Sophisticated insiders, and nation-state attackers". "the incentive to steal our weights specifically is rising. As we strengthen controls on legitimate access—tighter customer verification ...". "the rate at which model capabilities are improving is generally faster than the rate at which we can build and mature our defenses". Model 2 is "somewhat more capable than Mythos 5 ... We do not currently have plans to release this model externally". "Mythos 5 is available to certain customers via Project Glasswing, and available for general access with additional safeguards as Claude Fable 5". Served on "Bedrock, Vertex, Azure, 1P". |
| S6 | Anthropic, *Expanding Project Glasswing*, https://anthropic.com/news/expanding-project-glasswing | 2 Jun 2026 | PART | About 50 partners, then about 150 more, each meeting security requirements. General access needs "highly robust safeguards", which it says no developer has yet. |
| S7 | OpenAI, *Path to Astra* | 1 Sep 2026 | PART | "Astra meets the Critical cybersecurity capability threshold". Access goes to "alpha testers" first. Nothing on weight security. |
| S8 | SL5 Novel Recommendations (`research/sl5_novel.txt`; marked superseded) | Nov 2025 | FULL | "train and host frontier models that pose a catastrophic risk exclusively on an air-gapped network. Serve customer inference with weaker models ... at SL4." "Isolated models can still indirectly serve the public." |
| — | METR (May 2026), NVIDIA CC (Oct 2026), AA26-251A, EO 14409, RAND RR-A4704-1 | — | NOT RE-READ | — |

Searches on 28 Nov found no published design for serving the public at SL5, no shipping ML-specific HSM, and no SL4 timeline other than S4's.

## 3. Findings

### 3.1 What the sources say about serving at SL5

- **Mode (a), public API with the same weights.**
  - Outside SL5 under S1: if the covered weights serve the public, a copy exists outside the SL5 Network.
  - S2 agrees in practice.
  - S3 sees a route through research (the ML-HSM), but nobody has built one, and S3 says protecting internet-facing models against OC5 is "currently not feasible".
- **Mode (b), vetted users served from a hardened setup.**
  - S2 shows it can be built, but its users are national-security officials on classified networks.
  - S1 allows API access into weight enclaves from inside the SL5 Network, which means vetted users at accredited sites.
  - The partner-only access of 2026 (S5–S7) is mode (b) *without* the hardening: it runs on the ordinary Claude API and public clouds.
- **Mode (c), internal only.** S8 recommends it, S1 assumes it, and Anthropic's Model 2 is an example. Leak channels that stay open:
  - the lab's own model moving distilled data out (V-SELF-8, part of the AI-insider approach, which does not depend on serving);
  - S8's "indirect" serving through a weaker, distilled public model. That copies capability, not the covered weights, so it falls outside the SL.
- **SRV-01 mixes two things.**
  - One is an engineering interface (RAND's SL4 measure; S2's channel controllers).
  - The other is the research item, the ML-HSM. The research item is what justified the research flag, the 36–60-month lead time and the strong link to V-X-1 (D28 kept that link "because RAND's SL5 ML-HSM text supports it directly").

### 3.2 What gates SL4 and SL5 at HEAD (stories at neutral sliders plus their overrides, τ 0.2)

| Story | Model served | First SL4 | What gates it | Binding approach just before |
|---|---|---|---|---|
| Proactive | yes | 2032.5 | SRV-01 reaching mature (36–60 months from 2026.5); the only single block that flips OC4 (0.217 → 0.200) | served: V-ML-4 0.19 × V-X-5 0.73 |
| Proactive | no | 2029 | breadth: HW-07 and PHY-08 are both needed; no single block is enough | physical 0.14, insider 0.11, supply chain 0.11 |
| Crash | yes | 2029.5 | SRV-01 deployed (60 months from 2024.5) | served 0.19 |
| Crash | no | 2028 | HW-01 root of trust (48 months), which unlocks the weight keys | physical 0.20 |

SL5 is never reached by 2040.

- With the model served, the served approach holds OC5 (0.25–0.28).
- Without serving, the physical approach holds it (V-PHYS-4 0.65 × V-NET-3 0.21, or V-PHYS-6 › V-PHYS-5): Crash 0.215 and Proactive 0.24, and still 0.205 with full cooperation.

So "the served approach holds SL5" is true only while the model is served publicly.

### 3.3 SL4 timing

First SL4 year after P1 and P2:

| | public | restricted from 2028 | restricted | internal |
|---|---|---|---|---|
| Proactive | 2031 (3.92 in 2030) | 2029.5 | 2029.5 | 2029 |
| Crash | 2028.5 | 2028 | 2028 | 2028 |

What gates SL4 after P1 and P2:

- Proactive, public: PHY-01 plus PHY-02 (started 2027, 48 months).
- Proactive, restricted: SRV-01 deployed (enough on its own).
- Proactive, internal: HW-07 and PHY-08.
- Crash, public: HW-07.
- Crash, restricted or internal: HW-01.

Setting any single block's lead time to its minimum moves only PHY-01, and only for Proactive public (by half a year). SL4 timing is gated by breadth, not by one long-lead block.

Against S4's 2–3 years (from a 2024 start), v2 is 1–1.5 years later for Crash and 3–5 years later for Proactive.

**Why the definitions differ.**

- v2's SL4 is an outcome: an OC4 campaign succeeds less than 1 in 5 times that year. The campaign tries every approach (their union, with detection), attackers have AI uplift, and controls count only as far as they are built.
- S4's SL4 is an input: the SL4 measures are implemented, against "highly sophisticated attackers".
- In v2's data, the year every block with first_required ≤ 4 is deployed is 2033 for Proactive and 2030 for Crash. In both, HW-04 comes last; it is tagged SL4 because RAND's SL4 asks for physically protected TEEs.
- So the definition makes v2 *earlier* than a measures count would, not later. The gap with S4 comes from lead times.

**What drives the dates.** First held SL4 after P1 and P2, changing one thing at a time:

| Change | Proactive public / internal | Crash public / internal |
|---|---|---|
| none | 2031 / 2029 | 2028.5 / 2028 |
| no attacker AI uplift | 2029.5 / 2028.75 | 2028 / 2028 |
| lead times at midpoint | 2030.25 / 2028.75 | 2027.5 / 2027.5 |
| **lead times at minimum** | 2029 / 2028.5 | **2026.5 / 2026.5** |
| hardware and facility blocks at minimum | 2030.5 / 2028.75 | 2027.5 / 2027 |
| no 12-month maturing | unchanged | unchanged |
| τ 0.33 | 2028 / 2028 | 2027.5 / 2027 |
| no AI uplift + minimum lead times + τ 0.33 | 2026.5 / 2026 | 2025.5 / 2025.5 |
| HEAD tornado run: STRONG_MULTIPLIER 0.2 / stronger ladder | 2031.5 / 2031 | 2029.5 / 2028.5 |

Evidence on the real timing:

- **Slower:** S5 says that 2.5 years after RAND 2024 no lab meets the nation-state bar, and that defenses mature more slowly than capabilities grow.
- **Faster:** S4 (a judgment); RAND's SL3 report (6–12 months; not re-read); S2 (14 months as a national priority).

## 4. Proposals

The D28 rules apply to all of these: no link changes made to hit a target, sources cited, an independent reviewer, and the user's approval.

### P1. Serving mode: public, restricted or internal (`engine-patch.diff`)

**Engine:**

- A `ServingMode` type. `PostureInput.servingMode` overrides the old boolean (true → public, false → internal).
- **Mode (a) is a rule, not a number.** In public mode, `securityLevel(maxLevel)` caps the level at 4 and sets `sl.cappedBy = "public_serving"`. Progress toward SL5 is capped at 0.99.
  - Why a rule: S1's criterion is about architecture, not about probability.
  - Scoring it through the vectors would need an authored OC5 number for a design nobody has published. It would also leave SL5 with a public API open to future tuning of V-X-5; closing V-X-5 alone takes the served approach to 0.095 at OC5.
  - D28 prefers a visible global rule to per-link tuning.
  - The vectors still score the served approach for SL1–4.
  - Effect today: none. No public posture reached SL5 (0 of 1,500 random postures).
- **Mode (b) is scored through the vectors.**
  - Approaches get `serving_modes` and `stages_by_mode`. A list of stage sets means alternatives, and the attacker takes the easiest.
  - New functions: `approachActive`, `approachVariants`, `evaluateApproachInMode`.
  - The approach keeps its id `served`.
  - The capability meter follows the same rules; its cumulative rate cut reads the V-ML-5 step.
- **Also proposed:** `PostureInput.serving: ServingMode | {from, mode}[]`, resolved at the input year inside `scorePosture`, so the rail, the Race view and next-defense stay one pipeline.

**Data (approaches.json):**

- `served` gets `serving_modes ["public","restricted"]`. In restricted mode it has two alternatives:
  1. footholds, unchanged: V-ML-3/V-ML-1 › V-CRED-4/V-ML-1/V-BYP-1 › V-X-3 (conservative);
  2. extraction by a vetted user: V-HUM-1…5 and V-SUP-3 › V-ML-4 (as reach) › V-X-5. These are RAND-scored vectors with their existing counters, so there are no new numbers.
- `capability_copy` gets the same gate before V-ML-5.
- Mode (c) is today's "not served", plus a caption about indirectly serving weaker models.

**Properties:**

- SL(public) ≤ SL(restricted) ≤ SL(internal), and campaigns are ordered the other way round. Zero violations in 1,500 random postures.
- Robustness check: if customer users are not covered by the lab's personnel controls, the restricted-mode SL4 dates do not move; Proactive's 2030 value goes from 4.67 to 4.64.

**UI** (about half a day):

- `store.servingMode`, migrated from the old boolean in persistence and share links;
- a three-way control in Parameters, with "leaves the public API in [year]";
- RaceView passes the serving schedule;
- rail copy for `cappedBy`;
- `blockRelevance` counts the vectors in `stages_by_mode`.

**Tests to add:** the mode ordering; public mode never reaches SL5; restricted served ≤ public served; migration from the boolean.

### P2. Rescope SRV-01 to the hardened inference interface (`data-patch.diff`)

| Field | HEAD | Proposed | Source |
|---|---|---|---|
| name | Hardened Weight-Access & Serving Interface | Hardened Inference Interface | — |
| scope | interface and ML-HSM | a fixed-function, formally verified interface: FPGA/ASIC channel controllers, one-way links, one message type per channel, tokens only, fixed software. Not the ML-HSM | S3 at SL4; S2 |
| research_required | true | removed (7 research-required blocks become 6) | S2 "No fundamental research breakthroughs"; S3 "within about a year" |
| lead time | 36–60 months | **18–36 months** | S2 App. B; 36 is fleet scale (authored) |
| cost | $30–100M | unchanged | S2: $15–22.5M for the controllers, $2–5M for inspection, plus diodes. The facility is PHY-01's cost, and compute is not a security cost |
| feasibility | 55 | 70 (display only) | S2 |
| V-ML-4 | strong (tokens only) | keep | D28: one mechanism per stage |
| V-X-5 | partial (budgets) | keep | D28 |
| V-X-1 | strong | **partial** | D28 kept it strong only because of the ML-HSM text. **Needs the reviewer.** Effect: no date moves; ≤ 0.01 SL |

The restricted-mode gate is access policy and personnel, not SRV-01, so nothing is counted twice. One existing issue for the reviewer: V-ML-1 sits at both entry and reach on the served foothold path, so SRV-01 acts twice there. Left unchanged.

**Effect of P1 and P2, public mode (how stories play today):**

- Proactive: SL4 from 2032.5 → **2031**; 2030 value 3.77 → **3.92**.
- Crash: SL4 from 2029.5 → **2028.5**; 2030 value 4.79 → **4.85**.
- Unchanged: Do Nothing 1.62, Budget-Constrained 1.84, Reactive 2.96, and the full catalogue (4.77 → 3.95).
- The "without research controls" posture rises: app world 2030 from 3.64 to 3.89, and favourable world, not served, from 4.87 to 4.91. It stays below SL5.

**Tests that change** (3 of 186):

1. The list of seven research-required blocks becomes six.
2. Crash's monotone curve ticks up at 2029.5. Moving Crash's SRV-01 start from 2024.5 to **2025.5** fixes it, with SL4 still from 2028.5, 3.79 in 2028, 4.85 in 2030, and 3.75 in 2030 if started in 2026.
3. "Crash without research controls is not SL4" now gives 4.81. Changing that target is question 5.

Also to update: the Crash and Proactive captions, and Part 7 of `scoring-model.md`.

Option, not for Dec 2: **SRV-02, an ML-specific HSM** (research-required, about 48–72 months). It would hold the strong V-X-1 link, and could lift the public-mode cap (S3's route). It has no effect within the timeline (question 1).

### P3. Each story gets a serving mode and a date

| Story | Proposed default | Effect |
|---|---|---|
| Do Nothing, Budget-Constrained, Reactive CISO | public | none |
| Proactive | user decision (questions 2 and 3) | public: SL4 from 2031, 3.92 in 2030. Restricted from 2028: SL4 from 2029.5, 4.67 in 2030 |
| Crash | restricted from 2028 (or 2027.5) | SL4 2028.5 → 2028; 2030 value 4.85 → 4.93; no SL5 (OC5 0.22, physical) |

Mechanism: `TimeLapseScript.serving` (a mode, or a list of dated steps) replaces `modelServedExternally`.

SL by year with P1 and P2 (HEAD rows for comparison):

| Story | Case | 2026 | 2027 | 2028 | 2029 | 2030 | 2031 | 2032 | 2033 | 2035 | 2040 | SL4 | SL5 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Proactive | HEAD, served | 2.70 | 2.96 | 3.70 | 3.78 | 3.77 | 3.78 | 3.95 | 4.78 | 4.78 | 4.78 | 2032.5 | >2040 |
| Proactive | public | 2.70 | 2.96 | 3.70 | 3.78 | 3.92 | 4.76 | 4.77 | 4.78 | 4.78 | 4.78 | 2031 | >2040 |
| Proactive | restricted from 2028 | 2.70 | 2.96 | 3.85 | 3.99 | 4.67 | 4.82 | 4.83 | 4.87 | 4.87 | 4.87 | 2029.5 | >2040 |
| Proactive | internal | 2.73 | 2.97 | 3.87 | 4.65 | 4.68 | 4.84 | 4.85 | 4.88 | 4.88 | 4.88 | 2029 | >2040 |
| Crash | HEAD, served | 2.85 | 3.64 | 3.79 | 3.86 | 4.79 | 4.85 | 4.85 | 4.85 | 4.85 | 4.85 | 2029.5 | >2040 |
| Crash | public | 2.85 | 3.64 | 3.93 | 4.84 | 4.85 | 4.85 | 4.85 | 4.85 | 4.85 | 4.85 | 2028.5 | >2040 |
| Crash | restricted from 2028 | 2.85 | 3.64 | 4.71 | 4.90 | 4.93 | 4.93 | 4.93 | 4.93 | 4.93 | 4.93 | 2028 | >2040 |
| Crash | internal | 2.88 | 3.73 | 4.73 | 4.91 | 4.96 | 4.96 | 4.96 | 4.96 | 4.96 | 4.96 | 2028 | >2040 |

### P4 (option, not for Dec 2). A capped response channel in restricted mode

NET-04 would be strong on a new exit, V-X-6 (S1 SC-7(10)). Measured effect: OC4 in 2030 0.182 → 0.180, Crash OC5 0.223 → 0.217, no date moves. Not worth adding.

## 5. Questions for the user

1. **Can a lab whose top model is on a public API ever be SL5?**
   - *No, by definition:* the SL5 Standard has no public components, and RAND 2026 calls the trade-offs "likely unacceptable" for global serving.
   - *Yes, later:* RAND 2024 expected public APIs on ML-HSMs, after research.
   - *What it changes:* nothing in today's numbers. It decides whether the cap is permanent and what the rail says.
2. **When a near-peer model stays public, which model counts as "the top model"?** Anthropic kept Model 2 internal but serves Mythos 5 publicly as Fable 5.
   - *What it changes:* Proactive first holds SL4 in 2031 if the near-peer counts, and in 2029–2029.5 if only the very top model counts.
3. **When does a realistic proactive lab take its top model off the public API?**
   - *Early:* the Standard assumes automated R&D by 2028; labs already kept some models internal-only or partner-only in 2026.
   - *Late:* labs want general release; restricting access raises the incentive to steal (Anthropic).
   - *What it changes:* public through 2030 gives 3.92 in 2030 and SL4 from 2031. Restricted by 2029.5 gives SL4 from 2029.5.
4. **Should the Crash Program restrict serving from 2028?** It aims at SL5.
   - *What it changes:* SL4 from 2028.5 → 2028; 2030 value 4.85 → 4.93. Still no SL5.
5. **Drop the target "Crash without the research controls is not SL4"?**
   - *For dropping it:* RAND's SL4 interface measure is feasible "within about a year"; the inference report needs no research breakthroughs; the agenda says private investment is enough.
   - *Against:* RAND's SL4 asks for physically protected GPU enclaves, which did not exist in 2024.
   - *What it changes:* one test and two captions.
6. **Should stories plan lead times at the longest, the middle or the shortest end of each range?**
   - *What it changes:* Crash first holds SL4 in 2028, 2027.5 or 2026.5. The shortest matches the agenda. This is the biggest lever on timing.
7. **Is Proactive's sequencing realistic?** Its research starts in mid-2026 and its facility in 2027, which keeps it 2–3 years behind Crash.
8. **On stage, should SL4 mean outcomes or measures?**
   - v2's outcome test gives Crash 2028.
   - The full SL4 measure set lands in 2030 (Crash) or 2033 (Proactive), because HW-04 is tagged SL4.
   - Should HW-04 be tagged SL5?
9. **SL5 never arrives before 2040. Should the next round of gap work start with the physical gaps?**
   - *Reachable:* RAND's inference report claims OC5 for a small facility in 14 months to 3.5 years; the agenda says at least five years; the Standard aims for 2028/29.
   - *Not reachable:* RAND scored V-PHYS-5 assuming tamper protection is already in place, and V-PHYS-4 is a residual.
   - *What it changes:* whether SL5 appears on the timeline at all.

## 6. Plan for 2 Dec (about a day)

1. The engine patch plus the year-resolved serving input (about 2 hours).
2. The data patch, the three tests, and moving Crash's SRV-01 start to 2025.5 (about 2 hours).
3. A `serving` field on each story, plus the captions (about 1 hour).
4. UI: the three-way control, the rail copy, the migration (about 3 hours).
5. An independent review of the gate's vectors and the V-X-1 downgrade; the user's approval; rerun the calibration and the SL5Con scripts; pin the commit.

## 7. Caveats

- The agent read the RAND PDF through a fetched copy, because the landing page refuses scripted downloads.
- S6 and S7 were read only in part.
- The cumulative capability meter is not yet gated in restricted mode. It sits outside the SL; it is a follow-up.
- AI-07's counters on V-SELF-1 and V-SELF-8 assume an inference channel even in internal mode. This is a small existing limitation and was not changed.
