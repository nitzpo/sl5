# Second opinion: the four SL5 gaps (B1)

I'm an independent reviewer, and this is a review of `proposals.md` and `proposals.json`. I read both, the three sources, the engine (`vector-model.ts`, `scoring.ts`, `catalogue-layout.ts`, `dependencies.ts`) and the data. I also re-ran the author's probes. My own overlay is `review-probe/review.ts` in this folder. It is read-only: it applies `proposals.json` in memory and then my amendments. I edited nothing in the repo.

Citations: R-*n* is `rand_full.txt`, S-*n* is `sl5_standard.txt` and N-*n* is `sl5_novel.txt`. Every probe number below is for the mature catalogue at OC5 with the bar at 0.20. "Favourable" means government cooperation is 1. "Default" means government 0.2, vendor 0.3 and organisational transformation 0.3. The author's numbers reproduce exactly.

## Verdicts at a glance

| Proposed change | Verdict | Amendment |
|---|---|---|
| Split V-NET-1 into V-NET-1 (in) and V-NET-1X (out) | **Accept, amend** | Rewrite V-NET-1's description and the two approach notes; the proposal appends to them and leaves stale text. Keep the integrity test at 38 by counting distinct `source_ref`, and add an invariant that the two records keep identical RAND fields. Trim the exit-only links (HW-05, PHY-02) off the entry record in a follow-up. |
| NET-08: the block, its cost and its lead time | **Accept, amend** | Add **PHY-02** to `completed_by`. Fix the description's "every crossing", which clashes with NET-05's inbound diode. Add two open questions: the metered writer as a supply-chain target, and the SL5 Standard's inter-enclave media channel. Fix two citations. Edit PHY-08's description so the two blocks do not both claim the sanctioned media route. |
| NET-08 → V-NET-1X strong | **Accept**, with the companion amendment | — |
| NET-08 → V-NET-1 partial | **Accept** | — |
| NET-08 → V-X-4 partial | **Accept, amend the note** | Credit it on the budget, the metered writer and media capacity only, not on multi-person approval. |
| NET-08 → V-SELF-1 partial | **Accept** | — |
| NET-08 → V-SELF-8 partial | **Reject** | Drop it. It has no numeric effect. |
| PHY-09, optional | **Amend** | Narrow it to the physical measures. Move constant-time inference to a note on SRV-01. RAND's boundary noise injection belongs to the non-isolated setup, not the air gap. Change "close" to "degrade". Re-cost it. |
| Note-only edits (V-PHYS-5, HW-04, V-X-5, served, V-SELF-7) | **Accept**; correct the V-PHYS-5 reasoning | See section 2. |

On the (c) verdicts: I agree with V-PHYS-5, V-X-5, V-SELF-7, V-SELF-4 and V-SELF-8. I **disagree** that nothing is missing on the binding physical path: RAND's manned guarding is absent from the catalogue (section 2.2).

---

## 1. The proposed changes, on mechanism

### 1.1 NET-08, the isolated-network data-transfer regime

**The strong link on the exit survives the standard.** RAND's V-NET-1 score describes an air gap "that has lots of communications (e.g., via USB sticks)" (R-3723–3724). SL5's storage alternative A makes those crossings "stringently reviewed and approved by multiple people … a rare occurrence". It also limits them to "no more than 50GB … per month in aggregate across all forms of communication" (R-5258–5264). So NET-08 goes beyond the defense the residual assumes. That is the test D28 applied when it reverted HW-04 → V-PHYS-5.

The mechanism is a quantity limit, not detection, and it is the same kind of argument that already makes NET-04 strong on V-X-3. RAND tells defenders to assume an effective weight size an order of magnitude below the stored size (R-4735–4736). Even so, moving the weights takes months of the entire legitimate allowance, on media at least 100 times smaller than the weights (R-5260). The bypasses are colluding approvers or an unsanctioned drive (the insider approach, with PHY-08 strong on V-X-4), or a network bridge (V-X-3, where NET-01 and NET-04 are strong). The author's stress test is right.

**Where it is too generous: covert channels.** The `why` and `note` say that "covert channels are too slow for weights (RAND L3770–3773)". That passage is about passive side-channel *attacks* ("Leaking the full model weights directly through a side-channel attack…", R-3770–3772). The air-gap covert channels are listed at R-3757–3765.

The bandwidth claim holds for software-induced channels (CASPER, SATA radio, memory-bus Wi-Fi run at bits to kilobits per second). It does not hold for a supply-chain hardware implant with a purpose-built transmitter, which is exactly the Poisoned Chip story. V-NET-1X is also the supply-chain approach's exit, so a vector-level strong credit acts there too. What closes that sub-route is shielding (PHY-02, HW-05), not a media budget.

