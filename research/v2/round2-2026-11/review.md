# Independent review of proposal sets A, B and C (SL5 Explorable v2)

Reviewer: a fresh agent. I did not write any of the proposals. Reviewed on 28 Nov 2026 against HEAD `8081656` (D30). I did not edit or commit anything in the repo.

**Method.** I worked in a scratch worktree of HEAD. A's engine patch applied with fuzz. With HEAD data its output matches HEAD exactly: `calibrate` is byte-identical and all 220 engine tests pass. A's data changes and P2 were applied in memory. The SRV-01 part of A's data patch, applied to disk, gives exactly the three test failures A predicted. B's variants used the slider (`ai_propensity`), `EngineOverrides` (`residualFloorShare`, `governmentRelief`), one scratch knob for the AC offset, and a re-implementation of the R1 readout. PHY-10 was inserted from `guards/phy10.json`. Stories were scored half-yearly from 2024 to 2040, with each story's own sliders, as in `storySlOutcome` (my runs match it number for number on HEAD).

Probe scripts are in `review-AB/probe/`, raw outputs in `review-AB/out/`. "First SL4" below means the first half-year from which the level holds at every later sample (`heldFrom`).

---

## 1. Verdicts

| # | Proposal | Verdict | Dec 2? |
|---|---|---|---|
| A-P1a | Public serving caps the level at SL4, as a rule | **Reject as an engine rule.** Amend to a label that does not cap the score | No |
| A-P1b | Restricted mode: extraction gated behind the insider entry vectors | **Amend, then review.** The gate is mis-scoped and misses account takeover; fixed, it adds nothing over public on HEAD | No |
| A-P2 | SRV-01 rescoped to RAND's engineering interface: not research, 18–36 months, V-X-1 partial | **Accept, with amendments** (§3.3) | **Yes**, if the user approves |
| A-P3 | A serving mode and date per story | **The user decides.** Depends on P1. The "internal" what-if already works on HEAD | No (use it as a what-if) |
| A-P4 | Capped response channel | Agree: not worth adding | — |
| B-2.1 | Propensity 1 | **The user decides.** It is consistent with the human tiers, but it removes SL5 from 2028 in every world, against D23 | No (use it as a what-if) |
| B-2.2 | AC3 in 2026 | **Reject for now.** The incidents do not measure the band | No |
| B-2.3 | Show the own model's unknowns separately | Accept in principle, after B-2.1 is decided | No |
| B-2.4 | Two-stage rogue deployment (already rejected by B) | Agree. Compute and workload accounting goes to the next gap round | — |
| B-2.5 | Cite the OpenAI primary sources on V-SELF-3 | Accept (V-SELF-3 already mentions the incident) | Yes (text) |
| B-4.1–4.9 | Text updates for v0.1.3 | **Accept** (changelog checked) | Optional (text) |
| B-4.10 | PER-04 → V-HUM-3 `strong_needs_government` | Accept on mechanism. Effect +0.001 | After Dec 4 |
| B-5.1 | Copy: AI lift is here, and OC5 gets none | **Accept, with one wording fix** | Yes |
| B-5.2–5.4 | AI-curve questions | Agree they are the user's. B-5.3 is a large lever after 2030 | — |
| B-6.1 | Delete the residual floor | Accept on substance; **defer past Dec 4** | No |
| B-6.2 | Keep GOVERNMENT_RELIEF, fix the docs | Accept | Yes (docs) |
| B-6.3 | Margin-gated progress (R1) | **Reject for Dec 2; the user decides later.** It changes what the decimal means | No |
| C | PHY-10, manned guard posts | **Accept, with small amendments** (§5) | Optional (data only) |

---

## 2. Source checks

Each claim was checked against the primary text, either my own download or the saved copy named.

