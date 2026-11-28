# The four SL5 gaps: what the sources prescribe, and how the catalogue should show it

These are proposals only. Nothing in the repo was edited or committed. Under D28 they need a second agent's review and the user's approval before any data changes. Machine-readable changes are in `proposals.json` in this folder.

Sources:

- RAND RRA2849-1: `research/rand_full.txt`, cited as R-*line*.
- SL5 Standard v0.1: `research/sl5_standard.txt`, cited as S-*line*.
- SL5 Novel Recommendations: `research/sl5_novel.txt`, cited as N-*line*.

Every link was judged on its mechanism against the specific step, using the standard the D28 review applied:

- detection is not a barrier;
- research-grade work is credited only for the mechanism it would provide;
- a mechanism the threat itself bypasses earns nothing;
- one mechanism is not counted on two stages of one path.

## Summary

| Gap | Step | What the sources prescribe | Verdict | Proposed change |
|---|---|---|---|---|
| 1 | V-NET-1, getting across the air gap | RAND SL5's data-transfer regime for the isolated network: rare crossings approved by several people, small encrypted media, at most 50 GB a month in aggregate, and no outside device even in an outage (R-2623–2625, R-5258–5266, R-5383–5385). The SL5 Standard: anything above the enclave bandwidth cap leaves only on encrypted physical media (S-1328–1330). | **(b) Missing, with a modelling fix** | Add block **NET-08 Isolated-Network Data Transfer Regime**. Split V-NET-1 into an entry form (V-NET-1) and an exit form (**V-NET-1X**), both with RAND's score. NET-08 is strong on the exit form only and partial on the entry form. The split alone changes no number. |
| 2 | V-PHYS-5, defeating hardware tamper protection | FIPS 140-3 Level 4, which "may not be a sufficient requirement", plus guidance from national security agencies (R-5276–5277). The Novel Recommendations add that new tamper-proof technology may be needed (N-1318). Guards, supervised access and inspections act at entry. | **(c) Nothing closes it against OC5** | No new link. Notes only, on V-PHYS-5 and on HW-04's `research_note`. |
| 3 | V-X-5, weight-scale output through the API | RAND calls this R&D: serving production models at SL5 needs an ML-specific HSM (R-2626–2628), and RAND's volume limits exempt production use (R-2623). The SL5 Task Force's answer is not to serve the covered model (N-792–794, S-1243). | **(c) An R&D gap by the sources' own account** | No new link. Notes on V-X-5 and the served approach. Making SRV-01 strong here would count one property twice on one path. |
| 4a | V-SELF-7, the model manipulating its operators | The SL5 Standard has no misaligned-AI mitigations yet (S-180–184). Every Novel measure (AI control, decorrelated review, approval gates) ends at a human treated as trusted (N-896–898, N-2082–2084, N-2118–2119). | **(c)** | No link change. Note on V-SELF-7. |
| 4b | V-SELF-4, covert and side channels | RAND SL5 adds noise injection and time delays at external connections (R-5307–5309) and constant inference time (R-5351). The Novel Recommendations add physical side-channel hardening, but say software hardening "may not even be possible" against a model creating a leak on purpose (N-1659–1660). | **(c) for closure.** Optional (b) for completeness | Optional block **PHY-09 Side-Channel Suppression**, with partial links only. It does not close the gap. |

**What this changes**, for the mature full catalogue against OC5 in 2030. These are consequences, not a target:

- Only NET-08 moves anything. The remote approach roughly halves (0.088 → 0.042 in the favourable world, 0.110 → 0.065 in the default world), and so does supply chain.
- Favourable world: SL4.89 → 4.92 served, SL4.99 → 5.00 not served.
- Default world: SL3.95 → 3.97 served, SL4.82 → 4.87 not served.

