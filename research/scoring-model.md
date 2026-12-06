# SL5 Explorable — Scoring Model

This describes the model **as implemented in v2** (`/sl5/v2/`): the vector backbone
and the threat-relative security level from Phase 2, under the Phase 3 interface. It is
the reference for `app/src/engine/`. (v1, frozen at `/sl5/v1/`, scored seven attack
chains with a capability-gated breach probability and a coverage SL; none of that is
in the engine any more.)

| File | What it does |
|---|---|
| `vector-model.ts` | Attack vectors → counters → paths → approaches → campaign, per tier |
| `threat-sl.ts` | Threat-relative SL: held tiers, level, progress, word bands |
| `posture.ts` | `scorePosture`, the one pipeline every number in the UI goes through |
| `breach.ts` | The counter-erosion bands (hard stop / probabilistic / hybrid) |
| `scoring.ts` | Block effectiveness (state, sliders, enablement) and programme completeness |
| `budget.ts`, `dependencies.ts`, `baseline.ts` | What a programme can pay for, prerequisite caps, the starting posture |
| `ai-curve.ts`, `distillation.ts` | The AI capability curve; the cumulative extraction meter |
| `catalogue.ts` | Merged block ids, so saved postures and share links from before the merges still load |
| `maturation.ts` | When a story's block reaches each state, from its lead time |

`scorePosture` runs budget → prerequisites → the vector model at every tier →
the SL, the approaches, the rogue-AI meter and two other meters, per-block
relevance and programme completeness. The verdict rail, the catalogue's path and marks, the
Approaches and Race views, the next-defense ranking and the introduction's demos all
call it, and `tests/engine/posture.test.ts` asserts the rail, the Race view's
SL-over-years strip and the next-defense ranking agree exactly. The UI shows its
numbers as words (Part 6), never as percentages.