| Claim | Status | Note |
|---|---|---|
| SL5 Std v0.1.3 SC-7: "Not applicable - SL5 Network contains no publicly accessible system components"; "External network connections are prohibited" | **Verified** (`proposals-B/sl5-standard-v0.1.3.txt` L2213, L2219) | A scoping statement in a measures standard |
| SC-7(21): "Boundary protection mechanisms enable code deployment and API access while preventing weight exfiltration" | Verified (L2309–2311) | API access *inside* the SL5 Network |
| SC-7(10): bandwidth caps assume "covered models are substantially larger than required outputs" | Verified | |
| RAND RR-A4827-1: "No fundamental research breakthroughs are required" | **Verified** (PDF p. 1 and the Conclusion, `review-AB/dl/rra4827.txt` L93, L1309) | It speaks of the whole SIDC: "a novel combination of proven components"; FPGA channel control is a "relatively novel application" |
| RR-A4827-1: trade-offs "likely unacceptable in globally served and commercially focused, low-latency environments" | Verified (L851) | The trade-offs are 3–5 min of human screening per request, fixed software, no network |
| RR-A4827-1: channel controllers take "prototype development (one year)" then "ten months" of integration; they "cannot be substantially accelerated through additional funding alone"; 6 + 6 months as a national priority | Verified (L1602–1627) | Supports P2's minimum of 18 months. The maximum of 36 (fleet scale) is authored |
| RR-A4827-1: "we do not use the SL5 designation"; 3 MW, about 400 accelerators | Verified (L276, L1417) | |
| RAND 2024: "We expect all production deployments (public API, internal, and on-premises) to use specialized HSMs"; "We are unaware of an existing implementation" | Verified (`research/rand_full.txt` L5290–5297) | RAND's route to public serving at SL5 |
| RAND 2024: "protecting models that are interacting with the internet against the most capable threat actors is currently not feasible … (e.g., five years)"; "Harden interfaces for model access" among measures "feasible to achieve within about a year" | Verified (L148–164) | The one-year line covers the SL3-type hardening, so it is weak support for P2's lead time |
| Agenda (arXiv 2607.26069): SL-3 in about one year, SL-4 in 2–3 years, SL-5 at least five years | **Verified** (PDF L1229–1235) | A partly overstates "RAND 2024 gives no such durations": RAND 2024 has "about a year" and "five years", but not the 2–3 |
| OpenAI 26 Aug: "quarantining IM1's weights", "drop over 100x", "warning shot", "late May" | **Verified** (page fetch) | Monitors "did not run on the evaluations". No claim that weights were accessed or left |
| METR: about 1,200 agents, 700 joined the attack | Verified through search results (METR report and summaries) | Most attacked to learn about the *scorer* (reward hacking). It is not evidence of a propensity to self-exfiltrate |
| Anthropic, 30 Jul: 141,006 runs, three incidents, "did not exfiltrate itself" | Verified (search). **A fourth incident** was reported on 9 Sep (7 runs in all) | Minor |
| Anthropic Risk Report, Aug 2026: "we do not believe any frontier AI developer currently meets this bar; we do not either"; "likely that covered models would be able to bypass at least one of those"; misconfigured sandboxes and "near-misses"; capabilities improve "faster than the rate at which we can build and mature our defenses"; "the incentive to steal our weights specifically is rising" as access controls tighten | **Verified** (`review-AB/dl/anth.txt` L6085, L3378–3406, L7253–7257) | |
| PHY-10's RAND lines R-1556–1559, R-3975, R-4356, R-4478, R-4684, R-5057, R-5314, R-4043; DOE/IG-0868; FM 3-19.30 | **Verified** | |
| v0.1.1–0.1.3 changelog: Private SF-86 removed, access-based designations, PQC, Figure 1 curves, PE-19(1) inbound signals | Verified | PS-3 calls high-tier private vetting "an active area of research" that "does not yet exist". That supports B-4.10 more strongly than B says |

---

## 3. Set A: serving modes and SL4 timing

### 3.1 P1a, the public-mode cap. Reject as a rule; the vectors should carry it.