**Decision needed:** with NET-08, the catalogue **without** the research-required controls reaches SL5 when the model is not served and government cooperation is full. OC5 is held at 0.19–0.20, so only just. This is consistent with RAND, but it breaks the current target that no world reaches SL5 without them. See the [decisions section](#decisions-for-the-user).

---

## What binds today (context, not a target)

I probed the shipped engine read-only. Every block was mature, OC5 and AC5, in the favourable world, 2030, with the model served. The table shows each approach's easiest path:

| Approach | Easiest path | p | Runner-up |
|---|---|---|---|
| remote | V-NET-1 (0.499) → V-ACS-4 (0.354) → V-NET-1 (0.499) | 0.088 | the entry falls back to V-SUP-3 (0.492) |
| physical | V-PHYS-4 (0.642) → V-NET-3 (0.211; skips exfil) | 0.135 | V-PHYS-6 (0.283) → V-PHYS-5 (0.429) = 0.121 |
| served | V-ML-4 (0.178) → V-X-5 (0.744) | 0.132 | — |
| AI insider | V-SELF-7 (0.649) → **V-SELF-8** (0.503) × propensity 0.5 | 0.163 | V-SELF-4 at the exit is 0.494, nearly tied |

Two corrections to the gap list follow from this:

- **V-PHYS-5 is not on the binding physical path.** The physical approach binds on PACS evasion followed by a wiretap (V-PHYS-4 → V-NET-3). Even a perfect V-PHYS-5 counter would leave the physical approach at 0.135.
- **The AI insider's binding exit is V-SELF-8 (self-distilled data), not V-SELF-4.** The two are within 0.01 of each other, so closing either exit alone moves nothing. A strong counter at the reach step, V-SELF-7, is what would move this approach; the next reach vector is V-SELF-6 at 0.296.

V-NET-1 is used **twice on one path**: once at entry and once at exit, multiplied together. The engine has no stage-specific counters (`CounterLink` in `app/src/engine/types.ts`), so any link on V-NET-1 acts on both uses. Gap 1 turns on this.

---

## Gap 1: V-NET-1, digital access to air-gapped networks

### What the sources say

**What RAND scored.** V-NET-1 is a residual that assumes NET-01, and RAND gives it 4 at OC5. The system RAND scored was:

- "a system that is not ethernet-connected but that has lots of communications (e.g., via USB sticks)" (R-3723–3724);
- open to operations that "manipulate insiders into changing network configurations", for example by disrupting a service so that staff end up "connecting debugging devices to a system intended to remain isolated" (R-3730–3733);
- subject to "unintended communication events" about "300 times per year" on classified networks (R-3734–3738);
- a system where "exfiltration from air-gapped networks typically happens over USB drives" (R-3757).

RAND also notes that "leaking the full model weights directly through a side-channel attack is considered by many to be infeasible because of the size of the weights" (R-3770–3772). The vector covers both directions: "Nontrivial access can be used both to penetrate a sensitive system and to exfiltrate information collected" (R-3720–3721).

**What RAND's SL5 prescribes:**

- **Bottom line:** "Except for production use, weights are stored in a completely network-isolated setup … with extremely stringent policies on data transfer that would prevent even those with approved access from being able to take large amounts of data out of the room." (R-2623–2625)
- **Storage alternative A:** "Any extraction of information from the completely isolated network (including USB devices, hard drives, physical documents) must be stringently reviewed and approved by multiple people. It is a rare occurrence. … easy-to-destroy devices that have limited capacity … (at least two orders of magnitude smaller than the capacity to store the full weights). Optical media may be a good candidate … no more than 50GB of data can leave the completely isolated network per month in aggregate across all forms of communication. An important exception is extraction of the weights themselves through an HSM-like device." (R-5258–5264)
- External connections are "approved only for production-critical uses". (R-5326–5328)
- "Security policies are never breached, even if the system is down (e.g., connecting external devices to the completely isolated network to debug a critical production issue)." (R-5383–5385; table R-2607)
- Hardware-level disabling of USB, Wi-Fi, speakers and other interfaces (R-5321–5323), and weekly device inspections (R-5318–5320).
- SL4 adds automated and manual exfiltration testing, "blue-dye testing" (R-5194–5199).

**The SL5 Standard:**

- "External network connections are prohibited." (S-1248)
- "Transfers exceeding the Weight Enclave outbound bandwidth limit must occur via encrypted physical media with appropriate physical safeguards." (S-1328–1330; S-210–211)
- The enclave's hardware bandwidth cap (S-1277–1283).
- No wireless devices (S-1429).

**The Novel Recommendations:**

- Host catastrophic-risk models only on an air-gapped network (N-792–794).
- Build cross-domain solutions with diodes and rate limits so that "total egress can be kept below some safe fraction of model size" (N-902–908).
- "Physical transfers allow data to be exchanged with the outside world" (N-1087).

### Which catalogue controls already cover this

| Prescribed | In the catalogue | Credited on V-NET-1? |
|---|---|---|
| Completely isolated network | NET-01 | Assumed by the residual, so it cannot counter it |
| Hardware-disabled ports, device ban, exit screening | PHY-08 (its scope is "approved media only through controlled transfer") | Partial |
| TEMPEST and shielded racks | PHY-02, HW-05 | Partial |
| Exfiltration (blue-dye) testing | DET-01 | Partial |
| Hardware bandwidth cap on the enclave | NET-04 | No: it is strong on V-X-3, network egress |
| **Rare, multi-person-reviewed crossings on small encrypted media, a 50 GB a month aggregate budget, no outage exceptions** | **None** | — |

### Mechanism against the step

The exit step means getting terabyte-scale weights across the gap. There are four ways to do it:

1. **Sanctioned media.** This is the dominant historical path, and nothing in the catalogue limits it. RAND's budget does: at 50 GB a month, even an "effective" weight size an order of magnitude below the stored size (RAND's own buffer, R-4735–4736) takes months of the *entire* legitimate allowance. Every crossing is reviewed by several people, and media too small to hold the weights force many separate crossings. This is a quantity limit, not detection, and it binds even those with approved access, which is exactly the property RAND's bottom line asks for.
2. **Unsanctioned media.** PHY-08 already closes this route: ports are removed in hardware and devices are banned.
3. **An induced or unplanned network link.** NET-04 caps the enclave boundary, and the no-exception policy removes the induced emergency link RAND describes.
4. **Covert channels.** These run at bits to kilobits per second, which RAND says is too slow for full weights.