- **Amendment:** `completed_by.blocks = [PHY-08, NET-04, PHY-02]`.
- The note should cite R-3757–3765 for the covert channels, and say that software-induced channels are too slow while implant RF is closed by shielding.
- In my probe this changes no mature number, because PHY-02 is mature in every full-catalogue posture and is not research-required. It only lowers NET-08 in postures that lack shielding, which is the honest reading.

**Double counting against each block named in the brief:**

- **NET-04.** It sits on a different boundary, the Weight Enclave edge rather than the air gap. On both paths V-X-3 and V-NET-1X are alternative exits (a max, not a product), so nothing multiplies. Rejecting NET-04 → V-NET-1X as a counter is correct, since it is already the companion.
  - The same principle cuts against the copied PHY-08 → V-NET-1X partial. PHY-08 is the companion that closes unsanctioned media for NET-08's strong rung, and it would then take a ladder rung for the same closure.
  - The numeric effect is nil: the ladder has three rungs and six partials.
  - Rewrite that link's `why` so it rests on what PHY-08 adds beyond completing NET-08: no phones or other devices in the room to receive a covert RF or acoustic signal (RAND's AirHopper-class bridges).
- **NET-05.** The diode carries inbound data; NET-08 governs outbound and inbound media. They do not overlap. But NET-08's description says "every crossing … goes through a staffed transfer station", which contradicts NET-05's own V-NET-1 `why` ("the only sanctioned crossing is a one-way … diode"). Reword it to "every outbound crossing, and every inbound crossing on media".
- **PER-02 and PER-06.** Multi-person approval fails together with two-person integrity and dual authorisation under collusion. D28 named this pattern ("two-person rules at reach and exit"). On the insider path, PER-06 is strong at reach (V-X-1) and PER-02 is partial at exit (V-X-4), so NET-08 → V-X-4 must not lean on its approvals as well.
  - Its current `why` rests on the budget and small media, which collusion between approvers does not lift if the writer is metered in hardware. Keep the partial.
  - Add a note that the approval part is not credited here.
  - Effect: insider 0.117 → 0.115 in the default world.
- **PHY-08.** Its description already includes "approved media only through controlled transfer". That sentence *is* NET-08. Edit PHY-08 to say "approved media only through the transfer regime (NET-08)". Otherwise two blocks claim the sanctioned route.
- **CUS-01.** They share no path. Their only shared vector is V-SELF-1, which has two strongs and a full ladder.
  - The author cites S-1328–1330 for NET-08. That sentence covers moving checkpoints *between Weight Enclaves at different facilities* (S-1327–1330): a sanctioned, weight-scale media channel outside NET-08's budget, protected by KEY-01 and CUS-01. NET-08's description already excludes it, correctly.
  - Cite S-1248 (no external connections) instead.
  - Add an open question: if a lab trains across facilities, that channel is frequent and is the large sanctioned crossing.

**Two more open questions for the block:**

1. **The metered writer is the single point where data crosses, so it is itself a supply-chain target.** The Novel Recommendations' "simple devices" argument applies directly: a single-die device "could be scanned and verified" (N-1256, N-1265). Say the writer should be built that way, and that its counts should be cross-checked against the number of physical media.
2. **Serving without SRV-01.** The description says weights leave "only inside an ML-specific HSM (SRV-01)". Served without one, deployment is a sanctioned weight-scale crossing outside the regime. The served approach already scores the production copy, so no number is wrong. But the block should say this.

**NET-08 → V-SELF-8: reject.** 50 GB a month is about 10¹⁰ tokens, so the budget does not bound distillation data. Review is what remains, and D28 already found that review "cannot … tell distillation data from legitimate output". The author's own note concedes both points ("gigabytes … fit inside the budget and pass review"). The link credits nothing its note does not take back. Dropping it changes no number (verified).

**Cost and lead time: plausible.**

- Annual cost: 15–50 FTE at about $300k each is $4.5–15M, plus media and audits, so $5–20M is about right.
- Upfront cost: $5–25M is on the high side for a few transfer stations, but it is defensible once the engineering of a metered writer and a CDS-grade sanitisation kiosk is included.
- Lead time: 6–18 months is in line with PHY-08 and NET-05. `requires: [NET-01]` already enforces the real sequencing.
- Productivity cost: leaving out the cost of research output that cannot leave matches how NET-01 treats its productivity cost (a "hidden cost" in its notes).

