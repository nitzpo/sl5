# PHY-10, Manned Guard Posts: draft, adversarial review, amendments

Status: a proposal for review, not applied. I edited nothing in the repo. The files are:

- `phy10-draft.json`: the first draft (Job 1), kept for the record;
- `phy10.json`: the final block after the review (Job 2);
- `probe/phy10-probe.ts`, `probe/cell.ts`: read-only engine probes, with their output in `probe/out-*.txt`;
- `dl/`: the two downloaded source PDFs and their extracted text.

Citations: R-*n* is `research/rand_full.txt`, S-*n* is `research/sl5_standard.txt`, N-*n* is `research/sl5_novel.txt`, all line numbers. Probe numbers are for the mature catalogue at OC5 (or OC4 where stated) with the bar at 0.20. "fav" means the favourable world and "default" means the app's default world, as in the gaps review. The probe ran on the **live working tree**, which already has the uncommitted B1 changes (NET-08, PHY-09, the V-NET-1X split, KEY-01/HW-04 off V-PHYS-6).

## Summary

**Final block:** one link, **V-PHYS-4 strong**. It is probabilistic, with `sl_requirement` 3/4 and baseline `not_started`. Its companions are PHY-01 and PER-04.

**What the review changed:**
- **Dropped V-PHYS-6 partial.** PHY-04 is already the on-site, 24/7 armed force, and it is credited strong on that vector.
- **Dropped V-PHYS-1 partial.** It overlaps PHY-03's multi-factor check and PHY-01's controlled entry. On this vector the guard is also what the pretext targets, and the link moved nothing.
- **Made independence concrete.** The description now lists the ways a post becomes dependent on the electronic system.
- **Raised two guards per inner post to a rule** at both levels.
- **Added PER-04 as a companion.**
- **Kept the guards' own weakness out of the score**, and flagged the route no path models.

**Effect of the final block:**
- At OC5 in 2030, V-PHYS-4 falls from 0.642 to 0.322 (fav) and from 0.703 to 0.404 (default).
- The physical approach at OC5 does not move, because it now binds on V-PHYS-6 → V-PHYS-5.
- No SL integer changes in any of the 16 cells I ran.
- One cell sits on the bar: default world, no research controls, model not served, 2030. Its SL goes from 3.9938 to 3.9996, with OC4 at 0.2020 → 0.2001.

**The draft's V-PHYS-6 link would have flipped two cells:**
- the cell above, from 3.99 to 4.79;
- favourable world, no research controls, not served, 2030, from 4.99 to 5.00.

That link is gone on its mechanism (section 3.2), not because of the flips.

---

## 1. What the sources say

**The vector.**
- RAND: "Many physical security systems critically rely on digital systems (e.g., cameras, alert systems, digital locks). If necessary, these can be compromised or disabled through other means, including finding security vulnerabilities" (R-3975–3977).
- Its examples: hotel master keys forged from a lock vendor's flaw, and hacked Verkada cameras that could be used "to understand security camera blind spots or even disable security cameras during a break in" (R-3979–4003).
- `vectors.json` gives V-PHYS-4 `assumes_defense: [PHY-03]`.

**What the score assumes.**
- The victim is "an average tech company with only ubiquitously available security mechanisms (equivalent to the benchmark for SL1)", and "if the attack vector focuses on overcoming a specific defense … then this defense is assumed to exist" (Box 5.1, R-1556–1559).
- RAND's SL1 benchmark stores weights in cloud datacenters "that have security measures (including security guards)" (R-4356–4358).
- So the 1/1/1/3/5 for V-PHYS-4 is scored against a victim that already has digital access control **and ordinary guards**.

**RAND's guarding measures, by level.**
- SL2: "Data centers are guarded, and only people with authorization are allowed inside" (R-4478).
- SL3: "every path from publicly accessible spaces to the data center machines includes at least two locked entryways or manned checkpoints at all times". Physical security is handled "by the organization or by a high-end professional security service (as opposed to by the building owner)" (R-4684–4687).
- SL4: "All access routes to the protected setup are guarded at all times with both manned and digital systems, so that no single individual or pair of individuals can physically access the protected setup without further approval or validation" (R-5057–5058). The same section asks for access recorded "both physically (visitor logbook) and digitally" (R-5059–5060).
- SL5: "Protected areas are secured by multiple armed guards and digital security systems at all times" (R-5314–5315), and "No one (including authorized personnel) can interact with the system alone" (R-5316–5317).