So the regime is the primary standing barrier for the main exit route, and complete only together with PHY-08 and NET-04. The engine can express that with `completed_by`.

**It goes beyond what RAND scored.** RAND scored an air-gapped system "with lots of communications". The SL5 regime makes communications rare, reviewed and budgeted. The D28 review used the same test when it removed HW-04 from V-PHYS-5: a counter on a residual is fair only if it goes beyond the defense the score already assumes. Here it does.

**At entry it is only partial.** A volume budget does nothing against penetration, which needs kilobytes. What the regime gives at entry is fewer, staffed, sanitised inbound crossings and no emergency links. An OC5 operation can still ride a sanctioned import, as Stuxnet did, and imported software is the job of SW-01 and SC-07.

**Why the split is needed.** A single V-NET-1 record forces one of two errors:

- Strong on V-NET-1 credits a volume budget against penetration, and the remote path multiplies it twice.
- Partial on V-NET-1 hides the one SL5 measure RAND names first.

Splitting V-NET-1 into an entry record (V-NET-1) and an exit record (V-NET-1X), both carrying RAND's 1/1/2/2/4, lets each direction carry its own counters. I copied all six existing links to both forms, so the split by itself is **exactly score-neutral**. The probe confirms identical numbers in every world.

**Double-counting checks:**

- NET-04 is NET-08's `completed_by` companion, so it is *not* also added as a counter on V-NET-1X. That would count it twice.
- PHY-08 is both a companion and an existing partial on the vector. That follows the shipped convention: NET-01 lists NET-04 and NET-05 as companions, and both also counter V-X-3.
- In the remote and supply-chain paths, V-X-3 and V-NET-1X are alternative exits, so the attacker takes the larger. Crediting NET-04 on one and NET-08 on the other does not multiply anything.
- Blue-dye testing stays with DET-01.

**Stress test against an OC5 operation:**