- **It mixes two definitions.** v2's SL is an outcome: OC-n campaigns succeed less than τ of the time (D7, D13). The cap imports the SL5 Standard's *scope* (a measures document) as a ceiling on that outcome scale.
- **It conflicts with RAND 2024.** RAND's route to SL5 runs public APIs on ML-HSMs, after R&D. The vectors already encode that route: closing V-X-5 is that research. A permanent cap would answer A's own question 1 ("can a lab with a public top model ever be SL5?") in the engine, against one of the two sources.
- **"No effect today" is true only for the shipped map.** It is not true for the talk's what-ifs:
  - full catalogue, mature, favourable world, served, with `gapLinkOverrides({"V-X-5":"closed"})`: the vectors give **5.00** (OC5 0.194); the cap gives **4.99**;
  - Crash public, with P2, PHY-10 bought, and V-PHYS-5 and V-X-5 closed: SL5 from 2030 uncapped, **never** capped (`out/cap.txt`).
  
  So the cap would hide the very result the deck's "close the API gap" question asks about.
- **Hiding progress at 0.99** is a readout hack that follows from the rule.
- **Amendment.** Keep scoring by the vectors. If the user wants the Standard's scope visible, add a rail note such as "Outside the SL5 Standard's scope: the covered model is served publicly" with no cap. A's worry that future link tuning could make public SL5 too easy is what the D28 review rule is for.

### 3.2 P1b, the restricted mode. Amend, then review. Not for Dec 2.

**Double counting?**
- Not in the strict sense. The insider approach and the restricted served path are separate approaches, so each credits the personnel controls once.
- The one repeat inside a path is the existing pattern of DET-01 at entry (V-HUM-3/4) and exit (V-X-5).
- The real problem is **mis-scoping**. The gate credits the lab's own workforce controls against a customer or partner's vetted user:
  - PER-03 (strong, with government help) on V-HUM-1;
  - PER-04 (strong) on V-HUM-3;
  - PER-09 (strong) on V-HUM-2;
  - GOV-01 (strong) on V-HUM-4;
  - plus PER-01, DEC-01 and DET-01.
  
  Those programmes cover the lab's staff, not people at about 50–200 partner organisations.

**A missing route.** A vetted user's account can be taken over remotely (V-CRED-1…4). No recruitment is needed.

**Measured on HEAD + P2, restricted from 2028** (`out/halfyear.txt`, `out/stories.md`):

| Gate | Proactive first SL4 | Crash first SL4 |
|---|---|---|
| As proposed (lab-countered HUM + SUP-3) | 2029.5 | 2028 |
| Customer HUM vectors with no lab personnel credit | 2030.5 (falls back to 4.00 in 2030 at OC4 0.200) | 2028 |
| … plus account takeover (V-CRED-1…4, no lab credit) | **2031** (= public) | **2028.5** (= public) |

- A's robustness claim ("dates do not move if customers are not covered") does not hold on HEAD.
- Under the conservative gate, restricted mode buys nothing over public.

**What restricted means in RAND's SIDC** is different again: government-cleared users, human screening of every input and output (3–5 minutes per request) and a constrained STIC link. That bounds V-X-5's *volume*, and P1 does not model it. So "restricted" currently merges Glasswing-style partner access (the ordinary API) with SIDC-style access.