**Recalibrated in November 2026.** After v2 shipped, the user asked whether the
numbers were right ("the sobering numbers don't sound too good") and pointed out that
"SL5 should be reached with the catalog; SL5 is not possible because research is
required for some of the controls". The recalibration, its evidence and its targets
are in [Calibration targets and evidence](#calibration-targets-and-evidence); the
future-capability blocks and their toggle were retired for research-required
controls (Part 7).

**Changed again, 29 Nov – 1 Dec 2026 (D32 in `research/v2/decisions.md`).** The batch the
user approved ("1. ok") and the decisions after it. Each is described where it acts:
distillation is an approach inside the SL (B1, Part 4); hardened public serving and
distillation-resistant serving are research controls (SRV-02, SRV-03, Part 7), with the
public serving exit V-X-8 (A6-b) and the served path counting V-ML-1 once; the physical
approach pairs its later stages with its entry (C1, Part 4); a government partnership
shortens construction-type builds (B2, Part 9); OC5 gets a quarter of the lift as speed
(B4) and AI keeps rising after 2030 (B5, Part 2); research controls count nothing until
deployed (Part 7); the plan funds a research control's prerequisites at research priority
(Part 9); the level's decimal slides (Part 6); the default budget is $1B over 2026–2030
(Part 9). The tables in Part 11 are regenerated.

**Everything here is a model.** Every constant below is a judgement call made to
get the relationships right, and the ones that are authored rather than taken
from RAND are labelled **(authored)**. The full list is in
[Authored assumptions](#authored-assumptions).

| Number | Question | Where |
|---|---|---|
| **Security level** (0–5, shown as level + progress) | Which adversary tiers does this posture hold, this year? | `threat-sl.ts` |
| **Campaign success**, per tier OC1–OC5 | Would an OC-n actor get the weights in one campaign, this year? | `vector-model.ts` |
| **Approaches** | Which broad way in is easiest, and along which path? | `vector-model.ts` |
| **Rogue-AI meter** | If the lab's own model is misaligned, does it get its weights out or run its own jobs? Outside SL | `posture.ts` |
| **Integrity**; capability leakage as context | Sabotage by the lab's own model, outside SL; distillation's cumulative extraction (distillation itself is an approach inside the SL since D32) | `posture.ts` |
| **Programme completeness** (1–5) | How much of the catalogue is in place? The old coverage SL, kept as secondary | `scoring.ts` |

---

## Part 1 — Vocabulary and data

| Term | Meaning |
|---|---|
| **attack vector** | One technique, RAND's term (Table 5.1/5.2). `vectors.json`. |
| **stage** | `entry` (get in), `reach` (reach the weights or their keys), `exfil` (get them out). |
| **approach** | A broad way in: `remote`, `insider`, `physical`, `supply_chain`, `served`, `ai_insider`. `approaches.json`. |
| **attack path** | One vector per stage. The engine finds the attacker's easiest path within each approach. |
| **scenario** | A path told as a story — the former attack chains. `scenarios.json`. |

**Vectors** (51):
- **38 RAND vectors**, with RAND Table 5.2's 1–5 feasibility per OC tier against an
  SL1-grade victim. Transcription checked twice against the PDF.
- **8 authored vectors for the lab's own model as an insider (V-SELF-1…8)**, scored
  1–5 per AI-capability band AC1–AC5 **(authored)**. They are P(this step succeeds |
  a misaligned instance at this band attempts it) at a lab with no AI-specific
  controls. A misaligned model is assumed to try; how likely it is to be misaligned
  is the separate `ai_propensity` (Part 5).
- **5 structural stage placeholders (V-X-1…5)**: standing insider access, reading
  weights from hardware in hand, bulk network egress, physical carry-out, and
  weight-scale output through the inference API (V-X-5, added in the recalibration).
  p = 1.0 at every tier **(authored)**: they stand for "nothing stops this stage at an
  SL1 victim", so stage controls have something to act on. RAND scores entry and
  reach steps; its Box 5.1 treats getting weights out of an SL1 victim as given.

Some vectors skip stages (`stages_skipped`): armed break-in and military takeover
carry the hardware out; model extraction needs nothing to reach (it works through
the API), but its weight-scale output still has to leave through the API (V-X-5);
unsanctioned workloads (V-SELF-6) need nothing to leave. A **residual** vector
(`assumes_defense`) was scored by RAND as if the defense it defeats exists (V-NET-1
air-gap bridging assumes NET-01).

**Counters** live on the blocks (`counters` in `blocks-*.json`): 59 blocks and 304
links, 53 of them strong: the reviewed vector × control map, the recalibration's
31 changes as revised by the second review (D28), and the gap review (D29) (Part 12). Every block
counters at least one vector; every vector has a counter or a flag (residual,
needs-government, or an off-headline lane). Nineteen links carry a `type_override`
where a block's declared type is wrong for that vector (a kill-switch is a response,
not a hard stop, against an escaping model).

**Catalogue changes in Phase 2** (all approved): ten Phase-2 blocks (SW-01, IAM-01,
KEY-01, CUS-01, DET-01, DEC-01, AI-09…AI-12); five new blocks (END-01, CFG-01,
GOV-01, ACA-01, SRV-01); six merges (AI-03 → AI-07/AI-08, HW-10 → HW-06, PER-07 →
PER-02, PER-05 → PER-03, SC-02/05/06 → SC-08, PHY-05 → PHY-08); five
reclassifications to hybrid (AI-06, HW-07, SC-07, HW-05, AI-04); rescopes of IAM-01,
AI-05 and AI-01; and five future-capability blocks (FUT-01…05), retired in the Nov
2026 recalibration (Part 7). Old ids in
saved postures and share links are mapped onto their successors on load
(`catalogue.ts`, `persistence.ts`).

---

## Part 2 — A vector's probability

```
p(v, tier) = feasibility(v, tier_v) × stack(counters on v, tier_v) × governmentRelief(v)
```

### RAND score → probability

| RAND score | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| RAND's bin | up to 20% | 20–40% | 40–60% | 60–80% | over 80% |
| p | **0.02** | 0.3 | 0.5 | 0.7 | 0.9 |

2–5 are the bin midpoints. A 1 is read as 0.02 rather than the 0.10 midpoint: RAND
calls those steps likely infeasible for that tier, and at 0.10 an undefended lab
could never hold OC1 (the review's sensitivity table: OC1 against an undefended,
unserved lab is 0.33 at 0.10, 0.24 at 0.05, 0.19 at 0.02). That is the reading that
lets RAND's "SL1 likely thwarts OC1" come out true.

Between whole tiers the probability is interpolated linearly; above OC5 it is capped
at the OC5 value.

### Attacker AI uplift: the effective tier (authored)

```
tier_v = min(5, OC + ai_shift_v × aiCapability(year))
```

`aiCapability` is the curve in `ai-curve.ts` (0 in 2024, 0.35 in 2026, 0.82 in 2028,
1.0 in 2030 on the default timeline slider). **After 2030 it keeps rising** (B5, Nov
2026; `ai_after_2030: "rising"`, the default) at 1/12 a year, half the 2024–30 average
rise: 1.08 in 2031, about 1.42 in 2035. Compute growth of about 4× a year is feasible to
about 2030 and power-bound after it, and that reading gives 0.4–0.7 of the earlier rate;
the rate was fixed before any result was measured. `"flat"` keeps it at 1.0 (the model
before Dec 2026). Above 1 is "more than the scale's top", not a new tier: the effective
tier stays capped at 5. `ai_shift` is authored per RAND vector, with a one-line basis in
`vectors.json`:

| ai_shift | Vectors | Why |
|---|---|---|
| **1.0** (the cap: one full tier at full AI) | V-CODE-1…4, V-CRED-1, V-CRED-4, V-ACS-3, V-BYP-1, V-ML-1, V-ML-2, V-ML-3, V-SUP-2 | Code, credentials and ML-stack work is what AI automates (Big Sleep 2024, AIxCC 2025); RAND flags the credential and AI-specific vectors as "could change very rapidly" |
| **0.75** | V-CRED-2, V-CRED-3, V-BYP-2 | Helped, but compute-bound or enumeration-bound |
| **0.5** | V-ACS-1, V-ACS-4, V-BYP-3, V-ML-4, V-ML-5, V-NET-1, V-NET-2, V-SUP-1 | AI helps, but something physical or structural bounds the step (model extraction is bounded by what each response leaks; distillation, under its success definition, by money, compute and the attacker's own base model: 1.0 until B1, Nov 2026; `EngineOverrides.vectorAiShift` reruns it at another value) |
| **0.25** | V-ACS-2, V-PHYS-1…6, V-SUP-3, V-HUM-1…4, V-NET-3 | People and places |
| **0** | V-PHYS-7, V-HUM-5 | Military force; a sanctioned decision |

The cap at 1.0 is deliberate: an OC-n actor with full AI assistance does what an
OC-(n+1) actor does today on the most AI-sensitive steps, which is the tool's
"strong AI shifts the OC scale" thesis without letting it run away. An earlier
draft used 1.5 for zero-days and ML vectors; it moved OC3 to OC4.5 on those steps
by 2030 and made SL3 unreachable for any catalogue.

**OC5's speed share (B4, Nov 2026).** RAND's scale stops at OC5, so AI gives the top
tier no new capability. The part of the lift that would land above 5
(`OC + ai_shift × aiCapability − 5`, where positive) counts at a quarter
(`ABOVE_TOP_SPEED_SHARE` 0.25, the user's judgement, not RAND's) as speed only: it is
added to the tier counters erode at, never to feasibility. It moves OC5 by about
+0.002–0.003; OC5 already gains from AI through detection q (Part 4).

The lab's own model is scored on its **AC band**, `AC = 1 + 4 × aiCapability`
(2026 ≈ AC2.4, 2030 = AC5, capped there), with no `ai_shift`: its capability *is* the band.

### AI is counted once

AI reaches every campaign number through one channel only: the attacker's tier
(`tier_v` for human approaches, the AC band for the lab's own model). Feasibility
and counter erosion are both read at that tier, which is what "an attacker this
capable" means. The defender-side erosion of block effectiveness (`aiDegradation`
in `scoring.ts`) is switched off in the vector model, so a block's `ai_oc_shift`
never touches a campaign number (`tests/engine/ai-drift.test.ts` asserts it); it
feeds only programme completeness. The one other place AI appears is detection
(Part 4), which is a different quantity: the chance a *failed* attempt is caught.

### Defender AI (authored, Nov 2026)

Before the recalibration AI helped only the attacker. Detection, monitoring, review
and patching get the same progress: AI-assisted triage and hunting, behavioural
analytics, LLM supervisors, AI vulnerability discovery and patch generation
(Big Sleep 2024, DARPA AIxCC 2025). Eleven blocks carry `defender_ai` with a
one-line `defender_ai_note`: DET-01, DEC-01, PER-03, END-01, SW-01, AI-01, AI-02,
AI-07, AI-08, AI-10, ACA-01 (no hard stops: a wall does not get smarter).

```
uplift_v      = tier_v − OC                      (human attackers, after the cap at 5)
              = (AC − 1) / 4                     (the lab's own model: at most one tier)
erosion tier  = … − DEFENDER_AI_SHARE × uplift_v   for a defender_ai counter only
q            ×= (1 − 0.4 × (1 − DEFENDER_AI_SHARE) × aiCapability)   per defender_ai detection block
DEFENDER_AI_SHARE = 0.5
```

The defender wins back **half of the attacker's AI uplift**, in the one place that
uplift meets an AI-augmented defense: the tier the counter's erosion is read at
(never feasibility, never effectiveness), and the AI erosion of detection q. It is
counted once, and capped by construction: it can never exceed the uplift it offsets,
so it does nothing where attacker AI does nothing (2024; OC5, already at the cap;
vectors with ai_shift 0), and **a later year never lowers any success number** (the
erosion tier still rises with AI capability, at half the attacker's rate; the property
test is unchanged). Effect: modest. The 2026 baseline held fixed is SL1.55 in 2030 without
it and SL1.61 with it; the mature catalogue's OC5 campaign in 2030 is 0.21 without
it and 0.19 with it.

### Government relief

Vectors no lab can counter alone carry `needs_government`: V-PHYS-7 (military
takeover) and V-HUM-5 (access the organisation itself approves, including under
legal compulsion). They are still scored, and multiplied by
`1 − 0.5 × gov_cooperation` **(authored)** — halved under a full partnership.

---

## Part 3 — Counters

### Block effectiveness

A counter acts with its block's effectiveness `e ∈ [0, 1]`:

```
e = stateEffectiveness(state) × orgMult × vendorMult × govMult × enablementFactor
```

| state | not_started | investing | implementing | deployed | mature |
|---|---|---|---|---|---|
| effectiveness | 0 | 0.10 | 0.40 | 0.85 | 1.00 |

The slider multipliers each cap at a 25–30% penalty and apply only where they mean
something (low organisational readiness, high vendor dependency, supply-chain and
personnel blocks under low government cooperation). `enablementFactor` is the
`completed_by` discount: a block missing its companions counts for
`standalone_share` of itself, and each operational companion closes an equal part of
the rest (an air gap with no diode is one people carry drives across). 27 blocks
declare companions. All of this is unchanged from Phase 1.

### Erosion with the attacker's tier

A counter keeps `retention(type, tier)` of its effect:

| tier | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| hard stop | 0.98 | 0.95 | 0.92 | 0.89 | 0.86 |
| probabilistic | 0.95 | 0.81 | 0.68 | 0.54 | 0.40 |
| hybrid | halfway | | | | |

The ends are the bands the chain model was calibrated on (`breach.ts`): structural
controls erode in a narrow band, monitoring and vetting in a wide one. The
intermediate values are the reviewed table (linear, rounded to two decimals), and
fractional tiers interpolate. A counter's **reach** is `x = retention × e`.

### Erosion is read relative to what a control was built for (Nov 2026)

```
erosion tier = max(1, tier_v − DESIGN_TIER_RELIEF × (d − 1))   d = sl_requirement.first_required
DESIGN_TIER_RELIEF = 0.75
```

The band is read at the attacker's tier *relative to the tier the control was built
to hold*. `sl_requirement.first_required` is data (RAND's benchmark levels and the SL5
Standard), and RAND specifies SL-n's measures to thwart OC-n: an SL5-grade insider
programme holds up against OC5 better than an SL2-grade background check does. The
chain-era band had no such notion; read at the raw tier it left every SL5-grade
probabilistic control at 40% of its effect against OC5, at every stage of every path,
so even the mature catalogue could not hold OC5 (RAND's definition of SL5, and of the
benchmark RAND built to reach it). **Why 0.75:** it is the reading that lets the
mature catalogue hold OC5 in the app's default world, served, through 2030 — as the
1 → 0.02 reading of a RAND score is the one that lets SL1 hold OC1. At 0.5 the mature
catalogue holds OC5 in 2026 only just (0.20) and loses it from 2028 (SL4.96); at 1.0 an
SL5-grade control would not erode against OC5 at all (OC5 0.15–0.16). What 0.75
leaves: against OC5 an SL5-grade probabilistic control keeps 0.81 of its effect, an
SL3-grade one 0.61, an SL2-grade one 0.50; hard stops 0.95, 0.91 and 0.88. AI still
erodes all of them as it lifts attackers, so the futureproofing race survives.
Without it (option `designTierRelief: false`) the mature catalogue is SL4.80 in 2026
(OC5 0.28). The 2026 baseline barely moves with it (SL2.26 without, 2.32 with): its
controls are SL2–3-grade.

### Stacking: diminishing returns

```
one strong counter     × (1 − 0.7·x)       the 0.3 rung
the rest, best first   × (1 − 0.2·x), × (1 − 0.1·x), × (1 − 0.05·x)
                                            the 0.8 / 0.9 / 0.95 rungs; further counters add nothing
```

- The strong counter on the 0.3 rung is chosen to give the defender the most credit,
  and the ladder is ordered by reach. The result is the minimum over every valid rung
  assignment, which is what makes it **monotone**: raising one counter's reach lowers
  every assignment's product, and adding a counter only adds assignments.
- **Partials together never beat one strong counter**: three rungs reach at best
  0.8 × 0.9 × 0.95 = 0.684 > 0.3.
- Fully deployed, un-eroded, the best a vector can do is 0.3 × 0.684 = 0.205 of its
  feasibility. Against OC5, read at the raw tier, it is ~0.29 with hard stops, ~0.44
  with hybrids and ~0.62 with probabilistic counters; built for SL5 (design-tier
  relief) ~0.23, ~0.28 and ~0.32. That is why OC5 is hard to hold with anything but
  structural controls and SL5-grade programmes.

### Residual vectors are always candidates

A residual vector is admitted at its stage whether or not its assumed defense is
deployed, and the defenses it assumes never counter it. RAND scored it as if the
defense exists, so its score is a lower bound on the stage without the defense too.
The reference probe admitted it only once the defense was deployed — which let
deploying mantraps (PHY-03) raise the physical approach by opening "evasion of
physical access control". Always-on is the monotone reading, and agrees with the
probe whenever the assumed defenses are in place.

---

## Part 4 — Paths, approaches and the campaign

```
path(v at stage s) = p(v) × Π over the approach's other stages t (not skipped by v) of  max p in t
approach p        = max over its paths
```

Each human approach is evaluated at OC1…OC5. The **served** approach exists only
when the model is served externally (world toggle). Every attacker tries **every**
approach; there is no breadth limit.

Changed by the 29 Nov batch (D32):

- **Distillation is an approach inside the SL** (`capability_copy`, B1; the user, Q1:
  RAND 2024 lists distillation among its 38 vectors). Like the served approach it exists
  only when the model is served. Entry is the query campaign and the student's training
  (V-ML-5); nothing inside the lab is reached; the corpus leaves through the API (V-X-7,
  a structural exit). A success is a copy, made while the target is still ahead, that
  crosses the capability thresholds the lab protects the weights for (the amended
  definition, V-ML-5 `success_definition`). Counters: SRV-03 strong on V-ML-5 (research,
  Part 7); AI-07 partial at both stages and AI-08 partial on V-ML-5; DET-01 partial on
  V-X-7. With the rest of the catalogue built, it is the easiest way in for OC2–OC5 on
  the public API (Part 11).
- **The served approach** leaves a serving-stack foothold through the public serving
  boundary (V-X-8, A6-b), where neither the air gap nor the byte cap can sit (RAND
  exempts production serving), besides network egress; SRV-02 is strong on V-X-5 and
  V-X-8 (research, Part 7). A serving-stack bug used as the way in (V-ML-1 entry)
  reaches the weights by another step (`reach_by_entry`), so V-ML-1's probability is no
  longer squared and SRV-01 not credited twice on one path.
- **The physical approach pairs its later stages with its entry** (C1,
  `reach_by_entry`). Covert entries (V-PHYS-1, V-PHYS-4) work in place and leave past
  exit controls. The armed break-in (V-PHYS-6) and the military takeover (V-PHYS-7) seize
  hardware and read it after the alarm (V-X-2, V-PHYS-5S); the break-in also has to get
  it off site and out of the country (V-X-6). New counters: PHY-11's protective force on
  V-PHYS-6 and PHY-12's pursuit on V-X-6, both strong only with a government
  partnership; KEY-02 (fail-secure key custody) strong on V-PHYS-5S. KEY-01 and HW-04
  are off V-PHYS-7 (the D29 double count, removed there too).

### Campaign, with detection

```
campaign = Σ_k p_k · Π_{j<k} (1 − p_j)(1 − q)        approaches tried in descending p
```

`q` is the chance a failed attempt is caught and the campaign stopped. Trying the
most likely approach first is the attacker's best order (swapping two adjacent
attempts changes the sum by `q·(p_i − p_j)`). `q = 0` is the plain union
`1 − Π(1 − p)`. The campaign never falls when any approach rises, and never rises
when `q` rises.

```
q = Σ  w_b × e(b) × (1 − 0.4 × (1 − DEFENDER_AI_SHARE) × aiCapability)     w = 0.4 DET-01, 0.1 DEC-01
```

**(authored)** Security operations carry most of it, deception the rest: both
mature, q = 0.5 — about half of failed attempts are caught and stop the campaign. AI-
assisted evasion takes 40% of it at full capability; both blocks are AI-augmented
(defender AI, Part 2), so they win half of that back (q = 0.40 in 2030, was 0.30). q does not
depend on the tier: catching a failed attempt is mostly about the defender's
telemetry, and the per-vector DET-01/DEC-01 partials already erode with the tier.
DET-01 thus acts twice, by design of the spec: as partial counters on the vectors it
sees, and as the campaign-level stop.

### No residual floor (deleted Nov 2026, D32)

Until Nov 2026 every campaign had a floor of 3% of what the same attacker got
against an undefended lab, and the lab's own model had one too. Probes showed it could
never change a level or a band: it bound only at OC1–OC3, at 0.01–0.02. The user
asked for it to be deleted (Notion row 54), and it is: a campaign's success is the
campaign above. Removing it moved some OC1–OC3 cells in Part 11 by 0.01 (17 rows) and
no level, progress or limiting approach.

---

## Part 5 — The lab's own model, and the meters outside SL

**SL1–SL5 measure human attackers only** (D32, 29 Nov 2026), as RAND 2024 defines
them: RAND 2024 never mentions misaligned models, and RAND's 2026 reports don't
redefine SL5. Until then SL5 also required holding the own model (option A, D10);
that is gone, and the own model never enters the SL or the campaign.

**Rogue-AI meter** (`rogueAi`): the `ai_insider` approach (reach → exfil, no entry: it
is already inside) at this year's AC band. That covers the model getting its weights
out and the rogue internal deployment (V-SELF-6, running its own jobs on lab compute,
which skips the exit stage). Two readouts:

```
rogueAi.p        = the approach's easiest path, if the model is misaligned   (it tries: propensity 1)
rogueAi.overall  = misalignment × rogueAi.p                                  "overall this year"
misalignment     = sliders.ai_propensity   (default 0.5, authored; "How likely is your model misaligned?")
```

The main readout assumes the model is misaligned, as human tiers are scored "if they
try" (Notion row 47: "On the rogue-AI meter: 1"). Misalignment is the uncertain input,
and it enters only the second line. The slider keeps the key `ai_propensity` so saved
postures and share links still load; until D32 it read "the chance a misaligned model
tries at all" and multiplied the own model's number. The own model's lane in the
Approaches view and its scenarios are drawn the same way, as if misaligned.

**Controls that also protect against rogue AI** are read from the data, not listed: a
block counters rogue AI when it has a link on one of the own model's vectors (those of
an approach whose adversary is the model, i.e. V-SELF-*; `model/rogue-ai.ts`). The
tile's label and hover say "also counters rogue AI" or, when every link is on the own
model, "counters rogue AI only"; the drawer says the same, and the meter can mark them
all in the catalogue. Rogue-AI-only today: AI-02, AI-05, AI-06, AI-10, AI-11 (AI-10
since B3 dropped its partial link on prompt-triggered code execution, V-ML-3, the
user's Notion row 41). A rogue-AI-only control built on its own moves no human tier
(`tests/engine/rogue-ai.test.ts`); through a `completed_by` companion it can (AI-06
completes AI-04, which touches V-ML-3).

**Candidates for future rogue-AI controls** (rows 48 and 58; not in the catalogue):
early detection of a rogue internal deployment, and compute and workload accounting
that catches unauthorised internal jobs.

**Integrity** (`integrity`): sabotage — subverting oversight it helped build,
sandbagging, tampering with results (V-SELF-5) — damages integrity rather than moving
weights, so it is **not** part of SL or the campaign. It is its own meter, at the AC
band, times misalignment (`ai_propensity`), so it reads as "overall this year". (The
reviewed approach list had V-SELF-5 among the AI insider's reach vectors; it never
bound there.)

**Capability leakage** (`capabilityLeakage`) is context, not a meter. Until D32 API
distillation (V-ML-5) was scored here, outside SL and the campaign; since B1 it is an
approach inside the SL (Part 4), so this readout's per-campaign `p` repeats that
approach at the adversary tier and must not be read as a second count. What it adds is
the cumulative extraction since 2026 from the accumulator (`distillation.ts`), with its
rate cut by every counter on the distillation path. Both are 0 when the model is not
served. The accumulator's old NET-04 rate cut is no longer applied: the vector review
found bandwidth caps do not bound distillation (gigabytes, not terabytes).

---

## Part 6 — The threat-relative security level

```
tier n holds   ⇔  campaign(OC-n) < τ
SL             =  the highest n such that every tier ≤ n holds   (human tiers only, D32)
               =  0 when OC1 does not hold
```

**τ** is the slider `sl_bar`: strict 0.10, **standard 0.20 (default)**, lenient 0.33
("stops OC-n" = fewer than about one in five campaigns succeed). A stricter bar never
raises the level.

**Progress** toward the next level slides (Notion row 53, the user's "OK", Dec 2026):

```
toward   = clamp( log(p_next) / log(τ), 0, 1 )          p_next = campaign of the first tier that fails
margin   = clamp( (log p_L / log τ − 1) / (log 0.75 / log τ), 0, 1 )   p_L = campaign of the highest held tier
progress = min(toward, margin)                          (no held tier, SL0: toward)
```

`toward` is, on a log scale, how far the failing tier has come from certain success
(p = 1 → 0) to the bar (p = τ → 1); log because defenses multiply probabilities.
`margin` caps it by how safely the highest held tier is held: 0 on the bar, 1 once it is
a quarter inside it (p_L ≤ 0.75τ, where "only just" clears), log-linear between. So a
level just gained starts near x.00 and the value never jumps at a crossing (it used to:
x.99 → x+1.6). Both terms rise as any campaign falls, so `level + progress` (the
continuous readout, `sl.value`) is still monotone in the posture; the level and the
marginal flag are unchanged. At SL5 progress is 1. No new constant
(`research/v2/round2-2026-11/B-ownmodel-findings.md` B-6.3). The old readout stays as
`EngineOverrides.slProgress: "jump"` for comparison.

**Marginal**: the highest held tier is within 25% of τ (p ≥ 0.75τ).

**limitedBy**: the tier that blocks the next level, its easiest approach and the path.

**Served publicly.** There is no cap rule for a public API (rows 18 and 57); the
outcome is still scored. While the served approach is active the rail adds a note:
"Served on a public API: SL5 here needs research on serving at public scale (see
Parameters)". The byte cap that makes the hardened serving interface secure is also
what stops it serving many users. Since D32 the scores say the same: on the public API
the full catalogue reaches SL5 only in the favourable world and only with SRV-03 built,
only just (Part 11).

**Words, not percentages.** Each tier and meter carries a band — `usually fails`
(p < τ), `contested` (τ…0.55), `usually succeeds` (> 0.55) — and the ICD 203 word
(almost no chance < 0.05, very unlikely < 0.20, unlikely < 0.45, roughly even ≤ 0.55,
likely ≤ 0.80, very likely ≤ 0.95, almost certain) as `detail` for hover.

---

## Part 7 — Research-required controls (replaces the future capabilities)

Until the Nov 2026 recalibration SL5 was out of reach of the catalogue by arithmetic,
and a world toggle added five invented R&D blocks (FUT-01…05) to reach it. The user's
correction: "SL5 should be reached with the catalog. SL5 is not possible because
research is required for some of the controls." So the FUT blocks and the toggle are
gone (data, engine, store, persistence: old saves and links drop them, `catalogue.ts`),
the mature catalogue reaches SL5 (Part 11), and the controls in today's catalogue that
need research to reach the grade the SL5 benchmark asks for carry
`research_required: true` and a one-line `research_note`:

| Block | Lead time (months) | What the research is |
|---|---|---|
| HW-04 Tamper Protection (Chip-Level) | 48–72 | tamper response at accelerator scale; no module validated at FIPS 140-3 Level 4 |
| HW-11 Composition-Attack Prevention on Accelerators (B3: split from HW-06) | 48–72 | stopping individually signed operations from being sequenced into a leak |
| AI-02 Multi-Model Decorrelated Review | 36–72 | can a decorrelated model catch a more capable one's deception? |
| AI-10 AI-Control Protocols | 36–60 | control protocols over all agent activity at frontier capability |
| SC-03 Adversarial Content Screening | 24–999 (research-gated) | poisoning detection against a sophisticated adversary |
| SRV-02 Hardened Serving at Public Scale (A6, Nov 2026) | 60–96 | serving a covered model to the public without a byte cap: bounding what outputs reveal about the weights, at production throughput |
| SRV-03 Distillation-Resistant Serving (Dec 2026) | 36–96 | outputs that stay useful to the user but teach a student little, against an adaptive distiller |

Left the list: SRV-01 (D31: RAND RR-A4827-1 builds the hardened inference interface as
engineering), HW-06 (its research half became HW-11) and ACA-01 (rescoped to verified
access gates), both with B3.

They are ordinary blocks: they cost money, and the stories and the Race view schedule
them by their lead times. **Since Dec 2026 a research control counts for nothing until it
is deployed** (`researchEffectiveness` in `scoring.ts`: 0, 0, 0, 0.85, 1 from not started
to mature): while it is investing or implementing, its mechanism does not exist yet, so the
partial credit other builds earn would credit research that has not succeeded (the
independent review of SRV-03, applied to every research control). The plans start them on
day one (Part 9), and they land years later: 2028–2034 in the stories.

**SRV-02 and SRV-03 are strong by the user's decision and assumption, not by evidence.**
SRV-02 (row 18) is strong on the served exits V-X-5 and V-X-8. SRV-03 is strong on
distillation (V-ML-5), after the user's answer that "in theory there could be a solution
for distillation that's good enough!!!": probabilistic, not a hard stop, and assuming the
grader route is solved too. AI-07's partial on V-ML-5 stacks with it (a disclosed double
credit, small at the ladder's rung).

**What they decide now** (Part 11): on the public API, everything. Without them the full
catalogue is SL2 in today's world and SL3 in the favourable one, limited by distillation;
with them SL4 and SL5 (only just). Off the public API they move the level by 0.03 or less,
and the favourable world holds SL5 without them. (Until D32 they mattered everywhere a
little: without them "no world gets near SL5".)

RAND gives two SL5 conditions: R&D (for serving production models at SL5) and
"assistance from the national security community". The second review models the second
directly: two links RAND ties to the national security community are strong only with a
government partnership (`strong_needs_government`, Part 12).

## Part 8 — Programme completeness (the old coverage SL)

Unchanged formula, kept as a secondary readout:

```
categoryScore = 1 + (Σ wᵢ · effᵢ / Σ wᵢ) × 4        effᵢ with defender-side AI erosion
overall       = 0.3 × min(categories) + 0.7 × mean(categories)
```

Relevance now comes from the vector map instead of chain names: a block that is a
strong counter on at least one vector weighs 1, a partial-only block 0.34 (the old
supporting weight). A full catalogue reaches about 3.9 (the app's sliders, 2030) to
5.0 (perfect sliders, before the AI curve leaves zero); an undefended lab is 1.0, the
2026 baseline 1.5 (1.6 before the 29 Nov batch's new blocks and research counting only
once deployed). It measures breadth, not whether any tier holds.

---

## Part 9 — Budget and prerequisites

**The default budget is $1B of new security money over five years, 2026–2030**, on top of
what the lab already runs (D32; the user's "ok" after web research,
`research/v2/round3-2026-11/budget-research-findings.txt`). The engine spends one pot with
no years, so it is a total and the copy says so. How it was built: about $200M a year of
new programme money for a lab of today's size (roughly half of an estimated $400M-a-year
security budget; triangulated, no lab publishes one), times five; range about $0.5–2B.
Until Dec 2026 the default was $200M.

The budget model is unchanged from Phase 1. `costBasis = min + (1 − risk_tolerance) × (max − min)`;
active blocks consume the budget in advancement order; an unfunded block falls back
to its baseline (it is not built); blocks at or below their baseline are sunk cost.
A block claiming deployed while a `requires` prerequisite is not operational is
capped at implementing, to fixpoint.

The starting posture is each block's researched `baseline_state`
(`deployed` → deployed, `partially_deployed` → implementing, the rest →
not_started). Before the recalibration no block was `deployed`, so controls every
frontier lab runs counted at 0.4. Now six are `deployed`, each with the evidence in its
`current_state.summary` ("Counted as deployed at baseline…"): IAM-01 (hardware keys
and SSO), END-01 (patching, endpoint protection, ASL-3 binary allowlisting), CFG-01
(infrastructure as code), DET-01 (a SOC with incident response), SW-01 (pinned,
mirrored dependencies) and AI-08 (production prompt classifiers). NET-04 is
`partially_deployed` from 2025 (ASL-3's software egress limits are the partial
version of the hardware cap). Still partial: KEY-01 (KMS encryption at rest — the
attestation-gated half is not deployed), AI-09 (sandboxes), PER-06 (two-party weight
access, public at one lab), PHY-03 (datacenter-entrance vestibules, not every red-zone
boundary); SC-08 inherits SC-06's partial deployment; END-02 (software media and port
control) on the owner's assumption, not on public evidence ("assume yes because it's not
hard", Dec 2026, D33). No baseline is `mature`.