- To beat the regime, the operation needs colluding reviewers *and* a way around the metered writer, under TPI.
- Or it must carry an unsanctioned drive out, which is the insider approach and V-X-4 (PHY-08 strong).
- Or it must build a network bridge, which still has to get through NET-04's hardware cap on the enclave boundary.
- None of these is the remote approach's "operate across the gap".

The residual risk is collusion, which belongs to the insider approach.

**Not research-required.** RAND says its SL5 table avoids "solutions that require novel research" (R-2517). Two-person-controlled removable-media transfer is classified-network practice. The hard part is organisational: how much research output can leave each month.

**Not government-dependent.** RAND does not tie this measure to the national security community.

### Proposed changes (full JSON in `proposals.json`)

1. **Vector split.**
   - Add **V-NET-1X** "Digital access to air-gapped networks (getting data out)". It has stage `exfil`, RAND's same scores and refs, `assumes_defense: ["NET-01"]` and `ai_shift: 0.5`, plus a transcription note citing R-3720–3723.
   - Rename V-NET-1 "(getting in)" and replace its stage note.
2. **Approaches.** Change the exit stage of `remote` and `supply_chain` from `[V-X-3, V-NET-1]` to `[V-X-3, V-NET-1X]`.
3. **Scenario.** In `poisoned-chip`, the exfiltration step and the scenario's `vectors` list name V-NET-1X. Its number is unchanged.
4. **Link copies.** Copy HW-05, NET-05, DET-01, PHY-02, PHY-06 and PHY-08 onto V-NET-1X, with the same strength and `why`.
5. **New block NET-08 Isolated-Network Data Transfer Regime**, in `blocks-network.json`:
   - `hybrid`; SL first recommended 4, first required 5; `requires: [NET-01]`; `completed_by: [PHY-08, NET-04]` with `standalone_share` 0.6; baseline `not_started`.
   - Counters:
     - **V-NET-1X strong**;
     - V-NET-1 partial (rare, sanitised inbound crossings; no emergency links);
     - V-X-4 partial (the sanctioned media route is budgeted, while PHY-08 stays primary);
     - V-SELF-1 partial (weights only);
     - V-SELF-8 partial (gigabytes fit inside the budget and pass review).
   - **Cost:** $5–25M upfront and $5–20M a year. The upfront figure covers a transfer station per SL5 facility with a metered write-once writer and a sanitisation kiosk (about $1–3M each), plus workflow and audit tooling. The annual figure is 15–50 transfer agents and approvers on 24/7 cover at about $300k loaded, plus media, destruction and audits. The real cost, research output that cannot leave, is not in these numbers.
   - **Lead time:** 6–18 months. It cannot finish before NET-01 and PHY-08 exist, and it is comparable to PHY-08 (6–12) and NET-05 (9–18).
6. **Touch points.**
   - `app/src/model/names.ts`: names for V-NET-1X and NET-08.
   - `app/tests/engine/data-integrity.test.ts`: 38 → 39 RAND-sourced records, or count distinct `source_ref`.
   - The intro's stage figure: the exit stage now shows one RAND vector, while the copy says "RAND scores none".
   - The intro's figures for catalogue size and AI lift (`tests/intro/content.test.ts`).

---

## Gap 2: V-PHYS-5, penetration of physical hardware security

### What the sources say

**The vector.** RAND defines it as defeating "HSMs, smartcards, and other secure cryptoprocessors … difficult but possible … drilling, electromagnetic probing, acid dissolvent, unusual clock signals, freezing, and timing/power attacks". It adds that hardware "will do many unexpected things when fuzzed effectively" and that this is "not beyond the capabilities of skilled state actors" (R-4005–4013). Box 5.1 says that for such a vector "this defense is assumed to exist" (R-1559). V-PHYS-5 therefore assumes KEY-01 and HW-04.

**RAND SL5:**

- For the ML-HSM: "The enclosure conforms to FIPS 140-3 Security Level 4. Conforming to this standard may not be a sufficient requirement, so we recommend receiving specialized guidance from the relevant national security agencies." (R-5276–5277)
- Formal hardware verification of key components (R-5310–5311).
- Multiple armed guards, supervised access for everyone, weekly device inspections (R-5314–5320).
- An irrecoverable key policy (R-5331–5333).