**Not research-required and not government-dependent: agree.** RAND ties nothing in alternative A to the national-security community, and two-person media control is ordinary classified-network practice. D28's B1 instruction said to add missing measures "as a research-required or government-dependent control". NET-08 shows that instruction assumed too much. Forcing either flag onto it would be tuning, as the author says.

### 1.2 The split of V-NET-1 into V-NET-1 and V-NET-1X

**It is score-neutral.** I checked this four ways:

- The `split` variant gives the same numbers as `base` in all eight world × served × year cells.
- No block changes its stage-matrix column. I recomputed `primaryStage` for HW-05, NET-05, DET-01, PHY-02, PHY-06 and PHY-08 after the copy.
- The undefended floor is unchanged: the remote exit is V-X-3 at p = 1.
- The scenario number is unchanged (`posture.ts` scores a scenario over its distinct vectors).

**It is structurally sound.** RAND's vector text covers both directions (R-3720–3723). Without stage-specific counters, a record per direction is the least invasive way to credit a direction-specific control. An engine change to `CounterLink` would be heavier for the same result. Amendments:

1. V-NET-1's `description` still reads "Reaching and exfiltrating…". Make it entry-only.
2. The `remote` and `supply_chain` notes contain sentences the split makes stale ("V-NET-1 (residual) joins entry and exfil"; "covert channels are V-NET-1"). Rewrite them; the proposal only appends.
3. Do not bump the integrity test to 39. Add `split_from: "V-NET-1"` and count distinct `source_ref`, so "RAND's 38 vectors" stays true in the copy. Add an invariant that the two records keep the same `rand_feasibility`, refs, `assumes_defense` and `ai_shift`, so they cannot drift apart.
4. **Follow-up, as its own reviewed change:**
   - HW-05's and PHY-02's `why` on the *entry* record now describe outbound channels only ("…out of the isolated network").
   - Removing those two links from V-NET-1 raises the entry record from 0.496 to 0.508. The remote approach moves from 0.042 to 0.043.
   - The direction is honest and the effect is negligible.

One more point the split exposes: the remote path used to multiply RAND's single 0.7 twice, once at entry and once at exit, which was generous to the defender. After NET-08 the remote exit binds on V-X-3 (0.237 against V-NET-1X at 0.190), so that duplication no longer binds.

### 1.3 PHY-09, side-channel suppression (optional)

**Amend.** All its links are partial, which is right. But the block bundles three different things:

- **Boundary noise injection and time delays.** RAND attaches these to "External connections to the protected environment (*in the non-isolated setup*)" (R-5307). That is storage alternative B, not the air gap. They do not belong in the V-NET-1X `why`.
- **Constant inference time.** This is oracle protection on the serving path (R-5351), which is machine or serving engineering. The author rightly dropped its V-ML-4 link. Record it as a note on SRV-01 (the ML-HSM interface) rather than in a physical block. Its category feeds coverage-mode category averages.
- **The Novel Recommendations' physical measures:** LED masking, acoustic and power noise generation, and display-cable shielding (N-1635–1677). These are what PHY-09 should be.

Narrowed this way, the $5–30M upfront and $2–20M a year, which constant-time inference and FPGA work drive, falls to facility-scale figures. Re-cost it. In the V-NET-1X `why`, "close the optical and acoustic covert channels" should read "degrade"; it is a partial, and the Novel Recommendations themselves say a deliberate leak may not be stoppable (N-1659–1660).

Its effect stays tiny: the default-world own model moves from 0.179 to 0.175.

---

## 2. The author's "(c) nothing closes it" verdicts

### 2.1 V-PHYS-5, hardware penetration: **agree; correct two points**

**I found no missed measure.** Every source measure is the assumed defense, or a better version of it ("may not be a sufficient requirement … guidance from the relevant national security agencies", R-5276–5277; N-1286–1318). I considered alarm-triggered key destruction: RAND's irrecoverable-key policy (R-5331) plus zeroisation (S-1138). No source prescribes it at facility scale. It is detect-then-destroy, and it rides on the same IDS that is credited at entry. So I would not add it.

**Correction 1: the reasoning.** "Thousands of identical accelerators to fuzz" is the wrong argument. Accelerator plaintext is gone at power-off. The keys sit in a handful of HSMs that zeroise on tamper, so a seized set gives few tries. The sound argument is different: an OC5 actor can develop the attack at leisure on commercially bought units of the same HSM model, and RAND itself doubts FIPS 140-3 Level 4. Government-specified, non-commercial anti-tamper would close the purchase route. But that guidance does not exist yet, so at most it is a government-dependent, research-grade partial. The verdict stands.