**The SL5 Standard.**
- Only SenL-5 holders may enter Red Zones unescorted. Everyone else, "including SenL-4 holders and vendors", needs continuous escort (S-671–674). That makes the roster small.
- Vestibule interlocks can be "partially automated (i.e., using security guards to control the number of individuals entering the containment area)" (S-687–689). The SL5 version uses multi-factor authentication and anti-tailgating sensors (S-693–696).
- IDS response times are 5 or 15 minutes (S-416–420).

**The SL5 Novel Recommendations.** They list "Traditional badge access with remote monitoring" as an alternative that "can be spoofed in AGI scenarios" (N-1519–1520).

**The armed break-in vector.** It covers "drugging security personnel and using violence if necessary" (R-4043–4045). RAND's example: attackers "incapacitated the guard" (R-4050).

**Practice outside the sources.**
- US Army FM 3-19.30 (2001) names four identification methods (personal recognition, single badge, badge exchange, multiple badge) and calls the single badge "not recommended for high-security areas". In a badge exchange, two badges carry identical photographs, and the inner one never leaves the area; "this system counts as two access-control elements" (paras 7-13 to 7-17; `dl/fm31930.txt` L6201–6242).
- DOE/IG-0868 on the 2012 Y-12 intrusion: an officer at a post "directly adjacent to the trespassers' point of entry" assessed the zone with a pan-tilt-zoom camera and did not see them. Another "silenced a local alarm without looking out of a gun port". A fixed camera covering the spot "had been out of service for approximately 6 months" (`dl/ig0868.txt` L92–100, L139–141).
- AWS: "Physical access is controlled at building ingress points by professional security staff utilizing surveillance, detection systems, and other electronic means" (aws.amazon.com/compliance/data-center/controls, checked 28 Nov 2026).

---

## 2. Job 1: the draft

`phy10-draft.json`. The choices and why:

| Field | Draft value | Basis |
|---|---|---|
| Description | Posts on every access route, at all times, deciding entry without the PACS. Recognition of a small roster, badge exchange, or a printed list kept outside the identity system. Two or more armed guards per post at SL5. A guard who reads the photo off the PACS screen is excluded. | The gaps review's design requirement (§2.2); R-5057, R-5314 |
| `defense_type` | **probabilistic** | The barrier is a person's judgement. It fails to deception, fatigue, complacency (Y-12) and corruption, and better attackers exploit those more. The physical door is PHY-01's and PHY-03's, so there is no hard-stop core of this block's own to justify hybrid. |
| Links | V-PHYS-4 **strong**; V-PHYS-1 partial (pretext and impersonation); V-PHYS-6 partial (armed posts resist without waiting for an alarm) | §3 |
| `sl_requirement` | first_recommended **3**, first_required **4** | SL3 allows "manned checkpoints" as one option (R-4685); SL4 requires manned guarding (R-5057). Only `first_required` reaches the engine (`vector-model.ts:165`). |
| Cost | upfront $3–15M; annual $4–25M | 1–2 enclaves × 3–5 routes; 6–10 positions on duty; 4.2 FTE per 24/7 position before relief (8,760 h / ~2,080 h), 5–6 with relief; 30–65 staff per enclave; $100–180k loaded per armed, vetted officer (BLS 2024 median for unarmed guards: $38,390). Upfront covers hardened posts, independent radios, the armoury, and recruiting, vetting and training. Excludes PHY-04's response force. |
| Lead time | 6–18 months | Cadre hiring and training 6–9 months; posts 3–6; guard vetting 6–12 (PER-04's estimate) |
| `baseline_state` | **not_started** | Labs' weight sites have guards, but the site operator's, working through electronic means (AWS quote). Those are the guards RAND's SL1 victim already has (R-4356–4358), so counting them would credit the assumed defense. No public evidence of independent posts at any lab. |
| `organizational_readiness` | 30 | Guards who refuse senior staff, a small roster, slower entry; most weights sit in facilities labs do not run. PHY-04 (armed guards) is 40; this adds roster discipline and the site-control problem. |
| Companions | `completed_by` PHY-01 (0.7) | "All access routes" is only coverable if there are few routes. |
| Parallels | Y-12 2012 (IG-0868); FM 3-19.30 badge exchange | |
| Insiders | Not credited on V-HUM-1…3; the guards are named as vulnerable to recruitment, coercion and placement | Task requirement |

---

## 3. Job 2: the adversarial review

I re-read the draft as a reviewer who expects the author to have over-credited the binding vector.

### 3.1 Is "strong" on V-PHYS-4 justified at OC5? **Yes, conditionally. Amend the definition.**

**Attack A: RAND already scored guards in.** The SL1 victim has guards (R-4356–4358), and Box 5.1 scores a vector with the defense it targets in place (R-1558–1559). So part of what a guard post does is already inside the 5 at OC5. This is the test D28 applied to HW-04 → V-PHYS-5.

*Answer:* the guards RAND's victim has work *through* the digital systems. They watch camera feeds, respond to alarms and check badges at a reader, as in the AWS description, and V-PHYS-4 is exactly the attack that defeats such guards. Y-12 is the proof that a manned post does not escape this by being manned. Only a post that works when the PACS is owned goes beyond the assumed defense.

*Draft's failure:* the draft named one coupling, the photo off the screen. There are at least four more ways a post silently becomes the baseline:
- the "offline" list is printed from the identity system the attacker controls;
- visitors are confirmed by phone, so caller ID or a cloned voice is enough;
- the PACS releases the post's door;
- the guards watch the *other* routes on the cameras.

**Amendment 1:** the description now lists all five and says a post with any of them is not this control. Badge exchange is the standard method. Recognition and a list issued in person by the security officer back it up. Escorts confirm visitors in person.

**Attack B: what does OC5 do once the posts exist?** Take each route in turn:
1. **Impersonate a rostered person.** Badge exchange forces a face-to-photo match against a badge that never left the post. Recognition defeats a lookalike. This is credited.
2. **Avoid the posts.** Blind the cameras and enter by an unwatched route. That is PHY-01's job, which is why PHY-01 is a companion: without a continuous shell, "all access routes" is not a number a guard force can cover.
3. **Attack the remaining digital ties** (roster channel, phone confirmations, deepfake voice, door release). These are closed by amendment 1, and only if the lab enforces it.
4. **Force.** That is V-PHYS-6, a separate vector (see 3.2).
5. **Bribe, coerce or place a guard** (V-HUM-1…3), or compromise the guard contractor (V-SUP-3). This is the natural OC5 move, and **no path in the model represents it**. The insider approach scores a recruited person's *own* access (V-HUM-* → V-X-1 → exit), not a guard who admits an intruder.

*Is this a reason to downgrade?* I considered partial and rejected it.
- The gap is structural. It applies equally to PER-02 (credited strong on V-PHYS-1 on the same honest-people assumption) and to PHY-04's response force.
- Downgrading one link would hide the problem rather than fix it.
- RAND's SL4 sentence is aimed at exactly this ("no single individual or pair of individuals"), so the block should carry the design that answers it.

**Amendment 2:** two or more guards at every inner post at both levels, not only at SL5, rotated within a stable, vetted cadre.

**Amendment 3:** PER-04 added to `completed_by`, so a contract force that is not vetted to the depth of the people it admits counts for less. PER-04 requires PER-01, so the SenL roster comes with it.

**Amendment 4:** an open question naming the unmodelled "insider-assisted entry" route, and the note says the credit assumes honest guards.

**Attack C: the arithmetic at OC5.**
- The block is probabilistic with `first_required` 4, so the erosion tier at OC5 is 5 − 0.75 × 3 = 2.75 and retention is about 0.71.
- On the 0.3 rung that multiplies V-PHYS-4 by about 0.50.
- The probe agrees: 0.642 → 0.322 (fav), 0.703 → 0.404 (default).
- Is "independent armed posts halve an OC5 PACS-evasion" over-generous for a measure RAND names at two levels? I don't think so. It is at the low end of what "strong" means.

**Attack D: does RAND actually say "independent"?** No. RAND says "both manned and digital" (R-5058) and "armed guards and digital security systems" (R-5315). Its stated purpose at SL4 is insider-flavoured: no individual or pair gets in "without further approval or validation".

Independence is our inference. For the manned layer to add anything against a vector defined as compromising the digital layer, it has to work when the digital layer is compromised. FM 3-19.30's counting of a badge exchange as a second, procedural access-control element supports that reading. The note now cites RAND for the requirement and the description for the design, without claiming RAND said "independent".

**Attack E: what makes the post fail in practice?** Two things:
- **Rotation against collusion weakens recognition.** A rotated guard does not know everyone. That is why badge exchange is the primary method (amendment 1), plus an open question.
- **Revocations can lag** when the list lives outside the identity system. A dismissed person stays on a post's list until the next issue. The fix is a same-day, in-person revocation by the security officer, plus an open question.

**Verdict:** keep **strong** on V-PHYS-4, in the amended, independent form.

### 3.2 Does any link double count? **Two did. Both dropped.**

**V-PHYS-6 partial: fails.** The draft's distinct mechanism was "armed guards resist from the first second, without waiting for an alarm that may have been blinded".

The problem is PHY-04's own fields:
- "5-minute armed response requires on-site security force 24/7" (technical_feasibility);
- "Hiring, training, and retaining 24/7 armed security force" (time_to_deploy);
- "Dominated by the guard force" (cost).

Its strong link on V-PHYS-6 is "Armed response within 5-15 minutes is the primary counter to forced entry". So PHY-04 already *is* an on-site, round-the-clock armed force, credited strong on this vector at this stage. Posting some of that force at the doors does three things:
1. It delays the team until the rest responds. That delay is PHY-01's partial plus PHY-04's strong, the chain D28 kept apart ("Delay protects only if a response arrives within it").
2. It raises the alarm. That is detection, not a barrier.
3. It defeats an OC5 team outright at the post. This is the only distinct part, and it is small. RAND's vector is built around overcoming guards ("drugging security personnel and using violence if necessary", R-4043–4045; "incapacitated the guard", R-4050). Private guards' lawful use of force to protect property is also limited.

That is one force credited twice, at one stage, on one vector, a correlated failure counted as two rungs.

**Amendment 5:** drop the link. The description keeps the SL5 arming (RAND requires it) and says the force's value against an armed team is credited once, under PHY-04. The cost note says the posts' arming relies on PHY-04's force.

*Disclosure:* the probe (run after the draft's links were fixed) showed that this link, not the V-PHYS-4 strong, moved every number. It also flipped two cells across SL boundaries (see section 5). That is why it got the hardest look. The verdict rests on the PHY-04 overlap above. I would drop it even if dropping it raised an SL, and the flips are not themselves a reason either way. D28's lesson cuts both ways.

**V-PHYS-1 partial: fails.** RAND's V-PHYS-1 routes are social engineering, breaking in, impersonation, and authorised maintenance or cleaning staff (R-3908–3916). Against each:
- **Tailgating** is PHY-03's interlocks.
- **A stolen or borrowed badge** is PHY-03's multi-factor check.
- **"Controlled entry"** is already in PHY-01's strong `why`.
- **Authorised entrants** are PER-02 plus escorting.

What is left is a human who resists a pretext. But RAND's pretext example ("I was just in there but forgot my . . .", R-3910) is aimed at *people*: a badge reader is immune to it. PHY-03's own parallel, Mar-a-Lago 2019, is a human checkpoint talked past. So on V-PHYS-1 the guard is partly the attack surface, and its net contribution over PHY-03 is unclear. The link also moved no number (V-PHYS-1 is saturated at 0.164 / 0.262 either way).

**Amendment 6:** drop the link.

**Other double-count checks, all passed:**
- **Across stages.** The final block acts only at entry. I did not link it to V-X-4. Guards searching people on the way out are the same people at entry and exit of one physical path, so collusion or corruption defeats both. PHY-08 is the carry-out barrier and is already strong. Nor to V-NET-3, V-X-2 or any insider vector.
- **Within V-PHYS-4.** It stacks with PHY-01 (mechanical locks), PHY-04 (IDS), PHY-06 (zone boundaries) and PER-02 (presence inside the red zone): different mechanisms, with diminishing returns by design. PHY-03 is the vector's assumed defense and does not counter it.
- **Cost against PHY-04.** The draft already priced posts only. **Amendment 7** makes the shared force explicit.

### 3.3 Is anything tuned toward a score? **No, after amendment 5. One cell sits on the bar and should be read as such.**

Each parameter against its more generous alternative:

| Choice | Taken | More generous alternative | Effect of the alternative (V-PHYS-4, OC5 2030, fav / default) |
|---|---|---|---|
| `defense_type` | probabilistic | hybrid | 0.322 / 0.404 → 0.274 / 0.359 |
| `first_required` | 4 (RAND SL4) | 5 (the gaps review's probe used 5) | → 0.278 / 0.363 |
| `baseline_state` | not_started | partially_deployed (operator guards exist) | would credit every baseline lab at 0.4 effectiveness for the assumed defense |
| `completed_by` | PHY-01 + PER-04, 0.7 | none | no discount for a partial posture |
| V-PHYS-6, V-PHYS-1 | dropped | partial | V-PHYS-6 0.325 → 0.302 (fav); two SL-boundary flips |
| V-PHYS-4 strength | **strong** | — | the one generous call; it rests on R-5057–5058 and R-5314–5315 and the mechanism in 3.1 |

None of the alternatives changes an SL integer in the cells I ran (the integers are the same as for the final block in `probe/out-live-final-{fr5,hybrid}.txt`). So these choices were not deciding cells, but each one taken is the stricter reading.

**Is the block's existence motivated by the binding vector?** The gaps review proposed it because V-PHYS-4 → V-NET-3 bound the physical approach. On the live data it no longer binds at OC5: after KEY-01/HW-04 came off V-PHYS-6, the path is V-PHYS-6 → V-PHYS-5 with or without PHY-10. It still binds at OC4 in the default world (V-PHYS-4 → V-NET-3, 0.081 → 0.074 with PHY-10). The block stands on RAND naming the measure at SL4 and SL5 and on no existing block carrying it. It does not stand on any cell.

**The knife-edge.** In the default world, without research controls, model not served, 2030, OC4 is 0.2020 without PHY-10 and 0.2001 with it, against a bar of 0.20. The SL is 3.9938 → 3.9996 and displays as "4.00" in the probe while still being SL3. The OC4 campaign there is dominated by the lab's own model (0.190, `probe/cell.ts`), not by the physical approach. That cell is decided by the fourth decimal and should be reported as "at the edge", as the gaps review asked (its §3). Nobody should cite PHY-10 as lifting the default world to SL4.

### 3.4 The remaining fields

| Field | Verdict |
|---|---|
| Insider vulnerabilities | **Amended (4).** The draft named recruitment, coercion and placement. Added: a contracted guard force is itself a vendor with access (V-SUP-3), and collusion between the two guards at a post. No credit on V-HUM-1…3, V-SUP-3, V-X-1 or V-X-4. RAND's SL5 personal-protection measure for staff handling sensitive material (R-5363–5366) and PER-09 cover the guards' coercion risk; it is not this block's job. |
| Cost | Holds. Per enclave: 30–65 staff × $100–180k = $3–12M a year. The loaded rate is an estimate (the BLS median is the unarmed floor), and the note says so. The upfront figure is directional. |
| Lead time | Holds. The vetting delay is real; posts may open under interim rules, and the note says so. |
| `organizational_readiness` 30 | Holds. The hyperscaler problem is the deepest barrier and is also an open question (high). |
| `baseline_state` | Holds, with the reasoning now in `current_state.summary`. RAND's SL3 already expects security run by the organisation, not the building owner (R-4686–4687), which today's operator guards do not meet. |
| Parallels | **Amended (8).** Added Lonetree (Moscow embassy Marine guard, convicted 1987) as the standard case of guards as recruitment targets, stated without the unproven claim that guards admitted KGB officers. |

---

## 4. Amendments, draft → final

| # | Field | Draft | Final | Why (section) |
|---|---|---|---|---|
| 1 | Description | one coupling named (photo off the screen) | five couplings named; badge exchange is the standard method; escorts confirm visitors in person | 3.1 A, D, E |
| 2 | Description | multiple guards at SL5 only | two or more at every inner post | 3.1 B |
| 3 | `completed_by` | PHY-01 | PHY-01, PER-04 (0.7) | 3.1 B |
| 4 | Note, open questions | — | honest-guard assumption stated; unmodelled insider-assisted entry; rotation against recognition; revocation lag | 3.1 B, E |
| 5 | Counters | V-PHYS-6 partial | removed | 3.2 |
| 6 | Counters | V-PHYS-1 partial | removed | 3.2 |
| 7 | Cost note | "excludes PHY-04's force" | the posts' arming relies on PHY-04's armed force; one protective force | 3.2 |
| 8 | Parallels, vendor note | 2 parallels | + Lonetree 1987; contract guards as V-SUP-3 | 3.4 |
| — | Open question on use of force | tied to the V-PHYS-6 credit | removed with the link | 3.2 |

---

## 5. Measured effect

Mature catalogue, live working tree, `probe/out-live-*.txt`. Cells where anything moved:

| Cell | Base | Draft | Final |
|---|---|---|---|
| V-PHYS-4 at OC5, 2030, fav / default | 0.642 / 0.703 | 0.322 / 0.404 | 0.322 / 0.404 |
| V-PHYS-6 at OC5, 2030, fav / default | 0.325 / 0.407 | 0.302 / 0.383 | 0.325 / 0.407 |
| Physical approach at OC5, fav / default | 0.139 / 0.178 | 0.129 / 0.167 | 0.139 / 0.178 |
| Full, fav, not served, 2030: SL (OC5) | 5.00 (0.182) | 5.00 (0.173) | 5.00 (0.182) |
| Full, default, served, 2030: SL | 3.97 | 3.98 | 3.98 |
| No research, fav, not served, 2030: SL (OC5) | **4.99** (0.202) | **5.00** (0.193) | **4.99** (0.202) |
| No research, default, not served, 2030: SL (OC4) | **3.9938** (0.2020) | **4.79** (0.1993) | **3.9996** (0.2001) |

The baseline and every story are unchanged: the block is `not_started` at baseline, and no story buys it.

---

## 6. If it is adopted (not done)

- **Second review and approval.** Per D28 the block needs a second reviewer other than its author (this is a self-review) and the user's approval before numbers change.
- **Data.** Insert `phy10.json` after PHY-09 in `blocks-physical.json`.
- **App.** Add a short name to `app/src/model/names.ts`, for example `"PHY-10": "Guard|posts"`. `tests/ui/names.test.ts` requires one.
- **Counts.** Update the catalogue and link counts in `scoring-model.md`.
- **Calibration assertions.** The ones I could see in the working copy of `calibration.test.ts` still hold on the probe numbers: no-research fav not served ≥ 4.9; default and served < 5. I did not run the suite.

### Out-of-scope flags

1. **Insider-assisted entry** (3.1 B) is a structural gap, like the gaps review's V-NET-3 flag. It needs its own design before anyone adds counters for it.
2. **PHY-06 → V-PHYS-4 partial** says "defeating one zone's electronic controls leaves the next". That holds only if the zones run separate electronic systems; one compromised PACS usually controls both.
3. **`research/schema/building-block.schema.json` is stale against the data.** It fails 34 checks on the live blocks:
   - `summary_group` values missing from its enum;
   - `uncertainty_level` values such as "significant";
   - `strong_needs_government` rejected by `additionalProperties: false`;
   - the new id **V-NET-1X**, which fails the `^V-[A-Z]+-[0-9]+$` pattern.

   Both PHY-10 files validate against it.

## Sources used beyond the repo

- DOE Office of Inspector General, *Inquiry into the Security Breach at the NNSA's Y-12 National Security Complex*, DOE/IG-0868, 29 Aug 2012 (energy.gov). Text extracted to `dl/ig0868.txt`.
- US Army, FM 3-19.30 *Physical Security*, 8 Jan 2001, paras 3-63 and 7-10 to 7-17 (copy at vdf.virginia.gov). Text extracted to `dl/fm31930.txt`. It has since been superseded by ATTP 3-39.32; I did not check whether the passage survives there.
- AWS, Data Center Controls page (aws.amazon.com/compliance/data-center/controls), checked 28 Nov 2026.
- BLS Occupational Outlook Handbook, *Security Guards*: 2024 median $38,390 a year.
- Lonetree: Time and CIA reading-room press copies, via search summaries only. I state only the conviction and that the admission-of-KGB claim was dropped.