**The SL5 Standard:** "comprehensive tamper protection … extends to all contexts where confidential data exists in plaintext … response mechanisms may include zeroization" (S-1130–1139). The availability of accelerators that meet SL5 hardware requirements is an open question (S-1794).

**The Novel Recommendations:**

- Tamper-proofing "should likely meet FIPS 140-3 Level 4 requirements, though currently existing products are only FIPS 140-2 validated" (N-1172–1173).
- "Only four devices have achieved FIPS 140-2 security level 4 … all of which are HSMs" (N-1297–1299).
- "The entire rack might need a tamper-proof enclosure" (N-1308).
- "New tamper-proof technologies may be needed" (N-1318).

### Mechanism against the step

Every measure the sources name is one of three kinds:

- **The assumed defense itself:** FIPS 140-3 L4-class tamper response (HW-04 and KEY-01). This cannot counter its own residual.
- **The same mechanism class with better quality:** national-security anti-tamper guidance, and rack-scale tamper-proof enclosures, which are research-grade by the Novel Recommendations' own account. Both are delays against hardware in hand. RAND already scored HSM-class protection at 3 for OC5.
- **Access-time controls that act at entry:** guards and PHY-04's armed response, supervised access (PER-02), and inspection (PHY-07, which HW-05 already depends on). These are credited at entry on the same path. D28 removed PHY-04 from V-PHYS-5 for this reason.

The decisive case is V-PHYS-6 → V-PHYS-5: the hardware is seized and carried off. Guards, supervision and inspection no longer apply. A datacentre gives the attacker thousands of identical accelerators to fuzz destructively, and years in which to do it. Against that, even government-grade anti-tamper is a delay, not a standing barrier. A new block with `strong_needs_government` would credit a delay as a barrier. As a partial, it would barely move a vector that is not on the binding path.

### Verdict: (c)

The sources prescribe nothing that closes V-PHYS-5 against an OC5 operation. I propose no new link or block, and two note-only edits that keep a later pass from re-adding the link D28 removed:

- V-PHYS-5 `residual_note`: append the verdict and the sources.
- HW-04 `research_note`: add that RAND's SL5 form also wants national-security guidance beyond FIPS 140-3 L4.

Out of scope but relevant: RAND's SL5 answer to seizure is at entry. RAND wants "multiple armed guards … at all times" (R-5314–5315), while PHY-04 is an armed response force that arrives within 5–15 minutes. A standing on-site guard force is a candidate for V-PHYS-6, not V-PHYS-5. The physical approach's binding steps are V-PHYS-4 (PACS evasion, a RAND residual scored 5 at OC5) and V-NET-3, and neither is one of these four gaps.

---

## Gap 3: V-X-5, weight-scale output through the inference API

### What the sources say

**RAND:**

- "More R&D is needed to enable organizations to support production models while meeting SL5 security requirements. We recommend the development of HSM-like devices with an interface that is specialized for ML applications." (R-2626–2628)
- The volume limits exempt production: "Except for production use" (R-2623).
- The ML-HSM must be built so that "the weights cannot be extracted via the amount of fine-tuning and inference requests expected throughout the normal lifetime of such a device … enforced at the hardware level" (R-5271–5274). But "it does not protect against abuse of legitimate APIs" (R-5283–5284), and "how extraction of weights through gradients and inference results can be prevented" is an open question (R-5302).
- SL3: per-credential inference limits (R-4852–4855), and anomaly detection "across all users for a specific time (so that the onset of an attack using many fictitious users can be detected)" (R-4797–4799).
- SL4: output reconstruction, i.e. noise on logprobs (R-5105–5107), and hardware-enforced limits on output rate of "a certain portion of the size of the weights per year (e.g., 5 percent)" across all connections (R-5033–5034).
- SL5: constant inference time (R-5351).
- Rate-limiting outputs is contested: "some experts argued this is an incredibly useful prevention tool … others claimed that doing so is both ineffective and cannot be done without severe harm to legitimate use" (R-2652–2655).

**The SL5 Standard:**