**Story plans** (`timelapse/plan.ts`, not the engine). Planned stories start every
research control on day one, outside the management capacity, and the rest in half-year
waves within it. The budget decides what is bought, in the plan's own order (lower SL
tier first, quick wins first; Budget-Constrained's list as listed). Funding follows that
order with each programme right after its in-plan prerequisites, recursively, so a
research control's prerequisites are funded at research priority (Dec 2026 fix: before
it, a research control could be left out as "prerequisite" while its prerequisite was
bought later). A programme the rest of the budget can't pay for is left out, with
anything that requires it.

The threat decides when each bought programme starts, for Proactive and the Crash
Program (D34, Dec 2026; Budget-Constrained starts its list in order). Every half-year,
the free places go one at a time to the bought programme, with the bought prerequisites
it still needs, that most cuts

```
( Δcampaign(lowest OC tier still getting through) + Δrogue-AI overall ) / places taken
```

judged at that half-year in the world the story is scored in, with every programme
already started, and the candidate, counted as done (mature, the state it builds to) and
research as scheduled. (Until the D34 review, "done" was "deployed", so a programme on a
control labs already run at baseline showed no cut and only the fallback started it.)

What the two terms weigh, plainly: the first assumes the OC-n campaign happens (the SL's
"if they try"); the second is the own model's success weighted by the misalignment setting
(`ai_propensity`, half by default). So the own model counts at the misalignment setting's
weight against the human tier at the bar, half by default; on the SL's own "if it tries"
footing the comparable number would be `rogueAi.p`. That is deliberate: misalignment is
the owner's uncertain input (A1), and the reader can change it. At misalignment 0 it is
the study's R3. There is no gate (no "only when the own model is worse"), which would add
a knife edge.

The target tier is chosen by the human tiers alone: one no waiting programme can cut is
passed over for the next. Ties go to the larger cut, then the tier order. What nothing
cuts follows the tier order, so no place idles and everything bought starts. The rule
looks one wave ahead only: more capacity can be briefly worse, and a shorter build can
delay other starts. Because the plan reads the engine, it is computed per world: the
sliders (misalignment included), the serving trigger and the engine overrides re-plan a
story (cached per world; the display-only decimal style does not). It runs on
`scoreTiers` (`engine/posture.ts`), the tier campaigns and the rogue-AI meter alone,
through the same override handling as `scorePosture`.

**Build times** (`schedulableDeployMonths`, one function for every schedule): the paced
estimate, `min + build_pace × (max − min)` (default 0.75), and for the construction-type
blocks flagged `gov_accelerable` (PHY-01, PHY-02, PHY-04, PHY-10, PHY-11, PHY-12, NET-06,
PER-04) a government partnership cuts it by `0.6 × gov_cooperation`, never below a third
of the slow estimate (B2, from RAND RR-A4827-1: a 14-month build with accreditation expedited to a month,
against two to two and a half years plus about a year of accreditation, a cut of
61–67%). The facility at the slow end: 48
months alone, 34 with Proactive's partnership (0.5).

## Part 10 — Next defense to fund

The rail's "next defense to fund" (`utils/ciso-recommendations.ts`; v1 showed it in
its CISO panel). Each candidate move (a block plus any missing prerequisites, as a
bundle, deployed) is scored through `scorePosture` and ranked by

```
( Δcampaign(adversary OC) + 0.25 × Δcampaign(adversary OC + 1) ) / max($M, 1)
```

— the cut against today's adversary, plus a small term for the next tier (none
above OC5) so that, between moves that do the same now, the one that also prepares
for the next wins. Cost is the budget model's own, and zero for a block the programme
is already paying for. Moves the remaining budget cannot pay for, and moves that change
no number, are left out. Research-required blocks are offered like any other.

---

## Calibration targets and evidence

