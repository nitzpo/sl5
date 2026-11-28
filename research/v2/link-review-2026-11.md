<!-- Independent second review of the Nov 2026 recalibration's 31 map changes (D28). Written by a reviewer agent; all verdicts applied. Per-link JSON: link-review-2026-11.json. -->
# Second-opinion review: the recalibration's 31 map changes

Scope: `research/scoring-model.md` Part 12, checked against `app/tests/engine/fixtures/approved-map.json` and the current `app/public/data/*.json`. Each change is judged on security merit against RAND RRA2849-1 (`research/rand_full.txt`), the SL5 Standard and the SL5 Novel Recommendations, and on the approved review's own standard (`research/v2/vector-model/review/`, `coverage.md`). I did not run the engine. Per-link reasoning and sources are in `verdicts.json`.

## Counts

| Verdict | Links (31) | Vector records (3) |
|---|---|---|
| keep | 9 | 1 (V-X-5) |
| downgrade (to partial) | 2 | – |
| revert (back to the approved state) | 19 | 1 (V-PHYS-5) |
| other | 1 (HW-05 → V-PHYS-5: add `type_override: probabilistic`) | 1 (V-ML-4: restrict its exit to V-X-5) |

Keep: SRV-01 → V-ML-4, V-X-1, V-X-5; AI-07 → V-ML-4 (the downgrade); DET-01 → V-X-5; PER-02 → V-PHYS-4; PHY-06 → V-PHYS-4; HW-04 → V-X-2; END-01 → V-PHYS-2.

## Links I would change, most important first