- "SL5 Network contains no publicly accessible system components" (S-1243).
- Its bandwidth cap "assumes covered models are substantially larger than required outputs crossing the boundary; if this assumption does not hold, alternative controls are required" (S-1279–1281).

**The Novel Recommendations:** "train and host frontier models that pose a catastrophic risk exclusively on an air-gapped network. Serve customer inference with weaker models … at SL4." (N-792–794)

### Mechanism against the step

A production API emits far more bytes a year than the weights contain. So a raw volume cap, such as RAND's SL4 5% a year or NET-04, cannot be sized for production. RAND exempts production for exactly that reason, and the SL5 Standard says its cap assumes small outputs.

What limits weight-scale extraction through a production API is information per response times lifetime responses. The ML-HSM's design target is that this product stays below what the weights hold. Its per-response part (tokens only, no logits) is **already credited strong at V-ML-4** through SRV-01, on the same path.

Making SRV-01 strong at V-X-5 too would credit the one ML-HSM property at both stages of the served path. That is the double count D28 named ("budgets and fingerprinting at extraction entry and exit"). AI-07's aggregate detection is detect-then-block, and D28's downgrade stands.

### Verdict: (c)

By the sources' own account, this is an R&D gap. Their prescription is architectural: do not serve the SL5-covered model. The tool already represents that with the "model served externally" toggle; with it off, the served approach does not exist. I propose no link or block, and two note-only edits:

- V-X-5 `stage_note`: why the vector stays without a strong counter.
- The `served` approach notes: the sources' answer is not to serve the covered model.

---

## Gap 4: V-SELF-7 and V-SELF-4 (and V-SELF-8), the lab's own model as insider

### What the sources say

**The SL5 Standard:** "this revision does not include mitigations specific to misaligned AI, though future revisions will likely address this threat class more directly" (S-180–184).

**RAND** addresses human attackers. Its AI-specific vectors are attacks through the model, not by it.

**The Novel Recommendations:**

- Apply "similar security procedures to internally deployed untrusted AI agents as are applied to privileged-access human insiders" (N-1857–1858).
- Access agreements "up to and including full human oversight" (N-1954).
- Behavioural monitoring that auto-gates, rate-limits or requires "two-party co-sign" (N-2035).
- Decorrelated review "plus human expert validation for the highest-risk changes" (N-2080–2084), cited against models that "adopt coercive tactics like extortion" (N-2090–2093).
- AI-control ideas "rely on weaker, more trusted AI models … and involving human monitors … More work should be done to research and develop these techniques" (N-895–898).
- "humans remain the adjudicator-of-record for highest-risk changes" (N-2118–2119).

**On covert channels:**

- Novel: harden side channels "targeting … an AI trying to exfiltrate itself or establish a channel to the outside … acoustic, power, RF, and light … caches and timing" (N-1634–1639). But "In the context of preventing an AI from establishing a covert channel, this approach may not even be possible, as an AI may deliberately create a leak" (N-1659–1660). The answer the Novel Recommendations give is to "physically attenuate or drown out all possible leakages" (N-1675–1677).
- RAND SL5: noise injection and time delays on external connections (R-5307–5309), and constant inference time (R-5351).
- The SL5 Standard: "Advanced AI models could potentially modulate EM emissions for covert communication" (S-915), so shielded racks are required (S-918–920), and it calls for "monitoring for steganography" (S-1291–1292).
- The cross-domain channel "could be used to exfiltrate or distill the model weights" (N-880).

### Mechanism against the steps

**V-SELF-7.** The step persuades, deceives or pressures the humans who approve things. Every sourced measure ends at a trusted human:

- the AI-10 control protocol escalates to human auditors;
- AI-02's decorrelated review ends in human expert approval;
- PER-06 adds a second human approver;
- AI-04's agreements escalate to full human oversight.

Even assuming AI-10's research succeeds, AI control treats the human auditor as trusted, and V-SELF-7 attacks exactly that trust. That is a mechanism the threat bypasses, so the D28 reverts stand.