The Nov 2026 recalibration set its targets from public evidence on where frontier labs
stand, then fixed data and structure to meet them. All numbers below are the app's
default world (model served, the app's sliders, the standard bar) unless stated.

### Evidence

| Source | What it says |
|---|---|
| RAND, *Securing AI Model Weights* (RRA2849-1, 2024), [rand.org](https://www.rand.org/pubs/research_reports/RRA2849-1.html) | SL3 is meant to thwart cybercrime syndicates or insider threats. "Achieving SL5 is currently not possible. Realizing all SL5 measures will likely require assistance from the national security community." "More R&D is needed to enable organizations to support production models while meeting SL5 security requirements" (an ML-specific HSM-like interface). |
| RAND, *Achieving AI Model Weight Security Level 3* (RRA4704-1, Aug 2026), [rand.org](https://www.rand.org/pubs/research_reports/RRA4704-1.html) | SL3 as 262 controls adapted from NIST SP 800-53 against 31 high-feasibility vectors, "feasible, incremental implementation within six to 12 months": SL3 is reachable now, but is a programme, not the default. |
| Anthropic, *Activating ASL-3 protections* (May 2025), [anthropic.com](https://www.anthropic.com/news/activating-asl3-protections) | ASL-3 security targets "sophisticated non-state attackers"; nation-states are out of scope except with non-novel attack chains, and so are sophisticated insiders. More than 100 controls, including two-party authorization for weight access, binary allowlisting and preliminary egress bandwidth controls. |
| GovAI on Anthropic's RSP v3 (Feb 2026), [governance.ai](https://www.governance.ai/analysis/anthropics-rsp-v3-0-how-it-works-whats-changed-and-some-reflections) | ASL-3 protections remain in place; RAND SL4 (state-level adversaries) is now framed as an industry-wide recommendation; SL5 "isn't currently possible". |
| Google DeepMind, *Frontier Safety Framework* v2 (Feb 2025), [deepmind.google](https://deepmind.google/blog/updating-the-frontier-safety-framework/) | Security levels per critical capability, on RAND's scale, with particularly high levels for ML R&D; SL4 for automated ML R&D must be adopted "by the frontier AI field as a whole". |
| IFP, *A Sprint Toward Security Level 5* (Nevo, 2025), [ifp.org](https://ifp.org/a-sprint-toward-security-level-5/) | DeepMind's plan "is to increase their security to SL2", which "would only secure them against professional opportunistic efforts but not cybercrime syndicates or insider threats"; OpenAI makes "no commitments to any concrete security measures". Against capable nation-states "we'd still be years away". Lists the R&D SL5 needs (hardware, software verification, facilities). |
| SL5 Task Force, *SL5 Standard* v0.1 and *Novel Recommendations* (2025–26), [substack](https://sl5taskforce.substack.com/p/releasing-the-sl5-standard-v01); `research/sl5_standard.txt`, `research/sl5_novel.txt` | "Current best practices for frontier AI organizations do not reach SL5. In fact, on the default path, SL5 will not be realized before automated AI R&D thresholds are reached." Goal: nation-state-level security by 2028/29, and the option to activate SL5 within 3–6 months. Several controls are flagged as open research (adversarial content detection, ML-specific HSMs, confidential computing that excludes the CPU). |
| Ladish (Palisade Research), *AI companies are not on track to secure model weights* (2024), [EA Forum](https://forum.effectivealtruism.org/posts/fJycPfYuBHKoai98q/ai-companies-are-not-on-track-to-secure-model-weights) | "My informed guess is that most labs are somewhere between Security Level 2 and Security Level 3." |
| OpenAI, *Updating our Preparedness Framework* (Apr 2025), [openai.com](https://openai.com/index/updating-our-preparedness-framework/) | High-capability systems need security controls; no RAND level is stated. |

### Targets, and how sure we are

| Target | Basis | Confidence |
|---|---|---|
| A typical frontier lab in 2026 is **SL2, contesting SL3**: OC2 usually fails; OC3 on the contested / usually-succeeds line, mostly through an insider | ASL-3 (the strongest public posture) covers sophisticated non-state outsiders but scopes out sophisticated insiders; DeepMind planned SL2; OpenAI commits to nothing concrete; Ladish "between SL2 and SL3"; RAND's 2026 SL3 is a 6–12-month programme | moderate |
| Held fixed, it **declines by about a level by 2030, not below SL1** | AI lifts attackers (authored shifts), defender AI wins back part | low–moderate |
| ~~The full catalogue, matured, is SL5~~ — *after the second review (D28)*: the full catalogue, matured, is **SL4 in today's world (SL3.9 by 2030, served) and SL5 only in the most favourable world**; four attack steps have no top-tier counter. Closing them honestly is the next step (B1) | links judged on mechanism, not on the target; RAND: "achieving SL5 is currently not possible" | moderate |
| **Without the research-required controls, no world gets near SL5** | RAND: R&D needed for production serving; SL5 Standard and IFP list open research | moderate |
| Stories: **Do Nothing declines; Budget-Constrained between; Reactive ≈ SL3; Proactive (realistic) SL3 most of the way to SL4 by 2030 ("SL4 … maybe 80–90%"); the Crash Program (everything from 2024, government help) SL4, close to SL5** | user targets (28 Nov: "even if we are proactive, we won't reach SL5 by 2030"; "maybe 80–90% SL4"); RAND's SL3 report; the SL5 Task Force's nation-state-security goal for 2028/29; lead times | ordering high, levels moderate |

The current results against these targets, after the 29 Nov batch (D32), are in Part 11.
The sections from here to Part 11 are the history of the November recalibration.

### Diagnosis before the recalibration

Which approach and vector bound each tier (served, default world), with the old numbers:

| Posture | Year | SL (before) | Next tier fails via | Binding path (entry › reach › exit) | Why |
|---|---|---|---|---|---|
| Baseline | 2026 | 1.51 (marginal) | OC2, remote 0.24 | social engineering 0.59 › privilege escalation 0.44 › bulk egress 0.92 | identity, patching and the SOC counted at 0.4 (`partially_deployed` → implementing); nothing on egress |
| Baseline | 2028 | 0.84 | OC1, remote 0.14 | social engineering 0.50 › escalation 0.31 › egress 0.90 | AI lifts credential attacks one tier against counters credited at 0.4; q eroded 0.14 → 0.11 |
| Baseline | 2030 | 0.75 | OC1, remote 0.16 | same | same |
| Proactive | 2026 | 2.51 (marginal) | OC3, insider 0.24 | bribery 0.58 › standing access 0.51 › carry-out 0.80 | bribery and standing access had no strong counter that holds against OC3 |
| Proactive | 2028 | 2.86 | OC3, insider 0.15 | same | same |
| Proactive | 2030 | 3.60 (marginal) | OC4, served 0.24 | model extraction 0.24 (one stage) | extraction skipped reach and exit, base 0.5 at OC5, one hybrid counter (AI-07) |
| Full catalogue | 2026 | 3.77 (marginal) | OC4 served 0.17; OC5 insider 0.26, served 0.28, physical 0.23 | bribery 0.79 › standing access 0.62 › carry-out 0.53; extraction 0.28; PACS evasion 0.85 › hardware penetration 0.50 (uncountered residual) | every SL5-grade probabilistic counter kept 40% of its effect at every stage (chain-era erosion); partial-only vectors; extraction a single stage whose floor with ideal counters is 0.5 × 0.205 = 0.10 |
| Full catalogue | 2028 | 3.65 (marginal) | OC4 served 0.20 | extraction | same |
| Full catalogue | 2030 | 2.96 | OC3 insider 0.12 + served 0.08; own model 0.22 | operator manipulation 0.79 › covert channels 0.56 | no strong counter on the own model's manipulation or covert channels |

The three suspected causes: **baseline under-credit — confirmed** (no block was
`deployed`); **no defender AI — confirmed, but a small effect** (the baseline's
collapse was mostly under-credit meeting AI-lifted feasibility); **a blocked SL5 —
confirmed** for the single-stage served approach, partial-only vectors on every
binding stage and erosion read without regard to what a control was built for.
**Refuted:** the residual floor (0.03 at OC5, never binding) and the structural
placeholders as such (p = 1.0 is RAND's Box 5.1; they bound only because their
counters were weak, and were fixed through counters, not by changing p).

### What changed

1. **Evidence-based baselines** (Part 9): six controls `deployed`, NET-04 partial from 2025.
2. **Defender AI** (Part 2): half the attacker's uplift won back on eleven AI-augmented blocks.
3. **Erosion relative to design tier** (Part 3): `DESIGN_TIER_RELIEF` 0.75.
4. **The served approach** (Part 1): extraction no longer skips the exit stage; V-X-5 is its exit, metered by AI-07 (strong) and SRV-01.
5. **31 vector-map changes** (Part 12): strong counters from controls the SL5 benchmark relies on, mostly the research-required ones.
6. **FUT blocks and the toggle retired; seven controls flagged `research_required`**, with longer lead times (Part 7).
7. **Stories rescheduled**: Proactive starts the research controls in 2024 ($4.0B); Reactive buys AI-07/AI-08 after the Feb 2026 distillation disclosure ($1.95B). *(Superseded the same day: that all-at-once schedule is now the Crash Program, and Proactive was rewritten as a realistic plan; see "Follow-up: Proactive split".)*

### Before → after (SL value, served, default world)

| Posture | 2026 | 2028 | 2030 |
|---|---|---|---|
| 2026 baseline | 1.51 m → **2.31 m** | 0.84 → **1.72** | 0.75 → **1.60** |
| Do Nothing | 1.51 m → **2.33 m** | 0.85 → **1.73** | 0.76 → **1.62** |
| Budget-Constrained | 1.71 → **2.41 m** | 1.65 → **1.90** | 1.56 → **1.83** |
| Reactive CISO | 1.60 → **2.32 m** | 1.50 → **1.81** | 1.92 → **2.97** |
| Proactive Program | 2.51 m → **2.83** | 2.86 → **4.73 m** | 3.60 m → **5.00 m** |
| Full catalogue | 3.77 m → **5.00 m** | 3.65 m → **5.00 m** | 2.96 → **5.00 m** |
| Full catalogue, research controls not built | — | — | **3.94** |

m = marginal. "Before" for the full catalogue is with the future toggle off.

### Follow-up: Proactive split (28 Nov 2026)

The user challenged the result above: "even if we are proactive, we won't reach SL5 by
2030. Maybe we reach SL4. Only [a] proactive plus [might]." Checking showed the
recalibration had overshot **in the story, not the engine**:

- The "Proactive Program" above started all 49 programmes in 2024, including the
  research-gated controls (before the SL5 Standard existed), with government
  cooperation at 0.7. That is a crash programme, not a realistic proactive lab.
- The claim that it reached SL5 "only because the research started in 2024" was
  wrong: with its research moved to 2026 it still reached SL5 in 2029 (OC5 0.19–0.20),
  because at government cooperation 0.5–0.7 the research controls matter less than
  in the default world (0.2).
- The engine itself still meets its targets: the mature catalogue is SL5, the
  catalogue merely deployed (not yet matured) is SL4.8–4.9, and without the SL5 build
  (facility, TEMPEST, data diodes, protected cabling, research controls) it is SL3.8.

Fix (stories only, no engine constants changed):
- **Crash Program** (new) = the old schedule, "proactive plus": everything from 2024,
  government cooperation 0.9, organisational transformation 0.9. SL5 from 2029, only
  just. The same plan started in 2026 is SL4 in 2030 (asserted).
- **Proactive Program** (rewritten) = the same 49 programmes and $4B, sequenced as a
  realistic lab would: the SL3–SL4 programme in 2024–25, research-gated controls from
  2026.5 (after the SL5 Standard and RAND's SL3 report), the SCIF-grade facility and
  the rest of the SL5 build from 2027, government cooperation 0.5. SL3 in 2027.5, SL4
  in 2028.5, SL4 in 2030 with OC5 contested (0.27, physical); SL5 around 2032 if the
  model is run past the timeline.
- Considered and not adopted: a longer maturity time (half the build time instead of
  12 months) moved no story by more than 0.02; raising `DESIGN_TIER_RELIEF` to 1.0
  (proposed earlier for more SL5 margin) would push the wrong way and is withdrawn.

### Second review of the map (28 Nov 2026, D28) — where things stand now

The recalibration's 31 map changes went to an independent reviewer (the agent that wrote
them should not grade them). Verdicts: keep 9, downgrade 2, revert 19, other 1; on the
vector records: keep V-X-5, revert V-PHYS-5 (HW-04 is assumed, per RAND Box 5.1), and
pair V-ML-4 with the API exit only. Its finding: 14 of the 22 new strongs copied the
retired FUT blocks' credits onto ordinary controls, five reversed explicit corrections of
the approved review, and several credited one mechanism at two stages of a path. The
user chose to apply the review and ship the honest picture now (B2), then close the gaps
properly (B1). Applied in full, plus two mechanics (Part 12):

- `strong_needs_government` on PER-03 → V-HUM-1 and SC-08 → V-SUP-1, the two links RAND
  ties to the national security community (a PRP-grade programme with
  counter-intelligence support; suppliers vetted by the national security community).
- `exits_by_entry` on the served approach: extraction leaves only through the API,
  a serving-stack foothold only by network egress.

Result (default world, served, standard bar; tables in Part 11):

| Posture | 2026 | 2028 | 2030 |
|---|---|---|---|
| 2026 baseline | 2.31 m | 1.71 | 1.60 |
| Proactive | 2.70 | 3.70 m | **3.76** (OC4 contested, served) |
| Crash Program | 2.85 | 3.79 | **4.79 m** (OC5 contested, served) |
| Full catalogue, mature | 4.76 m | 3.99 | 3.94 |
| Same, full cooperation, not served | 5.00 m | 5.00 | 4.99 |
| Full catalogue without the research controls | 3.79 | 3.68 | 3.63 m |

**The four gaps.** SL5 means the OC5 campaign, the union of every approach, succeeds
less than 1 in 5, so each approach must be near 4%: a strong, top-tier counter at every
stage. With the full catalogue and full government help, four stages have none:

1. **Air-gap bridging** (V-NET-1, remote in and out): partials only since NET-05 went
   back to partial.
2. **Hardware penetration after an armed break-in** (V-PHYS-5): RAND scored it with
   tamper protection in place, so it is a residual (~0.44 at OC5).
3. **Weight-scale output through the API** (V-X-5, the served exit): partials only.
4. **The own model manipulating operators and using covert channels** (V-SELF-7,
   V-SELF-4): the AI-control research controls are partials.

These are RAND's and the SL5 Standard's open problems (serving at SL5, transfer out of
isolated networks, AI control). A global setting cannot close them honestly: even
`STRONG_MULTIPLIER` 0.2 with `DESIGN_TIER_RELIEF` 1.0 leaves the full catalogue at
SL4.86 with government help, and lifts Reactive from 2.96 to 3.55.


## Part 11 — Calibration

Generated from the code (`npm run calibrate`, i.e. `node scripts/run-ts.mjs
scripts/calibration.ts`), regenerated for the threat-first story order (D34, as amended after its review) on 6 Dec 2026. Cells
are campaign success against each tier; **bold** = held (below τ = 0.20). "Rogue AI, if
misaligned" is the rogue-AI meter's main readout at that year's AC band (outside the SL
since D32, so it never sets the level). SL is level + progress (the sliding decimal,
Part 6; truncated, so 4.999 reads 4 + 0.99). The default world is the app's own
(`DEFAULT_SLIDERS`: $1B budget, AI rising after 2030, builds three-quarters toward
slow), and stories play as the app plays them for a reader on the defaults: that world
with each story's own sliders over it, as `scripts.test.ts` and the captions read them.
(Until Dec 2026 stories here played at neutral cooperation and a $2B base, and the app
column at a $200M budget.) 2035 is new: after 2030 AI keeps rising (B5).

#### A. The app's default world (model served; the app's sliders; stories as the app plays them)

| Posture | Year | OC1 | OC2 | OC3 | OC4 | OC5 | SL | Limited by | Rogue AI, if misaligned |
|---|---|---|---|---|---|---|---|---|---|
| Undefended lab | 2026 | 0.39 | 0.81 | 1.00 | 1.00 | 1.00 | 0 + 0.58 | OC1 remote | 0.58 (AC2.4) |
|  | 2028 | 0.55 | 0.96 | 1.00 | 1.00 | 1.00 | 0 + 0.37 | OC1 remote | 0.90 (AC4.3) |
|  | 2030 | 0.61 | 0.98 | 1.00 | 1.00 | 1.00 | 0 + 0.30 | OC1 remote | 0.90 (AC5.0) |
|  | 2035 | 0.81 | 0.99 | 1.00 | 1.00 | 1.00 | 0 + 0.13 | OC1 remote | 0.90 (AC5.0) |
| 2026 baseline | 2026 | **0.06** | **0.19** | 0.60 | 0.66 | 0.83 | 2 + 0.24 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.09** | 0.33 | 0.62 | 0.70 | 0.84 | 1 + 0.69 | OC2 served | 0.69 (AC4.3) |
|  | 2030 | **0.11** | 0.39 | 0.64 | 0.72 | 0.85 | 1 + 0.58 | OC2 remote | 0.70 (AC5.0) |
|  | 2035 | **0.19** | 0.45 | 0.67 | 0.75 | 0.86 | 1 + 0.10 (marginal) | OC2 remote | 0.70 (AC5.0) |
| Do Nothing | 2026 | **0.06** | **0.19** | 0.60 | 0.66 | 0.83 | 2 + 0.24 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.09** | 0.33 | 0.62 | 0.70 | 0.84 | 1 + 0.69 | OC2 served | 0.69 (AC4.3) |
|  | 2030 | **0.11** | 0.39 | 0.64 | 0.72 | 0.85 | 1 + 0.58 | OC2 remote | 0.70 (AC5.0) |
|  | 2035 | **0.19** | 0.45 | 0.67 | 0.75 | 0.86 | 1 + 0.10 (marginal) | OC2 remote | 0.70 (AC5.0) |
| Budget-Constrained | 2026 | **0.06** | **0.19** | 0.60 | 0.66 | 0.83 | 2 + 0.26 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.06** | 0.24 | 0.38 | 0.49 | 0.64 | 1 + 0.88 | OC2 served | 0.69 (AC4.3) |
|  | 2030 | **0.06** | 0.22 | 0.35 | 0.49 | 0.62 | 1 + 0.93 | OC2 served | 0.70 (AC5.0) |
|  | 2035 | **0.11** | 0.27 | 0.40 | 0.53 | 0.64 | 1 + 0.81 | OC2 capability_copy | 0.70 (AC5.0) |
| Reactive CISO | 2026 | **0.06** | **0.19** | 0.60 | 0.66 | 0.83 | 2 + 0.24 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.09** | 0.33 | 0.62 | 0.70 | 0.84 | 1 + 0.69 | OC2 served | 0.69 (AC4.3) |
|  | 2030 | **0.09** | 0.35 | 0.50 | 0.62 | 0.73 | 1 + 0.65 | OC2 served | 0.70 (AC5.0) |
|  | 2035 | **0.11** | 0.26 | 0.35 | 0.53 | 0.66 | 1 + 0.83 | OC2 served | 0.44 (AC5.0) |
| Proactive Program | 2026 | **0.06** | **0.18** | 0.58 | 0.64 | 0.82 | 2 + 0.33 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.05** | **0.20** | 0.37 | 0.51 | 0.67 | 2 + 0.00 (marginal) | OC3 capability_copy | 0.44 (AC4.3) |
|  | 2030 | **0.03** | **0.15** | 0.24 | 0.38 | 0.50 | 2 + 0.89 | OC3 capability_copy | 0.41 (AC5.0) |
|  | 2035 | **0.02** | **0.08** | **0.13** | 0.26 | 0.34 | 3 + 0.83 | OC4 supply_chain | 0.35 (AC5.0) |
| Crash Program | 2026 | **0.06** | **0.17** | 0.56 | 0.63 | 0.81 | 2 + 0.35 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.03** | **0.14** | 0.27 | 0.42 | 0.55 | 2 + 0.80 | OC3 capability_copy | 0.41 (AC4.3) |
|  | 2030 | **0.02** | **0.11** | **0.19** | 0.30 | 0.39 | 3 + 0.15 (marginal) | OC4 capability_copy | 0.37 (AC5.0) |
|  | 2035 | **0.01** | **0.06** | **0.08** | **0.15** | 0.21 | 4 + 0.90 (marginal) | OC5 capability_copy | 0.33 (AC5.0) |
| Full catalogue | 2026 | **0.01** | **0.03** | **0.11** | **0.14** | 0.25 | 4 + 0.86 | OC5 capability_copy | 0.13 (AC2.4) |
|  | 2028 | **0.01** | **0.05** | **0.12** | **0.17** | 0.27 | 4 + 0.54 (marginal) | OC5 capability_copy | 0.28 (AC4.3) |
|  | 2030 | **0.01** | **0.06** | **0.12** | **0.18** | 0.27 | 4 + 0.29 (marginal) | OC5 capability_copy | 0.35 (AC5.0) |
|  | 2035 | **0.02** | **0.08** | **0.13** | 0.21 | 0.29 | 3 + 0.95 | OC4 capability_copy | 0.35 (AC5.0) |
| Full catalogue, research controls not built | 2026 | **0.02** | **0.05** | 0.20 | 0.26 | 0.41 | 2 + 0.99 | OC3 capability_copy | 0.14 (AC2.4) |
|  | 2028 | **0.02** | **0.10** | 0.21 | 0.31 | 0.42 | 2 + 0.96 | OC3 capability_copy | 0.28 (AC4.3) |
|  | 2030 | **0.02** | **0.12** | 0.21 | 0.33 | 0.43 | 2 + 0.95 | OC3 capability_copy | 0.38 (AC5.0) |
|  | 2035 | **0.03** | **0.16** | 0.23 | 0.37 | 0.44 | 2 + 0.81 (marginal) | OC3 capability_copy | 0.38 (AC5.0) |

#### B. The app's default world, model not served

| Posture | Year | OC1 | OC2 | OC3 | OC4 | OC5 | SL | Limited by | Rogue AI, if misaligned |
|---|---|---|---|---|---|---|---|---|---|
| Undefended lab | 2026 | 0.28 | 0.69 | 0.99 | 1.00 | 1.00 | 0 + 0.80 | OC1 remote | 0.58 (AC2.4) |
|  | 2028 | 0.41 | 0.90 | 0.99 | 1.00 | 1.00 | 0 + 0.55 | OC1 remote | 0.90 (AC4.3) |
|  | 2030 | 0.47 | 0.95 | 0.99 | 1.00 | 1.00 | 0 + 0.46 | OC1 remote | 0.90 (AC5.0) |
|  | 2035 | 0.68 | 0.97 | 0.99 | 1.00 | 1.00 | 0 + 0.23 | OC1 remote | 0.90 (AC5.0) |
| 2026 baseline | 2026 | **0.05** | **0.14** | 0.58 | 0.64 | 0.82 | 2 + 0.33 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.06** | 0.27 | 0.60 | 0.68 | 0.84 | 1 + 0.81 | OC2 remote | 0.69 (AC4.3) |
|  | 2030 | **0.07** | 0.32 | 0.61 | 0.70 | 0.84 | 1 + 0.69 | OC2 remote | 0.70 (AC5.0) |
|  | 2035 | **0.13** | 0.39 | 0.64 | 0.73 | 0.85 | 1 + 0.59 | OC2 remote | 0.70 (AC5.0) |
| Do Nothing | 2026 | **0.05** | **0.14** | 0.58 | 0.64 | 0.82 | 2 + 0.33 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.06** | 0.27 | 0.60 | 0.68 | 0.84 | 1 + 0.81 | OC2 remote | 0.69 (AC4.3) |
|  | 2030 | **0.07** | 0.32 | 0.61 | 0.70 | 0.84 | 1 + 0.69 | OC2 remote | 0.70 (AC5.0) |
|  | 2035 | **0.13** | 0.39 | 0.64 | 0.73 | 0.85 | 1 + 0.59 | OC2 remote | 0.70 (AC5.0) |
| Budget-Constrained | 2026 | **0.05** | **0.14** | 0.58 | 0.64 | 0.82 | 2 + 0.33 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.04** | **0.17** | 0.32 | 0.45 | 0.60 | 2 + 0.51 (marginal) | OC3 remote | 0.69 (AC4.3) |
|  | 2030 | **0.04** | **0.17** | 0.30 | 0.46 | 0.60 | 2 + 0.65 (marginal) | OC3 remote | 0.70 (AC5.0) |
|  | 2035 | **0.07** | **0.20** | 0.36 | 0.49 | 0.61 | 2 + 0.03 (marginal) | OC3 remote | 0.70 (AC5.0) |
| Reactive CISO | 2026 | **0.05** | **0.14** | 0.58 | 0.64 | 0.82 | 2 + 0.33 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.06** | 0.27 | 0.60 | 0.68 | 0.84 | 1 + 0.81 | OC2 remote | 0.69 (AC4.3) |
|  | 2030 | **0.05** | 0.26 | 0.46 | 0.59 | 0.71 | 1 + 0.83 | OC2 remote | 0.70 (AC5.0) |
|  | 2035 | **0.05** | **0.13** | 0.25 | 0.43 | 0.61 | 2 + 0.87 | OC3 supply_chain | 0.44 (AC5.0) |
| Proactive Program | 2026 | **0.05** | **0.14** | 0.56 | 0.63 | 0.81 | 2 + 0.35 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.02** | **0.10** | 0.25 | 0.38 | 0.60 | 2 + 0.86 | OC3 physical | 0.45 (AC4.3) |
|  | 2030 | **0.02** | **0.07** | **0.12** | 0.24 | 0.37 | 3 + 0.89 | OC4 supply_chain | 0.41 (AC5.0) |
|  | 2035 | **0.01** | **0.05** | **0.11** | 0.23 | 0.31 | 3 + 0.91 | OC4 supply_chain | 0.35 (AC5.0) |
| Crash Program | 2026 | **0.05** | **0.13** | 0.54 | 0.61 | 0.80 | 2 + 0.38 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.01** | **0.05** | **0.10** | **0.16** | 0.25 | 4 + 0.71 (marginal) | OC5 physical | 0.41 (AC4.3) |
|  | 2030 | **0.01** | **0.02** | **0.04** | **0.08** | **0.13** | 5 + 1.00 | — | 0.36 (AC5.0) |
|  | 2035 | **0.01** | **0.02** | **0.04** | **0.07** | **0.11** | 5 + 1.00 | — | 0.33 (AC5.0) |
| Full catalogue | 2026 | **0.01** | **0.02** | **0.08** | **0.11** | 0.20 | 4 + 0.99 | OC5 physical | 0.13 (AC2.4) |
|  | 2028 | **0.01** | **0.03** | **0.09** | **0.13** | 0.21 | 4 + 0.96 | OC5 physical | 0.28 (AC4.3) |
|  | 2030 | **0.01** | **0.04** | **0.09** | **0.13** | 0.22 | 4 + 0.95 | OC5 physical | 0.35 (AC5.0) |
|  | 2035 | **0.02** | **0.05** | **0.10** | **0.15** | 0.23 | 4 + 0.92 | OC5 physical | 0.35 (AC5.0) |
| Full catalogue, research controls not built | 2026 | **0.01** | **0.02** | **0.08** | **0.11** | 0.21 | 4 + 0.97 | OC5 physical | 0.14 (AC2.4) |
|  | 2028 | **0.01** | **0.03** | **0.09** | **0.13** | 0.22 | 4 + 0.94 | OC5 physical | 0.28 (AC4.3) |
|  | 2030 | **0.01** | **0.04** | **0.09** | **0.14** | 0.22 | 4 + 0.93 | OC5 physical | 0.38 (AC5.0) |
|  | 2035 | **0.02** | **0.05** | **0.10** | **0.15** | 0.23 | 4 + 0.90 | OC5 physical | 0.38 (AC5.0) |

#### C. Favourable world (model not served; full government, vendor and organisational cooperation; stories keep their own overrides)

| Posture | Year | OC1 | OC2 | OC3 | OC4 | OC5 | SL | Limited by | Rogue AI, if misaligned |
|---|---|---|---|---|---|---|---|---|---|
| Undefended lab | 2026 | 0.28 | 0.69 | 0.99 | 1.00 | 1.00 | 0 + 0.80 | OC1 remote | 0.58 (AC2.4) |
|  | 2028 | 0.41 | 0.90 | 0.99 | 1.00 | 1.00 | 0 + 0.55 | OC1 remote | 0.90 (AC4.3) |
|  | 2030 | 0.47 | 0.95 | 0.99 | 1.00 | 1.00 | 0 + 0.46 | OC1 remote | 0.90 (AC5.0) |
|  | 2035 | 0.68 | 0.97 | 0.99 | 1.00 | 1.00 | 0 + 0.23 | OC1 remote | 0.90 (AC5.0) |
| 2026 baseline | 2026 | **0.05** | **0.13** | 0.53 | 0.60 | 0.79 | 2 + 0.39 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.05** | 0.24 | 0.55 | 0.64 | 0.80 | 1 + 0.87 | OC2 remote | 0.67 (AC4.3) |
|  | 2030 | **0.06** | 0.29 | 0.56 | 0.66 | 0.81 | 1 + 0.75 | OC2 remote | 0.68 (AC5.0) |
|  | 2035 | **0.12** | 0.35 | 0.60 | 0.70 | 0.82 | 1 + 0.64 | OC2 remote | 0.68 (AC5.0) |
| Do Nothing | 2026 | **0.05** | **0.13** | 0.53 | 0.60 | 0.79 | 2 + 0.39 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.05** | 0.24 | 0.55 | 0.64 | 0.80 | 1 + 0.87 | OC2 remote | 0.67 (AC4.3) |
|  | 2030 | **0.06** | 0.29 | 0.56 | 0.66 | 0.81 | 1 + 0.75 | OC2 remote | 0.68 (AC5.0) |
|  | 2035 | **0.12** | 0.35 | 0.60 | 0.70 | 0.82 | 1 + 0.64 | OC2 remote | 0.68 (AC5.0) |
| Budget-Constrained | 2026 | **0.05** | **0.13** | 0.55 | 0.61 | 0.80 | 2 + 0.37 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.03** | **0.15** | 0.28 | 0.40 | 0.49 | 2 + 0.78 (marginal) | OC3 remote | 0.68 (AC4.3) |
|  | 2030 | **0.04** | **0.14** | 0.27 | 0.42 | 0.49 | 2 + 0.82 | OC3 remote | 0.69 (AC5.0) |
|  | 2035 | **0.06** | **0.17** | 0.32 | 0.44 | 0.51 | 2 + 0.64 (marginal) | OC3 remote | 0.69 (AC5.0) |
| Reactive CISO | 2026 | **0.05** | **0.13** | 0.55 | 0.61 | 0.80 | 2 + 0.37 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.06** | 0.25 | 0.57 | 0.65 | 0.81 | 1 + 0.85 | OC2 remote | 0.68 (AC4.3) |
|  | 2030 | **0.05** | 0.24 | 0.41 | 0.55 | 0.66 | 1 + 0.89 | OC2 remote | 0.69 (AC5.0) |
|  | 2035 | **0.04** | **0.11** | 0.22 | 0.40 | 0.57 | 2 + 0.95 | OC3 supply_chain | 0.42 (AC5.0) |
| Proactive Program | 2026 | **0.05** | **0.14** | 0.56 | 0.63 | 0.81 | 2 + 0.35 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.02** | **0.10** | 0.25 | 0.38 | 0.60 | 2 + 0.86 | OC3 physical | 0.45 (AC4.3) |
|  | 2030 | **0.02** | **0.07** | **0.12** | 0.24 | 0.37 | 3 + 0.89 | OC4 supply_chain | 0.41 (AC5.0) |
|  | 2035 | **0.01** | **0.05** | **0.11** | 0.23 | 0.31 | 3 + 0.91 | OC4 supply_chain | 0.35 (AC5.0) |
| Crash Program | 2026 | **0.05** | **0.13** | 0.54 | 0.61 | 0.80 | 2 + 0.38 | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.01** | **0.05** | **0.10** | **0.16** | 0.25 | 4 + 0.71 (marginal) | OC5 physical | 0.41 (AC4.3) |
|  | 2030 | **0.01** | **0.02** | **0.04** | **0.08** | **0.13** | 5 + 1.00 | — | 0.36 (AC5.0) |
|  | 2035 | **0.01** | **0.02** | **0.04** | **0.07** | **0.11** | 5 + 1.00 | — | 0.33 (AC5.0) |
| Full catalogue | 2026 | **0.00** | **0.01** | **0.02** | **0.04** | **0.09** | 5 + 1.00 | — | 0.13 (AC2.4) |
|  | 2028 | **0.01** | **0.01** | **0.02** | **0.05** | **0.09** | 5 + 1.00 | — | 0.27 (AC4.3) |
|  | 2030 | **0.01** | **0.02** | **0.03** | **0.05** | **0.10** | 5 + 1.00 | — | 0.33 (AC5.0) |
|  | 2035 | **0.01** | **0.02** | **0.03** | **0.06** | **0.10** | 5 + 1.00 | — | 0.33 (AC5.0) |
| Full catalogue, research controls not built | 2026 | **0.00** | **0.01** | **0.02** | **0.04** | **0.09** | 5 + 1.00 | — | 0.13 (AC2.4) |
|  | 2028 | **0.01** | **0.01** | **0.02** | **0.05** | **0.10** | 5 + 1.00 | — | 0.27 (AC4.3) |
|  | 2030 | **0.01** | **0.02** | **0.03** | **0.05** | **0.10** | 5 + 1.00 | — | 0.35 (AC5.0) |
|  | 2035 | **0.01** | **0.02** | **0.03** | **0.06** | **0.10** | 5 + 1.00 | — | 0.35 (AC5.0) |

#### D. Favourable world, model served (on the public API: distillation is an approach)

| Posture | Year | OC1 | OC2 | OC3 | OC4 | OC5 | SL | Limited by | Rogue AI, if misaligned |
|---|---|---|---|---|---|---|---|---|---|
| Undefended lab | 2026 | 0.39 | 0.81 | 1.00 | 1.00 | 1.00 | 0 + 0.58 | OC1 remote | 0.58 (AC2.4) |
|  | 2028 | 0.55 | 0.96 | 1.00 | 1.00 | 1.00 | 0 + 0.37 | OC1 remote | 0.90 (AC4.3) |
|  | 2030 | 0.61 | 0.98 | 1.00 | 1.00 | 1.00 | 0 + 0.30 | OC1 remote | 0.90 (AC5.0) |
|  | 2035 | 0.81 | 0.99 | 1.00 | 1.00 | 1.00 | 0 + 0.13 | OC1 remote | 0.90 (AC5.0) |
| 2026 baseline | 2026 | **0.06** | **0.17** | 0.55 | 0.62 | 0.80 | 2 + 0.36 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.08** | 0.30 | 0.58 | 0.67 | 0.82 | 1 + 0.74 | OC2 served | 0.67 (AC4.3) |
|  | 2030 | **0.10** | 0.36 | 0.59 | 0.69 | 0.82 | 1 + 0.63 | OC2 remote | 0.68 (AC5.0) |
|  | 2035 | **0.18** | 0.42 | 0.63 | 0.72 | 0.84 | 1 + 0.45 (marginal) | OC2 remote | 0.68 (AC5.0) |
| Do Nothing | 2026 | **0.06** | **0.17** | 0.55 | 0.62 | 0.80 | 2 + 0.36 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.08** | 0.30 | 0.58 | 0.67 | 0.82 | 1 + 0.74 | OC2 served | 0.67 (AC4.3) |
|  | 2030 | **0.10** | 0.36 | 0.59 | 0.69 | 0.82 | 1 + 0.63 | OC2 remote | 0.68 (AC5.0) |
|  | 2035 | **0.18** | 0.42 | 0.63 | 0.72 | 0.84 | 1 + 0.45 (marginal) | OC2 remote | 0.68 (AC5.0) |
| Budget-Constrained | 2026 | **0.06** | **0.18** | 0.57 | 0.63 | 0.81 | 2 + 0.35 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.06** | 0.23 | 0.36 | 0.48 | 0.60 | 1 + 0.91 | OC2 served | 0.68 (AC4.3) |
|  | 2030 | **0.06** | 0.20 | 0.33 | 0.47 | 0.55 | 1 + 0.99 | OC2 served | 0.69 (AC5.0) |
|  | 2035 | **0.10** | 0.25 | 0.38 | 0.51 | 0.57 | 1 + 0.85 | OC2 capability_copy | 0.69 (AC5.0) |
| Reactive CISO | 2026 | **0.06** | **0.18** | 0.57 | 0.63 | 0.81 | 2 + 0.34 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.08** | 0.32 | 0.59 | 0.67 | 0.83 | 1 + 0.71 | OC2 served | 0.68 (AC4.3) |
|  | 2030 | **0.09** | 0.34 | 0.46 | 0.60 | 0.71 | 1 + 0.67 | OC2 served | 0.69 (AC5.0) |
|  | 2035 | **0.10** | 0.25 | 0.34 | 0.52 | 0.64 | 1 + 0.85 | OC2 served | 0.42 (AC5.0) |
| Proactive Program | 2026 | **0.06** | **0.18** | 0.58 | 0.64 | 0.82 | 2 + 0.33 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.05** | **0.20** | 0.37 | 0.51 | 0.67 | 2 + 0.00 (marginal) | OC3 capability_copy | 0.44 (AC4.3) |
|  | 2030 | **0.03** | **0.15** | 0.24 | 0.38 | 0.50 | 2 + 0.89 | OC3 capability_copy | 0.41 (AC5.0) |
|  | 2035 | **0.02** | **0.08** | **0.13** | 0.26 | 0.34 | 3 + 0.83 | OC4 supply_chain | 0.35 (AC5.0) |
| Crash Program | 2026 | **0.06** | **0.17** | 0.56 | 0.63 | 0.81 | 2 + 0.35 (marginal) | OC3 insider | 0.42 (AC2.4) |
|  | 2028 | **0.03** | **0.14** | 0.27 | 0.42 | 0.55 | 2 + 0.80 | OC3 capability_copy | 0.41 (AC4.3) |
|  | 2030 | **0.02** | **0.11** | **0.19** | 0.30 | 0.39 | 3 + 0.15 (marginal) | OC4 capability_copy | 0.37 (AC5.0) |
|  | 2035 | **0.01** | **0.06** | **0.08** | **0.15** | 0.21 | 4 + 0.90 (marginal) | OC5 capability_copy | 0.33 (AC5.0) |
| Full catalogue | 2026 | **0.01** | **0.02** | **0.07** | **0.09** | **0.18** | 5 + 1.00 (marginal) | — | 0.13 (AC2.4) |
|  | 2028 | **0.01** | **0.03** | **0.07** | **0.11** | **0.19** | 5 + 1.00 (marginal) | — | 0.27 (AC4.3) |
|  | 2030 | **0.01** | **0.04** | **0.07** | **0.12** | **0.19** | 5 + 1.00 (marginal) | — | 0.33 (AC5.0) |
|  | 2035 | **0.01** | **0.05** | **0.07** | **0.14** | **0.20** | 5 + 1.00 (marginal) | — | 0.33 (AC5.0) |
| Full catalogue, research controls not built | 2026 | **0.01** | **0.05** | **0.18** | 0.23 | 0.37 | 3 + 0.44 (marginal) | OC4 capability_copy | 0.13 (AC2.4) |
|  | 2028 | **0.02** | **0.09** | **0.18** | 0.27 | 0.38 | 3 + 0.35 (marginal) | OC4 capability_copy | 0.27 (AC4.3) |
|  | 2030 | **0.02** | **0.10** | **0.18** | 0.29 | 0.38 | 3 + 0.28 (marginal) | OC4 capability_copy | 0.35 (AC5.0) |
|  | 2035 | **0.02** | **0.14** | **0.20** | 0.32 | 0.39 | 3 + 0.08 (marginal) | OC4 capability_copy | 0.35 (AC5.0) |

Stories at 2030 (SL value, served): Do Nothing 1.59 · Budget-Constrained 1.93 · Reactive CISO 1.65 · Proactive Program 2.90 · Crash Program 3.15

Stories at 2035 (SL value, served): Do Nothing 1.10 · Budget-Constrained 1.81 · Reactive CISO 1.84 · Proactive Program 3.84 · Crash Program 4.90

### Targets (asserted in `tests/engine/calibration.test.ts` and `scripts.test.ts`)

| Target | Result |
|---|---|
| Undefended: OC1 held (SL1, with a 1 read as 0.02), OC2 not | Holds with no AI and the model not served (2024). Serving the model or 2026's AI drops it to SL0. |
| Today's 2026 baseline: SL2, OC3 between 0.35 and 0.65 via the insider | SL2 (served only just: OC2 0.19; not served 0.14); OC3 0.58–0.60, insider |
| Held fixed: declines, never below SL1 | 2.24 → 1.58 (2030) → 1.10 (2035, only just: AI keeps rising) |
| Full catalogue: SL4 in today's world, never SL5; on the public API distillation limits it | served 4.86 → 4.29 m (2030) → 3.95 (2035), OC5 (in 2035 OC4) through distillation; not served 4.99 → 4.95, OC5 through physical intrusion (OC5 0.201 in 2026, a hair over the bar) |
| SL5 only in the favourable world; on the public API only with distillation-resistant serving | not served 5.00; served 5.00 m (OC5 0.18–0.20); without SRV-03, below SL5 |
| The research controls decide the level on the public API, barely off it | without them, served: 2.99 → 2.95 (default), 3.44 → 3.28 (favourable); not served: within 0.03, and 5.00 in the favourable world |
| Raising `gov_cooperation` never lowers the level; exactly four links are `strong_needs_government` | asserted: PER-03 → V-HUM-1, SC-08 → V-SUP-1, PHY-11 → V-PHYS-6, PHY-12 → V-X-6 |
| Stories at 2035: Do Nothing < Budget < Reactive < Proactive < Crash | 1.10 < 1.81 < 1.84 < 3.84 < 4.90 |
| Stories at 2030: Do Nothing last, the two programmes ahead, the Crash Program first, Reactive behind Budget-Constrained | 1.59; 1.93; 1.65; 2.90; 3.15 |
| Do Nothing: SL2 in 2026, lower by 2030, never below SL1 | 2.24 → 1.59 → 1.10 |
| Proactive ($4B): what its budget leaves out keeps it from SL4 | SL3 from Oct 2032, 3.84 in 2035; with the budget lifted, SL4 by 2034 |
| Crash Program: the two programmes' order; neither reaches SL5 on the public API | SL3 from Sep 2029, SL4 from Apr 2033, 4.90 m in 2035; off the API from 2028, SL5 from mid-2029 (Apr 2029) |
| Curves: at most a point of OC4 campaign lost in any year (after 2030 AI keeps rising, B5; before it the threat-first order can be working on a lower tier); with AI flat, none in a year that starts after 2030 and at most 0.002 in one that spans it | asserted (largest yearly loss: 0.0085 after 2030; 0.0059 before it, Proactive's year to Dec 2027; with AI flat, 0.0003 in a year spanning 2030) |
| Defender AI modest: no effect before AI; never more than a quarter off any tier | asserted |
| Monotone in blocks, tier and year; deterministic; no NaN | Property tests (`monotonicity.test.ts`) |

### What the numbers say

1. **An undefended lab barely holds OC1, and only without serving and AI.**
2. **Today's typical lab is SL2, only just, and OC3 is where it fails**, mostly through an
   insider (the case ASL-3 scopes out). Held fixed, it slips to SL1 within months as AI
   lifts the attackers, first through the served model, then remote intrusion. With AI
   rising after 2030 it is only just SL1 by 2035.
3. **On the public API, distillation decides the top of the scale.** Once the rest of the
   catalogue is built, it is the easiest way in from OC2 or OC3 up. Distillation-resistant
   serving (SRV-03, research, strong by the user's assumption) is what holds it, and it
   lands late: 2032–33 in the stories. Without the research controls the full catalogue is
   SL2 on the public API.
4. **The mature catalogue is SL4 in today's world**, served or not. SL5 needs the
   favourable world: off the public API with room to spare, on it only just and only with
   SRV-03.
5. **The budget binds Proactive before any mechanism does.** At $4B it leaves out
   eighteen controls (confidential computing among them) and ends at SL3; with the money
   for everything, the same plan holds SL4 from 2034. The Crash Program holds SL4 from
   2033 on the public API; off it from 2028 it holds SL5 from mid-2029. Starting
   threat-first (D34) moves the early years, not the end: on the public API Proactive
   holds SL2 from May 2028 instead of May 2030 and the Crash Program SL3 from Sep 2029
   instead of Mar 2031; 2035 is the same, as the same controls are bought.
6. **Without a full programme, stories stay at SL1 from 2026** (Reactive, Budget-Constrained,
   Do Nothing), held there by the served model, later remote intrusion or distillation. Off
   the public API, Reactive and Budget-Constrained reach SL2.
7. **A misaligned own model gets through more often each year** (the rogue-AI meter, if
   misaligned: 0.13 in 2026 → 0.35 in 2030 against the full catalogue, default world).
   Every defense holds it in 2026 and no longer by 2030; the rogue internal deployment
   (V-SELF-6) is the step nothing stacks low enough. Outside the SL since D32, so it costs
   no level.

---

## Part 12 — Where the engine departs from the reviewed probe

`tests/engine/probe-fixture.test.ts` runs the engine in the probe's conditions (a 1
read as 0.05, no AI, no detection, no floor, every block absent or fully effective,
and the two Nov 2026 rules — design-tier relief and defender AI — switched off) on
**the vector map the probe ran on**, frozen in `tests/engine/fixtures/approved-map.json`
(vectors, approaches, and each block's defense type and counters as reviewed), and
compares against the probe's own output (`tests/engine/fixtures/probe-results.json`).
It pins the engine's rules, not today's data:

| Row | Agreement |
|---|---|
| Full proposed catalogue, no erosion (both serving settings) | exact (1e-6), campaign OC1–5 and own model AC1–5 |
| Undefended | exact except OC5 (departure 1) |
| Every vector strongly countered (×0.3) | exact |
| Full proposed catalogue, eroded | campaign: engine ≤ probe, within 0.015 (departure 2), binding paths at OC4/OC5 identical; own model AC1–5: exact |
| Sensitivity of OC1/OC2 to the reading of a RAND 1 | exact (to the probe's 3 decimals) |

1. **Residual vectors are always candidates** (Part 3). Undefended, V-PHYS-4 (RAND 5
   at OC5) now sets the physical approach at OC5 (0.9 instead of 0.7).
2. **Stacking order.** The probe put extra strong counters ahead of partials on the
   ladder. With fractional effectiveness that is not monotone (a barely-started strong
   counter took the 0.8 rung and pushed a mature partial down — the property test
   caught it), so the ladder is ordered by reach.
3. **Sabotage (V-SELF-5) left the AI-insider approach** for the integrity meter. It
   never bound the probe's AI insider, so those numbers are unchanged.
4. **App-only mechanics** layered on top, none of them in the probe: a 1 read as 0.02,
   block state and slider effects, the AI uplift, detection q, government relief, and
   (Nov 2026) design-tier relief and defender AI. (The engine's residual floor, also
   app-only, was deleted in D32; the probe never had one. The probe scored the own
   model at propensity 1, which is the rogue-AI meter's main readout since D32.)

### The recalibration's map changes (for review)

Against the approved map, 31 links changed and three vector records. Each new or
upgraded link carries its reason (`why`) and a `note` in the data. **These go to the
user for review**, as the original map did.

| Block | Vector | Was → now | Reason in one line |
|---|---|---|---|
| SRV-01 | V-ML-4 model extraction | — → strong | the serving interface returns tokens only and enforces query budgets (RAND's ML HSM) |
| SRV-01 | V-X-1 standing insider access | partial → strong | weights reached only through the interface; no person reads raw weights |
| SRV-01 | V-X-5 API output | — → partial | query budgets cap the total |
| AI-07 | V-ML-4 | strong → partial | its strong effect moved to the volume stage it meters |
| AI-07 | V-X-5 API output | — → strong | outbound volume limits and coordinated-account detection |
| AI-08 | V-ML-4 | — → partial | detects extraction query patterns |
| DET-01 | V-X-5 | — → partial | anomalous sustained query volume |
| KEY-01 | V-X-1 | partial → strong | keys released only to attested workloads, never to people |
| KEY-01 | V-ACS-4 secret material | partial → strong | key material in HSM-backed KMS, released on attestation |
| PER-03 | V-HUM-1 bribery | partial → strong | the insider-threat programme is the standing counter to a paid employee |
| PER-06 | V-HUM-5 approved access | partial → strong | releasing weights needs more than one authoriser |
| PER-02 | V-X-4 carry-out | partial → strong | nobody alone with media; paired exits |
| PER-02 | V-PHYS-4 PACS evasion | — → partial | an intruder alone in the red zone is out of place |
| PER-08 | V-SUP-3 vendors | partial → strong | no remote access, no out-of-facility maintenance |
| SC-08 | V-SUP-1 equipment | partial → strong | provenance and authenticity checks against interdiction |
| PHY-01 | V-PHYS-4 PACS evasion | — → strong | mechanical ICD 705 barriers the electronics don't control |
| PHY-01 | V-PHYS-6 armed break-in | partial → strong | forced-entry delay until the response force arrives |
| PHY-04 | V-PHYS-4 | partial → strong | ICD 705 IDS is independent of the systems spoofed |
| PHY-04 | V-PHYS-5 hardware penetration | — → partial | denies time on target |
| PHY-06 | V-PHYS-4 | — → partial | independent zone boundaries |
| HW-04 | V-X-2 hardware in hand | partial → strong | tamper response zeroises keys and plaintext |
| HW-04 | V-PHYS-5 | — → strong | FIPS 140-3 L4 at chip scale is beyond what RAND scored against |
| HW-05 | V-PHYS-5 | — → partial | tamper-evident enclosures |
| HW-06 | V-ML-2 ML supply chain | partial → strong | only signed code executes on accelerators |
| HW-06 | V-SELF-6 rogue workloads | partial → strong | no unsanctioned jobs run |
| NET-05 | V-NET-1 air-gap bridging | partial → strong | the only crossing is a one-way, inspected diode |
| NET-05 | V-X-3 bulk egress | partial → strong | a diode passes data inward only |
| END-01 | V-PHYS-2 planted devices | — → partial | device control and allowlisting |
| AI-10 | V-SELF-7 operator manipulation | partial → strong | trusted monitor plus human approval gate |
| AI-02 | V-SELF-4 covert channels | partial → strong | decorrelated review catches steganography |
| AI-02 | V-SELF-8 self-distilled data | partial → strong | decorrelated review of what leaves |

Vector records: **V-X-5** added (served exit); **V-ML-4** no longer skips the exit
stage; **V-PHYS-5** no longer assumes HW-04 (`residual_note` says why). Three blocks
moved column in the stage matrix as a result (AI-02 and AI-07 to *get out*, HW-04 to
*reach*; NET-05 stays at *get out* because it is now strong at both entry and exit).

### Second review of these changes (28 Nov 2026, D28)

An independent reviewer judged each change on mechanism against RAND RRA2849-1, the SL5
Standard and the approved review's own standard, not on what it does to the score
(full verdicts: `research/v2/link-review-2026-11.md`). All verdicts were applied. Two
links the review reverted to partial are strong again **only with a government
partnership** (`strong_needs_government`: the strong rung scales with
`gov_cooperation`; at none the link stacks exactly as a partial), because RAND's SL5
text ties their strong form to the national security community. The served approach
gained `exits_by_entry`: extraction (V-ML-4) leaves only through the API (V-X-5); a
serving-stack foothold (V-ML-3, V-ML-1) only by network egress (V-X-3). V-PHYS-5 assumes
HW-04 again.

| Block | Vector | After recalibration → now | Verdict | Reviewer's reason (first sentence) |
|---|---|---|---|---|
| SRV-01 | V-ML-4 | strong → **strong** | keep | A narrow interface that returns sampled tokens only (no logprobs, no logit bias) is the mechanism that defeats the known parameter-extraction attacks |
| SRV-01 | V-X-1 | strong → **strong** | keep | RAND's SL5 storage alternative B (weights only inside an ML-HSM, so that 'no individual or group of individuals can access the weights in any way other than limited and predetermined interactions') is the structural counter to standing human access |
| SRV-01 | V-X-5 | partial → **partial** | keep | Per-tenant budgets enforced in the interface below the software are a distinct enforcement layer from AI-07's limits, in the spirit of RAND's hardware-enforced output-rate limits, so a partial is fair |
| AI-07 | V-ML-4 | partial → **partial** | keep | Taking AI-07's volume effect off the entry step is right |
| AI-07 | V-X-5 | strong → **partial** | downgrade | AI-07's own current_state says fingerprinting and coordinated-account detection 'detect rather than prevent', and per-account limits fall to account farms (about 24,000 accounts in the case it cites) |
| AI-08 | V-ML-4 | partial → **removed** | revert | The catalogue gives detection of systematic probing and extraction attempts to AI-07, which absorbed AI-03's probing detection; AI-08 took the adversarial-input half |
| DET-01 | V-X-5 | partial → **partial** | keep | This matches DET-01's approved partial on bulk network egress (V-X-3) |
| KEY-01 | V-X-1 | strong → **partial** | revert | Attestation proves which code receives the key, not what that code outputs |
| KEY-01 | V-ACS-4 | strong → **partial** | revert | RAND's vector is stealing secrets that may 'not belong to the victim': CA roots and Windows, Intel or Cisco signing keys (Comodo, DigiNotar, Flame) |
| PER-03 | V-HUM-1 | strong → **strong with government, else partial** | revert | Behavioural monitoring detects; it does not stop an employee being paid or persuaded |
| PER-06 | V-HUM-5 | strong → **partial** | revert | V-HUM-5 is access approved by leadership, the authority that appoints the authorisers and sets the release policy, and dual authorisation assumes that authority is honest |
| PER-02 | V-X-4 | strong → **partial** | revert | RAND SL5 'supervised access for everyone' supports TPI, but the standing barrier to carry-out is keeping media out and screening exits, which is PHY-08 (already strong) |
| PER-02 | V-PHYS-4 | partial → **partial** | keep | Under SL5 supervised access, a lone person in the red zone stands out, a non-digital check that survives spoofed badges |
| PER-08 | V-SUP-3 | strong → **partial** | revert | RAND's vector covers vendors with standing access to data and systems (GitHub, security tools, MSSPs, IBM staff configuring servers), and its examples are an on-site mechanic at Natanz and a subcontractor credential at OPM |
| SC-08 | V-SUP-1 | strong → **strong with government, else partial** | revert | V-SUP-1 is mostly software and services (OSes, CI/CD, Slack, SolarWinds, stolen Microsoft signing keys, HVAC), and RAND says 'the attack surface remains immense' |
| PHY-01 | V-PHYS-4 | strong → **partial** | downgrade | ICD 705's mechanical, GSA-approved locks do resist PACS spoofing while the space is closed, which earns a partial |
| PHY-01 | V-PHYS-6 | strong → **partial** | revert | Delay protects only if a response arrives within it |
| PHY-04 | V-PHYS-4 | strong → **partial** | revert | RAND defines this vector as compromising the digital systems physical security relies on, 'cameras, alert systems, digital locks', and an ICD 705 IDS is an alert system, so it sits inside the attack surface rather than apart from it |
| PHY-04 | V-PHYS-5 | partial → **removed** | revert | On the physical path PHY-04 is already credited at entry (V-PHYS-1, V-PHYS-4, V-PHYS-6) |
| PHY-06 | V-PHYS-4 | partial → **partial** | keep | A second, separately controlled boundary is fair defence in depth against PACS evasion |
| HW-04 | V-X-2 | strong → **strong** | keep | Chip-level tamper response is the control built for reading plaintext weights from accelerator memory in hand (KEY-01 covers disks), and RAND's SL5 asks for a FIPS 140-3 L4 enclosure around the TEE |
| HW-04 | V-PHYS-5 | strong → **removed** | revert | Box 5.1 uses this very vector as its example of one scored as if the defense exists: RAND scored penetrating HSMs, smartcards and secure cryptoprocessors at 3 for OC5 ('difficult but possible') |
| HW-05 | V-PHYS-5 | partial → **partial, probabilistic** | other | Rack-scale tamper evidence records the access that probing needs, a fair partial alongside the approved V-X-2 link |
| HW-06 | V-ML-2 | strong → **partial** | revert | Signing proves a binary came through the lab's pipeline, not that it is benign: a poisoned upstream dependency gets built and signed in the normal way, and HW-06's own V-CODE-1 note says signing 'stops payload loading, not exploitation of signed code' |
| HW-06 | V-SELF-6 | strong → **partial** | revert | A rogue job can run the lab's own signed training or inference binaries; whether a job is sanctioned is a question for whoever signs or approves workloads, and at scale that is the automated pipeline the AI agent already uses |
| NET-05 | V-NET-1 | strong → **partial** | revert | RAND's vector bridges air gaps through USB media, manipulated insiders and induced emergency links, and cites about 300 unintended communication events a year on classified networks; a diode touches none of those paths |
| NET-05 | V-X-3 | strong → **partial** | revert | Weight enclaves have permitted outbound flows (inference responses, results), and the SL5 Standard bounds them with physical bandwidth limits (NET-04, already a strong hard stop), not with the diode |
| END-01 | V-PHYS-2 | partial → **partial** | keep | Device control and binary allowlisting do stop USB-borne payloads and unknown HID devices from running |
| AI-10 | V-SELF-7 | strong → **partial** | revert | V-SELF-7 targets the humans in the loop, so the human approval gate is the thing being persuaded, and a weaker trusted monitor judging persuasion by a stronger model is a problem AI control has not solved (AI-10 is research-required and validated only in evaluations) |
| AI-02 | V-SELF-4 | strong → **partial** | revert | Decorrelated review reads outputs and actions, so at best it sees steganography in text; the timing, resource-usage and EM channels that V-SELF-4 also covers never pass through it |
| AI-02 | V-SELF-8 | strong → **partial** | revert | Self-distilled data looks like ordinary high-quality output and leaves through permitted channels |


### The gap review (28 Nov 2026, D29)

After D28 four attack steps had no top-tier counter. An author agent mapped RAND's SL5
measures and the SL5 Standard onto them, and a second agent reviewed the proposals
(`research/v2/gap-review-2026-11/`). Applied with the reviewer's amendments:

- **NET-08 Isolated-Network Data Transfer Regime** (new): RAND SL5's storage
  alternative A, rare multi-person-approved transfers on small encrypted media under 50 GB
  a month across all channels, and no outside device even in an outage. It is strong on
  the air-gap exit, credited for the volume budget and the metered writer only, not for
  the approvals that collusion defeats. Its companions are PHY-08, NET-04 and PHY-02, and
  its organisational readiness is the catalogue's lowest. The user's note: "very strong,
  but not necessarily plausible".
- **V-NET-1 split** into an entry record (V-NET-1) and an exit record (V-NET-1X,
  `split_from`), with identical RAND fields, so a direction-specific control can be
  credited. The split alone changes no number, and the integrity test still counts 38
  RAND vectors.
- **PHY-09 Side-Channel Suppression** (new): LED masking, acoustic and power noise, and
  display-cable shielding. Partial links only; it degrades covert channels but does not
  close them.
- **The double count fixed:** KEY-01 and HW-04 no longer counter the armed break-in
  (V-PHYS-6). Encryption and zeroisation act at reach, where they are strong.
- **Notes only, with the review's reasoning,** on the three steps nothing closes at
  OC5 by the sources' own account: hardware penetration (V-PHYS-5), weight-scale API output
  (V-X-5) and the own model's manipulation and covert channels (V-SELF-7/4/8).

A manned guard-post control (PHY-10), drafted and self-reviewed, awaits an independent
review and the user's approval.


### SRV-01 as engineering, and PHY-10 (28 Nov 2026, D31)

- **SRV-01 is rescoped** to RAND RR-A4827-1's hardened inference interface: "No fundamental
  research breakthroughs are required". It is no longer `research_required` (six remain), its
  lead time is 18–36 months, and its V-X-1 link is partial. The strong V-X-1 credit had rested
  on the ML-HSM, which stays a research item outside the catalogue. The user: "the hardened
  serving interface is engineering, but also a decision, and living with it probably
  yields/requires further research". Adopting it means accepting RAND's trade-offs: cleared
  users, human screening, and "likely unacceptable" for global commercial serving.
- **Effect** (default world, model served):
  - Proactive first holds SL4 in 2031, on the bar (OC4 0.19999), and firmly from 2032.5; 3.91 in 2030.
  - The Crash Program first holds SL4 in 2028.5 (HW-07 is the step); 4.84 in 2030.
  - SL5 is still not reached by 2040.
- **PHY-10 Manned Guard Posts** (RAND SL4 R-5057–5058, SL5 R-5314–5315) is strong on V-PHYS-4
  only, for posts that verify identity without the electronic access-control system. It changes
  no level today; it becomes decisive only if hardware penetration (V-PHYS-5) is closed.
- **Text only:** the catalogue's wording now follows SL5 Standard v0.1.3
  (`research/sl5_standard_v0.1.3.txt`). PER-04 is "Vetting for Sensitive Positions (Government
  Partnership or SenL)"; position designations are by access; encryptors are post-quantum; the
  shielding spec follows NSA 94-106 Figure 1; inbound emanations are covered. The copy also
  says that AI lift is already here for weaker attackers and that OC5 gets none.


### END-02 and PHY-08's soft gate (5 Dec 2026, D33)

- **END-02, Removable Media and Port Control (Endpoint)**: RAND SL3's software measure
  ("USB ports are disabled for non-approved devices", rand_full.txt L4888-4890), partial on
  V-X-4 at every tier, no prerequisite, partly deployed at baseline on the owner's assumption.
  PHY-08 is now "the hardware version" (ports removed or epoxied, a device ban, exit
  screening), strong on V-X-4 as before. Where both are built they overlap on V-X-4; the
  ladder bounds it and END-02's note says so. END-01's V-PHYS-2 why no longer says "device
  control".
- **PHY-08 no longer hard-requires PHY-01.** RAND asks for the ban and removed ports at SL4
  and its ICD 705 requirement is SL5's; its SL4 SCIF sentence is about TEMPEST ("does not
  require full protection from TEMPEST attacks (e.g., a Sensitive Compartmented Information
  Facility [SCIF]-like solution; ...)", L5030). It gets `completed_by` [PHY-06, PHY-01] at
  0.7 (authored: v1's PHY-06 value, the most common share). The companions were chosen by
  mechanism and committed before measuring (`research/v2/round3-2026-11/phy08-companions.txt`):
  the ban needs a boundary with no unscreened way out, so red zones that hold every machine
  that can reach the weights, and a shell whose only ways out are the screened exits.
  Mantraps and guard posts check who crosses, not what they carry.
- **Effect** (default world, model served, against 677d2fb):
  - 2026 baseline 2.23 → 2.24 (OC3 0.609 → 0.599, END-02's partial baseline).
  - A $1B newcomer buying the rail's next defense from the 2026 baseline: 2.76 → 3.04 in 2026
    (SL3 only just: OC3 0.198 against the 0.200 bar), 2.73 → 2.96 in 2028, 2.71 → 2.93 in 2030
    (OC3 0.223), 2.38 → 2.65 in 2035. PHY-08 is now its second pick ($18M), and PHY-06 its
    fourteenth. At the line in 2026 and below it by 2030: the SL3 reading depends on authored
    numbers, as the review warned.
  - Full catalogue: within 0.02 (served 4.28 → 4.29 in 2030; not served 4.99 in 2026, OC5
    0.202 → 0.201, now through physical intrusion).
  - Stories: one held date moves. The Crash Program first holds SL3 half a year later on the
    public API (2031 → 2031.5; Mar 2031 by the month), a queue effect of one more cheap
    first-wave programme. Off the API from 2028 nothing moves. Reactive off the API from 2028
    falls 0.04 in 2032–2035: it builds the facility but not the zones, so PHY-08 counts 0.85
    there where the hard gate gave it 1.0.

---

## Part 13 — Invariants under test

- **Probe reproduction** (`probe-fixture.test.ts`) — above.
- **Monotonicity** (`monotonicity.test.ts`) — from random postures (random states,
  years, sliders, served toggle): advancing any block never raises any
  tier's campaign, the rogue-AI meter, any approach, scenario or meter, and never
  lowers the SL; raising the tier never lowers campaign success; a later year never
  lowers any success number; stacking never gets worse when a counter strengthens or
  is added; and all of it through the full budget pipeline under random budgets.
- **Determinism** — the same input gives byte-identical output, with no NaN anywhere.
- **Mechanics** (`breach.test.ts`) — score bins, interpolation and cap; AI shift;
  stacking rungs and the partial/strong rule; type overrides; erosion bands;
  design-tier relief; defender AI (bounded by the uplift, never lowering a later year,
  flagged blocks only, q); the campaign formula and q; no residual floor; serving and
  government toggles; the rogue-AI meter (as if misaligned; misalignment weighs only
  its overall line, never the SL); integrity and capability kept out of SL.
- **Rogue AI** (`rogue-ai.test.ts`) — the own model's vectors are read from the
  approaches; which controls are marked; a rogue-AI-only control moves no human tier.
- **Calibration** (`calibration.test.ts`, `scripts.test.ts`) — the targets above, the
  bar presets, SL semantics, word bands, `limitedBy` and `blockRelevance`.
- **Data integrity** (`data-integrity.test.ts`) — 38/8/8 vectors with monotone scores;
  every authored or structural vector labelled as an assumption; every RAND vector
  with an AI shift and a reason; every block counters something; every vector is
  countered or flagged; residual vectors are not countered by what they assume;
  merged ids are gone; no FUT blocks remain; the seven research-required blocks carry a
  note and a long lead time; defender-AI blocks are not hard stops and carry a note;
  every `deployed` baseline cites its evidence; scenario gaps and stoppers counter the
  scenario's vectors.
- **One pipeline** (`posture.test.ts`) — the verdict rail, the Race view's SL strip
  and the next-defense ranking agree exactly, and none of the chain-era fields
  (`overallSl`, `breachProbabilities`, `residualFloors`, `bestChain`, `breach`) is
  left on the result.
- **No percentages** (`tests/ui/catalogue.test.tsx`) — no percentage appears in the
  main UI, its drawers or its hover text; the tiers and the own model are stated in band
  words, and the level's decimal appears only in its tooltip.
- **The budget game** (`tests/intro/posture-game.test.ts`) — Part 14.
- **Stories** (`scripts.test.ts`) — affordable at their own budgets, nothing
  unfunded, nothing stuck; the two programmes' OC4 campaign drifts up less than 0.02 a
  half-year and 0.01 a month, and loses at most 0.01 in any year (with AI flat after
  2030, none in a year that starts after 2030 and at most 0.002 in one that spans it);
  neither gives back a level at its half-year samples once its first wave has landed
  (2028); Proactive's $4B is what keeps it from SL4. The threat-first order (D34) buys
  exactly what the tier order buys, picks only what cuts something, plans per world,
  finds the same plan as trying every candidate, keeps the rogue-AI meter no worse than
  the same rule without the own model, and holds at least the tier order's level every
  month in both default worlds.
- **Captions** (`caption-span.test.ts`, `story-and-saved-posture.test.ts`,
  `beat-pins.test.ts`) — every caption's level, "only just", bands, way in, money and
  landed blocks match the rail at its beat, its level holds while it is on screen, and
  every beat that pins a path names that way in. `npm run story-trace` prints each
  story's arc to rewrite them from.
- **Migration** (`tests/store/persistence-migration.test.ts`) — old ids map onto their
  successors (the more advanced state wins; AI-03 lifts both AI-07 and AI-08), the
  retired FUT ids and future toggle are dropped, the funding order keeps first
  positions, new sliders get defaults, idempotent.

---

## Part 14 — The introduction's budget game

The *Budget* slide of the introduction (`src/intro/posture-game.ts`) is a playable
slice of the simulator. The reader starts from today's researched baseline **two years
on, in 2028**, with nothing added — AI has lifted the attackers and the lab has slipped
from SL2 to SL1 — model not served, neutral sliders (0.5) and the standard bar, and has
**$150M** for the year. (Until the Nov 2026 recalibration the game was set in 2026 and
started at SL1; today's baseline is SL2, and no $150M year buys SL3 from there.) Ten
present-day defenses are on offer (PER-03, PER-09, HW-05, AI-11, NET-01, PER-01, PER-06,
PER-02, CUS-01, PHY-03), spanning all three defense types, with four prerequisite links
on the list (PER-06, PER-02, PER-03 and PER-09 on PER-01). Each pick is set to deployed
and the reader's pick order is the funding order, so a pick past the budget line stays
at the lab's baseline and a pick whose prerequisite isn't running is capped at
implementing, exactly as in the app. Every number is `scorePosture`. The headline is
which tiers the posture now usually stops, in words, and what still gets through.
`tests/intro/posture-game.test.ts` asserts that the right picks within budget get back to
SL2 and take OC3 off *usually succeeds* while most affordable picks don't, that no year
gets back to SL2 without the air gap ($100M of the $150M) but the air gap alone doesn't
either, that no pick makes anything worse, and that nothing on the list reaches SL5.

---

## Authored assumptions

Everything RAND does not supply is ours. Read these as wide error bars:

- **The own-model vectors' scores** (V-SELF-1…8, AC1–AC5) and the AC band mapping
  `AC = 1 + 4 × aiCapability`.
- **`ai_propensity`**, read as how likely the own model is misaligned (default 0.5),
  and that a misaligned model tries (propensity 1 inside the rogue-AI meter).
- **The structural stage placeholders** (V-X-1…8, p = 1.0).
- **Every `ai_shift` value** (Part 2) and the 1.0 cap; distillation's 0.5 (B1).
- **AI after 2030** (B5): 1/12 a year, rising, by default; **OC5's speed share** (B4):
  a quarter.
- **Defender AI**: the share won back (`DEFENDER_AI_SHARE` 0.5) and which eleven blocks
  carry it.
- **Design-tier relief** (`DESIGN_TIER_RELIEF` 0.75), calibrated so the mature catalogue
  holds OC5 (Part 3).
- **Which controls are research-required**, and their lengthened lead times (Part 7);
  that they count nothing until deployed; SRV-02 strong on the served exits (the user's
  decision) and SRV-03 strong on distillation (the user's assumption).
- **The government's cut to construction-type builds** (B2: 0.6 × `gov_cooperation`,
  floor a third of the slow estimate) and which blocks get it.
- **Detection**: q's weights (0.4 DET-01, 0.1 DEC-01) and its AI erosion (0.4).
- **Government relief** (0.5). (The residual floor share, 0.03, was deleted in D32.)
- **The 1 → 0.02 reading** of a RAND score of 1, and the bin midpoints for 2–5.
- **The stacking constants** (0.3, 0.8, 0.9, 0.95) and the erosion bands, from the
  review and the chain model respectively.
- **The new blocks' costs, lead times and baselines** (Part 9), which links of the
  reviewed map are strong, and the recalibration's 31 map changes (Part 12).
- **Government-dependent links** (D28, C1): which links are `strong_needs_government`
  (PER-03 → V-HUM-1, SC-08 → V-SUP-1, PHY-11 → V-PHYS-6, PHY-12 → V-X-6), and that their
  strong rung scales linearly with `gov_cooperation`. **The entry pairings**
  (`exits_by_entry`, `reach_by_entry`) of the served and physical approaches.
- **The default budget** ($1B over 2026–2030, Part 9) and the stories' budgets and
  management capacities.
- **The bar τ** and its presets: RAND defines SL-n as "likely thwarts OC-n"; 0.20 is
  our reading of "likely".

## Known limitations

- **Cross-approach compounds** (an external prompt injection steering the lab's own
  model) are not scored; the union misses them. Scenarios are where to tell them.
- **One campaign, this year.** The campaign is per year against this year's posture,
  not cumulative to 2030 (approved). Only the capability-leakage meter accumulates.
- **SL5 is out of reach of today's catalogue in today's world** (second review, D28):
  it needs the favourable world, and on the public API also SRV-03, which is research and
  strong by the user's assumption. The own model's manipulation and covert channels stay
  open on the rogue-AI meter.
- **Attacker AI stops at OC5's capability.** The tier cap means OC5 gains no new
  capability from AI, only a quarter of the excess lift as speed (B4) and better evasion
  of detection; after 2030 AI's rise is a single authored rate (B5).
- **The level is knife-edged in places.** Where a tier sits on the bar, a month of AI or
  one landing flips it: the Crash Program is SL4 for one month in Oct 2032 and back to
  SL3 (3.99) until Apr 2033; the favourable world on the public API holds OC5 at
  0.18–0.20.
- **Scenarios are illustrations.** A scenario's number is the product over its own
  vectors, at the adversary tier (the own-model scenario at this year's AC band, as if
  misaligned); it never enters the SL or the campaign.