**Correction 2: what binds.** "V-PHYS-5 is not on the binding physical path" is true only in the **favourable** world. In the **default** world, V-PHYS-6 → V-PHYS-5 is 0.361 × 0.437 = **0.158** and V-PHYS-4 → V-NET-3 is 0.703 × 0.222 = 0.156. V-PHYS-5 co-binds there.

**A double count the author missed, on the path the author analysed.** It is pre-existing, outside the proposals, and it matters for the decision in section 3:

- KEY-01 ("seized storage yields ciphertext") and HW-04 ("seized accelerators zeroise") are partial counters on **V-PHYS-6**, the entry.
- On the same seizure path they are the strong counters at reach (V-X-2) and the defenses V-PHYS-5 assumes.
- Encryption does not make an armed break-in fail; it acts at reach. This mirrors D28's PHY-04 → V-PHYS-5 removal.
- Removing the two links raises V-PHYS-6 from 0.283 to 0.325, the physical approach from 0.135 to 0.139 (favourable) and from 0.158 to 0.178 (default).

### 2.2 The binding physical path, V-PHYS-4 → V-NET-3: **disagree, there is a missed measure**

RAND prescribes manned guarding of the access routes, at SL4 and again at SL5:

- SL4: "All access routes to the protected setup are guarded at all times with **both manned and digital systems**, so that no single individual or pair of individuals can physically access the protected setup without further approval or validation." (R-5057–5058)
- SL5: "Protected areas are secured by **multiple armed guards and digital security systems at all times**." (R-5314–5315)

No block carries it:

- PHY-04 is an IDS with an armed response force arriving in 5–15 minutes.
- PHY-03's vestibules are electronic.
- PER-02 is presence.

The author cites R-5314 only as a candidate for V-PHYS-6.

**Mechanism.** RAND defines V-PHYS-4 as defeating the fact that "physical security systems critically rely on digital systems (e.g., cameras, alert systems, digital locks)" (R-3975–3977). A manned post that verifies identity *without* the PACS (by personal recognition of a small SenL-5 roster, exchange badges, or an offline access list) is independent of exactly what the vector attacks. It survives both of D28's objections on this vector: it is not one of the "alert systems" (PHY-04), and it is not "entered through the electronic ACS" (PHY-01). What is left defeats the guards themselves, through a cooperating or coerced guard (the insider approach) or force (V-PHYS-6), and those are other vectors.

It is credibly **strong**, as a probabilistic control, with one design requirement. A guard who reads the badge photo off the PACS screen is *not* independent; such a guard is defeated along with the PACS.

**Measured effect.** I modelled it as PHY-10: probabilistic, SL 4/5, strong on V-PHYS-4, partial on V-PHYS-6.

- V-PHYS-4 falls from 0.642 to 0.278.
- The physical approach binds on V-PHYS-6 → V-PHYS-5 instead: 0.121 in the favourable world, unchanged at 0.158 in the default world.
- So V-PHYS-5 becomes the binding reach step everywhere, and it stays (c).
- **Caution:** in the default world with no research controls and the model not served, OC4 sits on the bar in 2030. PHY-10 tips that cell from **SL3.99 to SL4.80**.

That is the knife-edge pattern the author rightly rejected for PHY-09 → V-ML-4. The difference is that this mechanism is strong and RAND names it twice. Propose it as its own block, with its own review and approval. Add it for the source and the mechanism, not for that cell.

**V-NET-3 structure (flag, out of scope).** The binding path pairs an *inside-the-facility* entry (PACS evasion) with a tap whose credited counters protect *inter-facility* links (NET-03, NET-06, NET-07). It also skips the exit an inside tap needs: recovering the device (V-X-4, where PHY-08 is strong) or radiating its contents (shielding). KEY-01 encrypts weights "in transit inside the enclave", but it is not linked to V-NET-3. These errors pull in opposite directions, so the net effect is unclear. They need a structural review before anyone adds counters to V-NET-3.

### 2.3 V-X-5, weight-scale output through the API: **agree**

RAND's ML-HSM clause, "the weights cannot be extracted via the amount of fine-tuning and inference requests expected throughout the normal lifetime" (R-5271–5274), is per-request information × lifetime. That is the property already credited strong at V-ML-4 through SRV-01, so crediting it again here would be the D28 double count.

The other RAND rate limits do not apply to a production API:

- The per-credential limits and aggregate anomaly detection (SL3) are per-account or detection.
- The 50-account cap (R-4728–4729) is for the internal research interface.
- The SL4 cap of 5% of the weight size a year (R-5033–5034) cannot be sized for a production API. That is why RAND's SL5 bottom line exempts production use (R-2623), and why the SL5 Standard says its own cap assumes outputs much smaller than the model (S-1279–1281).