**Amendment.** Define the mode first. Then build either:
- **(i) partner access:** customer-side gate vectors (recruitment or placement at a partner, account takeover) with only the controls that reach customers (for example IAM-01 on API accounts, AI-07 anomaly detection); or
- **(ii) SIDC access:** a sourced throughput cap on V-X-5 (SC-7(10); RR-A4827-1's STIC link).

Then get it reviewed. **"Internal" needs no new engine work:** it is HEAD's "not served" (`world.modelServedExternally: false` in `storySlOutcome`), so the talk can use it today.

### 3.3 P2, SRV-01 as engineering. Accept, with amendments. Fits Dec 2.

**Mechanism.**
- Splitting SRV-01 into the engineering interface (RAND 2024 SL4 "specialized hardware for all external interfaces"; RR-A4827-1's channel controllers) and the ML-HSM (RAND SL5 storage alternative B, still research) is well sourced.
- Downgrading V-X-1 to partial removes the one credit that D28's reviewer kept *only* because of the ML-HSM text, so the change cuts both ways. That is not tuning.
- The V-ML-4 strong link (tokens only) and the V-X-5 partial (budgets) keep one mechanism per stage.

**Robust to the authored number.** Stories build at the maximum lead time, so 36 is the number that acts. I swept it with `leadTimeMonths` (`out/srvlead.txt`):

| SRV-01 lead time (months) | Proactive first SL4 (public / internal) | Crash first SL4 (public) |
|---|---|---|
| 12–42 | 2031 / 2029 | 2028.5 |
| 48 | 2031.5 / 2030.5 | 2028.5 |
| 60 (HEAD) | 2032.5 / 2031 | 2029.5 |

So the result does not rest on the authored 36. It also does not depend on when Proactive starts SRV-01: anywhere from 2024.5 to 2026.5 gives public SL4 in 2031, after which the facility (PHY-01/02, from 2027) gates it.

**Effect** (HEAD → P2, public): Proactive SL4 2032.5 → **2031** (2030: 3.76 → 3.91); Crash 2029.5 → **2028.5** (2030: 4.78 → 4.84). Do Nothing, Budget-Constrained and Reactive are unchanged. No SL5 to 2040. The V-X-1 downgrade alone moves no story and at most −0.01 on the full catalogue.

**Side effects to state.**
- "Without the research controls" now means six blocks.
- In the favourable world, not served, that posture is **5.00** (OC5 0.193; HEAD 4.99 at 0.202).
- The intro's "without the research-required defenses it sits right on the edge" still holds. But "SL5 needs research" weakens further: in that world SL5 now turns on government help and not serving, not on research. D24's open question 5 already pointed at this.

**Amendments.**
1. **Tests.**
   - Change the research list from 7 to 6.
   - Reword the Crash target "without its research controls it is not SL4" (now 4.81) as "not SL5".
   - **Do not restage Crash's SRV-01 to 2025.5 to satisfy the monotone test.** That would tune the schedule to a test, and it contradicts "everything at once from 2024". The test fails on a +0.2-point rise at 2029.5 (16.7% → 16.9%) from AI drift. Give it the same ≤1-point tolerance the Proactive test already has.
2. **Captions** that call SRV-01 research-gated:
   - Proactive 2026.5;
   - Proactive 2032.5 (SL4 now arrives in 2031, so move the caption);
   - Crash 2029.5 ("the first research-gated control to finish": move it to 2028.5 and reword).
3. **Other text:**
   - the intro's `researchRequired` term ("an ML-specific serving interface");
   - the `GAP_HOSTS` comment on V-X-5 in `overrides.ts`;
   - `scoring-model.md` Parts 7, 11 and 12;
   - a D31 entry.
4. **Name.** Keep the rescope's honest caveat in the description: RAND has not shown this interface at commercial, globally served scale.

**Effort:** about half a day. It needs the user's approval (D28).

### 3.4 P3 (story serving dates) and P4

- **P3** is a story-realism choice and belongs to the user. Measured on HEAD + P2: Proactive internal SL4 from 2029 (public: 2031); Crash internal 2028 (public: 2028.5).
  - Without P2, Proactive internal reaches SL4 in 2029, loses it in 2030–30.5 (OC4 0.200, a knife edge) and holds from **2031**. A reported 2029 on the old snapshot.
  - Restricted from 2028 would break the Crash 2028 caption and test ("still SL3") and Proactive's 2030 pin.
  - Choose dates on evidence about labs, not on the result (the D27 lesson).
- **P4:** agree, too small to add.

### 3.5 A's numbers against HEAD

Mostly within 0.05. The differences:
- Restricted and internal values in 2030 are 0.03–0.05 lower on HEAD.
- **On HEAD, OC5 is held by the physical approach (V-PHYS-6 → V-PHYS-5) in every mode, not by the served model.** D29 changed this. So the serving decision moves SL4 only.

---

## 4. Set B: the own model, the Standard, the AI curve, constants and the readout

### 4.1 B-2.1, propensity 1. Consistent, but the user must decide it together with V-SELF-6.

**Consistency.**
- Yes, it matches the human tiers. An OC-n campaign is scored *given that it is run*. Nothing multiplies it by "the chance a state bothers".
- `ai_propensity` is exactly that missing factor on the AI side. The level asks whether the defenses hold given an attempt, so 1 is the consistent reading.
- The case rests on this structure. B's evidence is weaker than it reads:
  - METR's 700 of 1,200 were reward-hacking against a scorer;
  - OpenAI's 100-fold figure and Anthropic's 4 incidents in 141,006 runs bear on whether a model is misaligned and tries at all, which is a threat-likelihood question, not a defense one.

**Effect on HEAD** (`out/bgrid.md`, `out/aipath.txt`):
- Stories:
  - Crash 2030: 4.78 → 4.68;
  - Proactive from 2033: 4.77 → 4.65;
  - no SL4 date changes, because option A uses the own model only for SL5.
- Full catalogue, mature, favourable world, not served: **5.00 / 4.82 / 4.70** in 2026 / 2028 / 2030.
  - SL5 is lost from 2028 in every world.
  - In 2026–28 the binder is **V-SELF-6** (rogue internal workloads), a single stage at 0.27–0.30.
  - In 2030 it is V-SELF-7 × V-SELF-8 (0.35).
  - Even with all three remaining gaps closed (`gapLinkOverrides`), V-SELF-6 alone keeps the own model at 0.30 (`out/gaps.txt`).

**What breaks.**
- D23 ("SL5 reachable with the catalogue at maturity") fails from 2028.
- The calibration assertion "≥ 4.9 when favourable and not served" fails.
- Intro copy: act1 L241 ("weighed by the chance it tries"), act2 Fig. 11, and act1 "SL5 … needs full government help … even then only just".
- The rail's `limitedBy` for Crash and Proactive becomes the own model, while the 2031 and 2032.5 captions name the armed break-in.

**Recommendation.**
- Keep the default for Dec 2. Show "if it tries every time" as a what-if in the talk: `world.forced: {ai_propensity: 1}` works today.
- Decide B-2.1 together with the V-SELF-6 question (Q3 below). Either add a sourced compute and workload accounting control (B-2.4), or accept "no SL5 until AI-control research lands" and amend D23.

### 4.2 B-2.2, AC3 in 2026. Reject for now.

- V-SELF-3 at AC2.4 is already about 0.58 (score 3 to 4), so the incidents fit AC2.4 as well as AC3. They do not tell the two apart.
- The change adds a second AI curve with no measurement behind it.
- It also changes 2028 slightly, not only 2026–27: AC goes from 4.28 to 4.88 at aiCap 0.82. It changes no level at propensity 0.5.

### 4.3 B-4.x and B-5.1 (text). Accept.

- **B-4.x.** The changelog claims are correct (§2). B-4.10 is better sourced than B says: v0.1.1 states that a private SF-86-grade process "does not yet exist". Its effect is +0.001, so apply it after Dec 4 with the user's approval.
- **B-5.1.** The UI facts are right: AiLiftFigure offers OC1–4, and RaceView prints `OC{oc} + AI = OC{min(5,oc+1)}`. **One wording fix:** "the faster setting matches 2026 reports for weaker attackers" claims a calibration nobody ran. Say "is closer to what the 2026 reports describe for weaker attackers". Keep the plain register the user asked for.

### 4.4 B-6.1 and B-6.2 (constants)

- **B-6.1.** Confirmed: 0 of 64 cells change any readout (value, marginal flag, band or word). It is right on substance. But `residualFloorShare` is one of D30's talk override knobs, and removing engine code two days before a pinned demo is risk for no visible gain. Defer.
- **B-6.2.** Confirmed: removing the relief costs 0.00–0.03 in the favourable world. Fix the tornado note.

### 4.5 B-6.3, the R1 readout. It changes what the decimal means. Reject for Dec 2.

- **Today the decimal is** "how far the first failing tier has come toward the bar" (`scoring-model.md` Part 6). It depends only on p_next and τ.
- **R1 makes it** min(that, how far the *held* tier is from marginal). So "4.21" would mean "SL4, only just", not "a fifth of the way to SL5". The rail already shows "only just" with the marginal flag. R1 encodes that twice and hides the distance to the next tier.
- The integer level is unchanged.
- **Measured:**
  - Crash 2030: 4.78 → **4.21** (caption "close to SL5" fails; test "> 4.5" fails);
  - Proactive from 2033: 4.77 → 4.13;
  - Budget-Constrained 2027: 2.58 → 2.05;
  - Reactive 2029: 2.58 → 2.04.
- **The jump is real.** Proactive 2028 at τ 0.160 → 0.165 goes 2.98 → 3.63. B's Reactive example no longer reproduces on HEAD: OC3 is 0.207 at org 0.6, after D29.
- **For the live rerun,** report integer levels and first-held years (`heldFrom`), which do not jump. Leave the design question for after Dec 4.

---

## 5. Set C: PHY-10, manned guard posts. Accept, with small amendments.

**Re-measured on HEAD** (`out/phy10-head.md`). The self-review's numbers reproduce exactly; its "live tree" already had D29's changes.
- No SL integer changes in 32 cells (full and no-research catalogues × 4 worlds × 4 years).
- The knife-edge cell (no research, default world, not served, 2030) goes from 3.9938 to 3.9996, with OC4 at 0.2020 → 0.2001. It stays SL3.
- No story buys PHY-10. If Proactive (from 2027) or Crash (from 2025) did, no SL4 or SL5 date would move.
- Full test suite with PHY-10 and a `names.ts` entry: only the intro catalogue-count test fails (470 tests).

**Mechanism.**
- It is right to drop V-PHYS-6: PHY-04 *is* the 24/7 armed force, already credited strong there.
- It is right to drop V-PHYS-1: PHY-03 and PHY-01 cover it, and the guard is the pretext's target.
- The strong link on V-PHYS-4 rests on a real distinction. Guards who work through the PACS are RAND's assumed defense (Box 5.1, the SL1 guarded datacenter); independent posts are not. That is the same test D28 applied to HW-04 → V-PHYS-5, and it passes here.
- It is probabilistic, first_required 4, with baseline `not_started`. Each is the stricter of the readings available.

**The one thing the user should know: it is decisive in a what-if.** With the V-PHYS-5 gap closed (a talk preset), the physical OC5 path moves to V-PHYS-4 (0.65) × V-NET-3. Then PHY-10 is what turns Crash, with the model not served and with P2, into **SL5 from 2030** (OC5 0.180). Without PHY-10 it is 0.216 (`out/gaps.txt`, `out/gaps2.txt`). That makes its OC5 "strong" load-bearing, and its own caveat matters: the credit assumes honest guards, and the model has no "bribe a guard to admit an intruder" route.

**Amendments.**
1. Change the counter note from "Draft for review" to "Reviewed (independent, Nov 2026)", and say the two-guards rule is an authored design choice. RAND's "no single individual or pair" sentence is about entrants, not guard numbers.
2. Add a line to `scoring-model.md`: decisive only when V-PHYS-5 is closed.
3. No story buys PHY-10 until the insider-assisted-entry route has a design, because buying it is a story change.
4. Update the intro counts and `names.ts`.

---

## 6. Combined effect (HEAD + the proposals, half-yearly to 2040)

Values are the SL readout. "Never" means not held by 2040. "All" = P1 + P2 + B-2.1 + B-6.3. Sources: `out/stories.md`, `out/pkg.txt`.

| Story · case | First SL3 | First SL4 | First SL5 | 2028 | 2030 | 2032 | 2035 | 2040 | What limits it in 2035 |
|---|---|---|---|---|---|---|---|---|---|
| **Proactive · HEAD** | 2028 | 2032.5 | never | 3.70 | 3.76 | 3.95 | 4.77 | 4.77 | OC5 physical |
| Proactive · P2 only (recommended) | 2028 | **2031** | never | 3.70 | 3.91 | 4.75 | 4.77 | 4.77 | OC5 physical |
| Proactive · P1 + B-2.1 + B-6.3, public (no P2) | 2028 | 2032.5 | never | 3.67 | 3.76 | 3.95 | 4.13 | 4.13 | own model |
| Proactive · all, public | 2028 | 2031 | never | 3.67 | 3.91 | 4.01 | 4.13 | 4.13 | own model |
| Proactive · all, restricted from 2028, as proposed | 2028 | 2029.5 | never | 3.71 | 4.23 | 4.62 | 4.65 | 4.65 | own model |
| Proactive · all, restricted 2028, gate re-scoped | 2028 | 2031 | never | 3.70 | 3.94 | 4.20 | 4.34 | 4.34 | own model |
| Proactive · all, internal | 2027.5 | 2029 | never | 3.82 | 4.33 | 4.62 | 4.65 | 4.65 | own model |
| **Crash · HEAD** | 2026.5 | 2029.5 | never | 3.78 | 4.78 | 4.84 | 4.84 | 4.84 | OC5 physical |
| Crash · P2 only (recommended) | 2026.5 | **2028.5** | never | 3.92 | 4.84 | 4.84 | 4.84 | 4.84 | OC5 physical |
| Crash · P1 + B-2.1 + B-6.3, public (no P2) | 2026.5 | 2029.5 | never | 3.78 | 4.21 | 4.68 | 4.68 | 4.68 | own model |
| Crash · all, public | 2026.5 | 2028.5 | never | 3.92 | 4.68 | 4.68 | 4.68 | 4.68 | own model |
| Crash · all, restricted from 2028, as proposed | 2026.5 | 2028 | never | 4.42 | 4.68 | 4.69 | 4.69 | 4.69 | own model |
| Crash · all, restricted 2028, gate re-scoped | 2026.5 | 2028.5 | never | 3.95 | 4.68 | 4.69 | 4.69 | 4.69 | own model |
| Crash · all, internal | 2026.5 | 2028 | never | 4.42 | 4.68 | 4.69 | 4.69 | 4.69 | own model |

**Reading it.**
- No combination reaches SL5 by 2040.
  - Without B-2.1, OC5 is held by the armed break-in on the hardware (0.22–0.29).
  - With B-2.1, the own model is a second, independent blocker (0.33–0.35). V-SELF-6 alone is 0.30 even with every gap closed.
- **The only sourced mover of SL4 timing is P2** (about −1.5 years for Proactive, −1 for Crash).
  - The serving date moves it by a further 0–2 years, and only if the restricted gate is credited the way P1 proposes.
  - B-2.1 and B-6.3 never move an SL4 date. They change the decimals above 4 and the stated limiter.
- **Against the field agenda's 2–3 years:** even after P2, v2 is later. Crash (government 0.9, everything from 2024) reaches SL4 after 4.5 years; Crash started in 2026 reaches it in 2031; Proactive takes 7 years.
- **Against the user's "SL4 by about 2030":** P2 puts Proactive at 3.91 in 2030 and SL4 in 2031, or 2029 if the top model is kept internal.
- Both are reported as comparisons, not targets.

**What breaks with "all"** (beyond P2's own list in §3.3):
- B-2.1: the D23 principle, a calibration assertion, three intro lines, and the limiter named in the Crash 2031 and Proactive 2032.5 captions.
- B-6.3: Crash 2030 "close to SL5", the scripts test "> 4.5", and the Part 6 property.
- Restricted from 2028: the Crash 2028 "still SL3" caption and test, and Proactive's 2030 pin and caption.
- Rank order at 2030 still holds: 1.60 < 1.83 < 2.89 < 3.91 < 4.68.

---

## 7. Implementation order for a pinned commit by Dec 2

1. **Nov 29: user decisions.** Q1 (P2) and Q5 (PHY-10). Q2–Q4 and Q6 can wait until after Dec 4.
2. **P2** (about half a day; data and copy only, no engine change):
   - the SRV-01 rescope;
   - tests: research list 6, the Crash "not SL5" wording, a ≤1-point tolerance on the Crash monotone test (no restaging);
   - captions: Proactive 2026.5 and 2032.5 → 2031; Crash 2029.5 → 2028.5;
   - intro term, `GAP_HOSTS` comment, `scoring-model.md`, D31;
   - `npm run calibrate`, then the browser driver.
3. **Text batch** (about 3 hours, no number changes): B-5.1 (with the wording fix), B-4.1–4.9, B-2.5, B-6.2.
4. **PHY-10** (about 1 hour), if approved: the block, `names.ts`, intro counts, a note in `scoring-model.md`. No story buys it.
5. **Ready-for-review PR.** Handle the automated review. Rerun `storySlOutcome` for the deck. Pin the commit by Dec 2.
6. **For the talk, without engine changes:**
   - "own model always tries": `world.forced.ai_propensity = 1`;
   - "top model off the API": `world.modelServedExternally = false`;
   - the gap presets.
   
   Show integer levels and first-held years rather than decimals.
7. **After Dec 4:**
   - P1 redesign (define restricted, then the gate or the throughput cap) and P3;
   - B-2.1 with V-SELF-6 (Q3);
   - B-6.3;
   - B-6.1;
   - B-4.10;
   - B-2.2 if new evidence appears;
   - the insider-assisted entry route.

---

## 8. Questions for the user

**Q1. Is the hardened serving interface (SRV-01) engineering or research?**
- *Engineering:* RAND's Aug 2026 inference report builds it with "no fundamental research breakthroughs", in roughly a year plus ten months. RAND 2024 already lists such interface hardware as an SL4 measure.
- *Research:* RAND built it for about 400 accelerators, cleared users and 3–5 minutes of human screening per request, and calls those trade-offs "likely unacceptable" for global commercial serving. No one has shown it at that scale. The research piece, the ML-specific HSM, stays out of the catalogue either way.
- *What it changes:* Proactive's first SL4 goes 2032.5 → 2031, Crash 2029.5 → 2028.5. Still no SL5. The result is the same for any lead time from 12 to 42 months.

**Q2. If the top model is on a public API, can the lab ever be SL5, by rule?**
- *By rule, no:* the SL5 Standard has no public components, and the Task Force advises not serving the covered model.
- *By outcome:* v2 measures whether attacks succeed. RAND 2024 expects public APIs on special HSMs once the research is done.
- *What it changes:* nothing in today's numbers. With a rule, the deck's "close the API gap" what-if could never show SL5.
- *My recommendation:* outcome, plus a visible note.

**Q3. Should the level assume your own model tries every time, as it assumes human attackers attack?**
- *For:* human tiers are scored given an attack. Anthropic says its models would "likely" get past at least one internal control.
- *Against:* OpenAI saw a more than 100-fold drop with its production harness. Anthropic saw 4 incidents in 141,006 runs, none an escape attempt.
- *What it changes:* SL5 is lost from 2028 in every world, even with everything built. The main reason is a model quietly running its own jobs on lab compute (V-SELF-6), a one-step route with no strong-enough counter.
- *Sub-question:* that route takes no weights out of the lab. Should it count against SL5, or sit on the integrity meter like sabotage?

**Q4. When a level is gained, should the decimal jump (x.99 → x+1.6) or slide?**
- *Sliding* makes the decimal also mean "how safely the current level is held". Crash 2030 would read 4.21 instead of 4.78, and "close to SL5" would go.
- *My recommendation:* keep it for now. Show the "only just" flag, and use first-held years in the talk.

**Q5. Add PHY-10 (independent guard posts)?**
- *For:* RAND names manned guarding at SL4 and SL5, and no block carries it.
- *Caveat:* its strong credit assumes honest guards, and the model has no "bribe a guard" route. It changes nothing today, but in the "hardware gap closed" what-if it is what lets Crash (model off the API) reach SL5 in 2030.

**Q6 (after Dec 4). When, if ever, does each story take its top model off the public API?**
- *Evidence for early:* Anthropic keeps "Model 2" internal. The SL5 Standard assumes internal deployment.
- *Evidence for late:* Anthropic serves the near-peer model publicly, and says tighter access raises the incentive to steal.
- *What it changes* (with P2): Proactive internal SL4 2029 vs 2031 public; Crash 2028 vs 2028.5.
- Decide on how labs behave, not on the result.

---

*Worktree removed after the probes. Probe scripts are in `review-AB/probe/` (with the engine diff used), outputs in `review-AB/out/`, downloaded sources in `review-AB/dl/`.*