1. **HW-04 → V-PHYS-5 (remove), and restore HW-04 to V-PHYS-5's `assumes_defense`.** RAND's Box 5.1 uses "penetration of physical hardware security" as its example of a vector scored *with* its defense in place, and the scores 1/1/1/2/3 already assume HSM-class tamper protection. RAND's SL5 text says FIPS 140-3 L4 "may not be a sufficient requirement", so HW-04 as specified is not beyond what RAND scored. Strong on both V-X-2 and V-PHYS-5 credits one mechanism against the vector and against its own residual. The approved review removed this link for exactly this reason.
2. **PER-06 → V-HUM-5 (revert to partial).** Leadership is the authority that dual authorisation assumes is honest. The approved map deliberately moved PER-06 off the human-intelligence entry vectors onto V-X-1 to avoid counting it twice on the insider path, and this change puts that double count back.
3. **PER-03 → V-HUM-1 (revert).** This is detection, not a barrier: Montes and Hanssen ran for more than a decade inside agencies with insider-threat programmes. This reverses an explicit correction in the approved review ("open by design").
4. **NET-05 → V-NET-1 and V-X-3 (revert both).** A diode does nothing about media, insiders or induced links, and RAND reports about 300 unintended crossings a year on classified networks. Outbound volume is NET-04's job, and NET-05's own `completed_by` says so. The "content-inspected" guard is research-stage according to the SL5 Novel Recommendations. The V-NET-1 change reverses approved correction 1.
5. **SC-08 → V-SUP-1 (revert).** The vector is mostly software and services (SolarWinds, CryptoAG, stolen signing keys), and provenance checks authenticate a vendor that may itself be compromised.
6. **PER-08 → V-SUP-3, KEY-01 → V-ACS-4 (revert).** These reverse approved corrections 3 and 2. The reviewer's reasons (on-site and SaaS vendors, OPM-style credentials; third-party CA and signing roots, which attestation itself depends on) are not answered.
7. **AI-10 → V-SELF-7, AI-02 → V-SELF-4, AI-02 → V-SELF-8 (revert).** These are research-grade (feasibility 40–55, open questions), and the human gate is the very thing V-SELF-7 manipulates. Review of outputs cannot see timing or EM channels, or tell distillation data from legitimate output.
8. **Physical:** PHY-04 → V-PHYS-4 (revert: an IDS is one of the "alert systems" RAND's vector attacks); PHY-04 → V-PHYS-5 (remove: same detect-and-respond mechanism already credited at entry on the same path); PHY-01 → V-PHYS-4 (downgrade: a 24/7-staffed enclave is entered through the electronic ACS); PHY-01 → V-PHYS-6 (revert: delay is not a barrier without response, and PHY-04 is the approved primary).
9. **HW-06 → V-ML-2, V-SELF-6 (revert).** Signing does not make a poisoned dependency benign. A rogue job can run signed binaries, and the SL5 Novel Recommendations require an unsigned-code R&D domain.
10. **PER-02 → V-X-4, KEY-01 → V-X-1 (revert).** TPI fails to the same two-person collusion as PER-06 at reach, and PHY-08 is the carry-out barrier. Attestation does not constrain what an approved job outputs.
11. **Served path:** AI-07 → V-X-5 (downgrade: AI-07 itself says it "detects rather than prevents", and account farms defeat per-account limits); AI-08 → V-ML-4 (remove: a third copy of extraction-query detection). Drop "query budgets" from SRV-01 → V-ML-4's `why`, and re-justify AI-07 → V-ML-4 as output perturbation, so that each mechanism is counted on one stage only.

## What the Part 12 table missed or misstates

- **Completeness.** The table matches the diff exactly: 31 links, no `defense_type` or `type_override` changes, and no edited `why` or `note` on unchanged links. The data before `bbc2c18` equals `approved-map.json`.
- **Not listed:** `approaches.json` changed. The served approach's exit stage became `[V-X-3, V-X-5]`, and its notes were rewritten. Because the exit stage is a union, extraction can "leave" by bulk network egress, and the V-ML-1/V-ML-3 footholds can be metered by API volume controls. V-ML-4's exit should be restricted to V-X-5.
- **The claim "each new or upgraded link carries a note" is false.** Four upgraded links have an empty note ("Strong since the Nov 2026 recalibration: " and nothing after): KEY-01 → V-ACS-4, PER-06 → V-HUM-5, AI-02 → V-SELF-4 and AI-02 → V-SELF-8. Nine new links have no note at all, including the new strong AI-07 → V-X-5.
- **Missing override.** HW-05 → V-PHYS-5 lacks the `type_override: probabilistic` that HW-05's other tamper-evidence links carry.
- **D23 misstates the old record.** It says V-ML-4 "left a floor no counter could pass", but AI-07 strong countered it directly. What the change actually adds is a second multiplicative stage.

## Wider concerns

- **The retired future blocks' strong credits were moved onto ordinary blocks.** 14 of the 22 new or upgraded strongs mirror a strong on FUT-01…05. Those were R&D blocks: a cleared workforce with state counter-intelligence, a sovereign facility, trustworthy AI monitors, a formally verified access stack, and verified hardware at scale. Their credits went to PER-03, PER-06, PER-08, PHY-01, PHY-04, AI-10, AI-02, KEY-01, SRV-01, NET-05, SC-08 and HW-04, which do not have those properties. I keep only one of the 14, SRV-01 → V-X-1, because RAND's SL5 ML-HSM text supports it directly.
- **Approved corrections were reversed without new evidence.** Five changes undo explicit verdicts of the approved review (NET-05 → V-NET-1, KEY-01 → V-ACS-4, PER-08 → V-SUP-3, PER-03 → V-HUM-1, HW-04 → V-PHYS-5), and a sixth restores a double count that the approved map was built to avoid (PER-06 at insider entry). None of the new `why` texts addresses the reviewer's stated reason.
- **Upgrades cluster on the binding vectors.** They concentrate on whatever bound OC5. V-PHYS-4 went from one partial to two strongs and two partials, and extraction gained a whole stage with a strong. D23 and D24 say the goal was to make SL5 reachable. That is a calibration motive, not security evidence.
- **The same mechanism is counted on several stages of one path.** Examples: two-person rules at reach and exit; IDS at entry and reach; budgets and fingerprinting at extraction entry and exit. Stages multiply, so a correlated failure (collusion; evading the sensors once) is credited as two independent barriers.
- **Over-credit compounds with the other new mechanics.** Upgraded probabilistic SL4–5 controls also get design-tier relief, and some get defender-AI relief, so detection-type controls such as PER-03, AI-02 and AI-10 now keep much of a strong effect at OC5.

Even with these changes the honest picture holds: what makes SL5 hard is the residual steps RAND itself scored (V-PHYS-4, V-PHYS-5, V-HUM-1, V-SUP-1), not a lack of strong links.