The sources' real answer is architectural: do not serve the covered model (N-792–794, S-1243), and the toggle already represents that. I found nothing the author missed.

### 2.4 The own model: V-SELF-7, V-SELF-4, V-SELF-8: **agree**

I searched the Novel Recommendations' personnel and AI-insider sections:

- AI agents treated as privileged insiders (N-1857–1858);
- a ban on access to the model's own weights (N-1962–1967), which is AI-11;
- gating with two-party co-sign (N-2035–2047);
- decorrelated review ending at a human adjudicator (N-2080–2084, N-2118);
- simple authorisation devices (N-1240–1276), which counter a compromised workstation, not a persuaded person;
- and the admission that AI control needs research (N-898). The SL5 Standard defers misaligned-AI mitigations (S-180–184).

None of these is a standing barrier that does not end at a human the model can reach. I agree with rejecting AI-11 on V-SELF-4 (the reach step can undo it) and with leaving V-SELF-8 without a strong counter. The one change, dropping NET-08 → V-SELF-8, is in section 1.1.

### 2.5 Where the author was too generous

- The NET-08 covert-channel assumption (section 1.1).
- NET-08 → V-SELF-8 (section 1.1).
- PHY-09's "close" wording and its RAND noise injection (section 1.3).
- Three citations stretch their sources:
  - R-3770–3772 is about side-channel attacks, not air-gap covert channels.
  - S-1328–1330 is about the inter-enclave checkpoint channel, not the air gap.
  - N-1318 ("new tamper-proof technologies may be needed") is about telling maintenance from tampering, not about strength against a seizure.

Otherwise the author was careful. Removing the PHY-09 → V-ML-4 link for its swing was the right call.

---

## 3. The open decision: SL5 without the research controls

**My view: accept option (a), but do not turn "reaches SL5" into a target.**

**It is consistent with RAND.**

- RAND's SL5 table avoids "solutions that require novel research" (R-2517).
- It places the R&D need on production serving (R-2626–2628).
- Its other condition is "assistance from the national security community" (R-2629–2630).
- The SL5 Task Force's architecture is the same: air-gap the catastrophic-risk model and serve weaker ones at SL4 (N-792–794).

So "without research, SL5 only when the model is not served and cooperation is full" is the reading the sources support. Option (b), rejecting NET-08, has no mechanism case behind it.

**It is a knife-edge.** These are OC5 figures for the favourable world, model not served, no research controls, 2026 / 2030:

| Variant | OC5 | SL |
|---|---|---|
| The proposals | 0.188 / 0.197 | 5.00 / 5.00 |
| With my amendments | 0.188 / 0.198 | 5.00 / 5.00 |
| Also removing the KEY-01/HW-04 → V-PHYS-6 double count | 0.192 / **0.202** | 5.00 / **4.99** |
| Also adding PHY-10 guard posts | 0.182 / 0.191 | 5.00 / 5.00 |

The result flips on unrelated items of ±0.01. Some recommendations follow:

- Replace "without them, no world gets near SL5" with assertions that hold either way:
  - served without the research controls is below SL5;
  - the default world without them is below SL5;
  - favourable and not served is "at the edge" (for example, SL ≥ 4.9).
- Do not assert SL5 itself. A test pinned at 5.00 is a new target, and the D28 lesson applies in both directions.
- Intro copy: "SL5 needs a favourable world, plus either the research controls or not serving the covered model, and even then only just".

**State the own-model caveat in the copy.** Without the research controls, the own model holds at AC5 (0.175–0.176) mainly because of the authored propensity of 0.5. The path itself is 0.649 × 0.54 ≈ 0.35. The sources say misaligned-AI defenses are research (S-180–184, N-898). So for the own model, "SL5 without research" rests on an authored assumption, not a source.

---

## 4. Other flags

1. **The Poisoned Chip scenario.** After NET-08, its covert-RF exfiltration step gets lower and lists NET-08 as relevant, purely because of vector granularity. Add a sentence to its `fit_note` saying that NET-08 is not a stopper for this story and that PHY-02 and HW-05 are.
2. **NET-01's `completed_by` rationale** ("with no diode, transfers happen on hand-carried drives") now describes NET-08's job. Change the text only. Swapping the companion would change partial-posture numbers; leave that to the user.
3. **The author's test claim checks out.** On the author's patched copy, `vitest run tests/engine` gives 185/186 passing, and the one failure is the expected calibration target. I did not run the UI or intro suites.
4. **Nothing in the proposals is tuned toward a score.** The one strong link that moves numbers has a sourced mechanism, and the author removed a link that would have swung a level. My PHY-10 suggestion lands on a binding vector, so it should get the same independent review.