The Novel Recommendations' "simple devices" for authorisation (N-1240–1282) counter a compromised workstation misrepresenting a request, not a persuaded human. Nothing in the sources removes approval authority from the people who consume the model's outputs, so I propose nothing of that kind.

**V-SELF-4.** The vector's payloads are keys and signals, a few hundred bits. Any output the model influences can carry that many bits, so no capacity limit short of releasing no outputs closes it.

- Shielding (PHY-02, HW-05) closes radiated EM.
- Noise injection, time delays and LED and acoustic masking degrade timing, optical and acoustic channels. They are missing from the catalogue (see PHY-09).
- Steganography in permitted outputs is left to detection: AI-02, AI-10, and "monitoring for steganography".
- Even if AI-02's research succeeds, it reads only outputs and actions.

I considered AI-11 ("the model holds no keys, so a covert channel has little worth leaking") and rejected it. On the binding path the reach step is operators relaxing controls, which can hand the model exactly what AI-11 withholds.

**V-SELF-8, the binding exit.** The SL5 Standard minimises what leaves the enclave: "stripping thinking tokens … exfiltrating high-level experiment plans to be implemented by less capable models" (S-1287–1288). The Novel Recommendations' cross-domain AI monitors are research-grade (N-898). The NET-04 note already says self-distilled data fits under the cap. NET-08's budget and review give a partial, since gigabytes of plausible research output fit inside 50 GB a month. Nothing is strong.

### Verdict: (c) for both. Optional (b), PHY-09, for completeness only

The sources prescribe nothing that is a standing barrier to V-SELF-7, V-SELF-4 or V-SELF-8 at AC5. I propose:

- **V-SELF-7 `stage_note`**, note only.
- **Optional block PHY-09 Side-Channel Suppression (Timing, Optical, Acoustic)**, in `blocks-physical.json`. It covers RAND SL5's noise and time delays and constant inference time, plus the Novel Recommendations' LED masking, cable shielding and acoustic and power noise. None of these is in the catalogue today, although two of them appear in RAND's SL5 table (R-2539–2540, R-2569).
  - Links, all partial: V-SELF-4, V-NET-1X and V-NET-2 (the non-EM channels the existing EM-only links leave).
  - `hybrid`, SL 5/5; `completed_by: [PHY-02]` with `standalone_share` 0.7; not research-required.
  - **Cost:** $5–30M upfront and $2–20M a year. Facility work is cheap; the boundary FPGA work and the compute overhead of constant-time inference dominate. The overhead is small if the covered model is internal only and large if it is served at scale. The figures are directional.
  - **Lead time:** 6–18 months, comparable to HW-05.
  - **Effect:** none on any binding number. Each link lands where the three-rung ladder is already full or the vector is not binding. Its value is that the catalogue then shows RAND's SL5 side-channel measures.

I removed one link from PHY-09 that I had drafted: V-ML-4 partial, for constant inference time. For a frontier LLM, weight-dependent timing carries a negligible share of what extraction needs. Yet that one link lifted the default-world, served, 2030 full catalogue from SL3.97 to SL4.78. It is a weak mechanism on a binding vector that would swing the result by most of a level, which is the pattern D28 warns about. The measure stays in PHY-09's description.

---

## Decisions for the user

1. **SL5 without the research controls, when not served and with full government help.** With NET-08, the full catalogue minus the seven research-required controls reaches SL5 in the favourable world with the model not served: OC5 0.188 in 2026 and 0.197 in 2030, so only just.

   | Without the research controls, favourable world | 2026 | 2028 | 2030 |
   |---|---|---|---|
   | Today, not served | 4.87 | 4.84 | 4.83 |
   | With these proposals, not served | **5.00** | **5.00** | **5.00** |
   | With these proposals, served | 3.87 | 3.78 | 3.74 |

   This breaks `calibration.test.ts` ("without them, no world gets near SL5") and the intro's level-demo tests.

   On the sources it is *correct*. RAND's R&D call is about serving production models (R-2626–2628), its SL5 table avoids "solutions that require novel research" (R-2517), and its other SL5 condition, national-security help, is the favourable world. This is D24's open question 5 again ("Accept, or make the research controls load-bearing in every world?").

   There are two honest options:
   - (a) Accept it. Restate the target as "without research controls, SL5 only with the model not served and full cooperation". Update the test and the intro copy.
   - (b) Reject NET-08.

   Marking NET-08 `research_required` to keep the test green would be tuning to a target (the D28 lesson), and I do not recommend it.

2. **Stories.** Neither Proactive nor Crash schedules NET-08, so their numbers do not change. `scripts.test.ts` passes on the patched copy. If NET-08 joins the SL5 build alongside NET-01, both stories need re-checking against the "80–90% SL4 by 2030" target.

3. **The split.** It is a modelling change that shows a 39th RAND record for RAND's 38 vectors. The alternative, NET-08 as a partial on an unsplit V-NET-1, is safe, but it hides the measure RAND puts first.

## Effect on the mature full catalogue (OC5; probe, read-only)

| World, model | Year | SL before → after | OC5 campaign before → after | Binding afterwards |
|---|---|---|---|---|
| Favourable, served | 2026 | 4.93 → 4.96 | 0.223 → 0.213 | physical 0.135, served 0.132 |
| Favourable, served | 2030 | 4.89 → 4.92 | 0.239 → 0.226 | same |
| Favourable, not served | 2030 | 4.99 → 5.00 | 0.203 → 0.178 | physical 0.135 |
| Default, served | 2030 | 3.95 → 3.97 | 0.313 → 0.301 | served 0.180, physical 0.158 |
| Default, not served | 2030 | 4.82 → 4.87 | 0.269 → 0.246 | physical 0.158 |

Only NET-08 moves these numbers. The split is neutral, and PHY-09 changes only the default-world own-model figure (0.179 → 0.175).

## Considered and rejected

| Link | Why not |
|---|---|
| NET-08 strong on an unsplit V-NET-1 | It would credit a volume budget against penetration, twice on the remote path. |
| NET-04 → V-NET-1X partial | NET-04 is already NET-08's companion for that credit, so this would count it twice. |
| NET-05 or PHY-08 → V-NET-1X strong | A diode touches none of the media, insider or link sub-paths (D28). PHY-08 leaves the approved-media route open by design. |
| PHY-07, PER-02 or PHY-04 → V-PHYS-5 | PHY-07 is the inspection that HW-05 already depends on. PER-02 and PHY-04 are credited at entry on the same path. None of them helps once the hardware has been seized. |
| New national-security anti-tamper block, strong with government, on V-PHYS-5 | It is the same delay mechanism RAND scored, and against many seized devices and years it stays a delay. |
| SRV-01 or AI-07 → V-X-5 strong; NET-04 → V-X-5 | Respectively: a double count with V-ML-4; detect-then-block; RAND exempts production use. |
| AI-10 or PER-06 → V-SELF-7 strong | The trusted human is the target, so the threat bypasses the mechanism. |
| AI-02 → V-SELF-4 strong; AI-11 or NET-08 → V-SELF-4 | AI-02 is blind to timing and EM channels. AI-11 is undone by the reach step. A volume budget does not bind key-sized payloads. |
| PHY-09 → V-ML-4 partial | Negligible channel, large score swing (see Gap 4). |

## How this was checked

- **Engine probes.** The shipped engine was run read-only with the proposals overlaid in memory (`../probe/overlay2.ts`, `../probe/noresearch.ts`).
- **Test suite.** I applied the proposals to a scratch copy of `app/` (`../appcopy`, using `../build/apply.py`) and ran the full suite there: 429 of 436 tests pass. The seven failures are all expected touch points:
  - the research-controls target (decision 1) and its two intro equivalents;
  - plain names for NET-08 and PHY-09 (`tests/ui/model.test.ts`);
  - the intro's catalogue counts and AI-lift grouping;
  - the intro's stage-figure copy.
- **Invariants.** Data integrity, monotonicity, the probe fixture, review mechanics and the stories all pass.
- **Review.** I wrote these links myself, so under D28 they need an independent reviewer. The links most worth challenging are NET-08 → V-NET-1X strong and NET-08's partials on V-X-4 and V-SELF-8.
