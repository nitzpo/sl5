"""Apply the approved B1 gap changes, with the independent review's amendments,
to app/public/data. Reads each file from git HEAD so it can be re-run.

usage: python3 -I apply_final.py /home/user/sl5
"""
import json
import subprocess
import sys

ROOT = sys.argv[1]
DATA = "app/public/data"


def head(f):
    out = subprocess.run(["git", "-C", ROOT, "show", f"HEAD:{DATA}/{f}"], capture_output=True, check=True, text=True)
    return json.loads(out.stdout)


def save(f, x):
    with open(f"{ROOT}/{DATA}/{f}", "w") as fh:
        fh.write(json.dumps(x, indent=2, ensure_ascii=False) + "\n")


vectors = head("vectors.json")
approaches = head("approaches.json")
scenarios = head("scenarios.json")
BFILES = ["blocks-ai-specific.json", "blocks-machine.json", "blocks-network.json", "blocks-personnel.json", "blocks-physical.json", "blocks-supply-chain.json"]
bfiles = {f: head(f) for f in BFILES}


def V(vid):
    return next(v for v in vectors if v["id"] == vid)


def A(aid):
    return next(a for a in approaches if a["id"] == aid)


def B(bid):
    for bl in bfiles.values():
        for b in bl:
            if b["id"] == bid:
                return b
    raise KeyError(bid)


def link(bid, vid):
    return next(c for c in B(bid)["counters"] if c["vector_id"] == vid)


def insert_after(lst, pred, item):
    i = next(k for k, x in enumerate(lst) if pred(x))
    lst.insert(i + 1, item)


GAP = "Nov 2026 gap review"

# ---------------------------------------------------------------------------
# 3. Split V-NET-1 into V-NET-1 (entry) and V-NET-1X (exit)
# ---------------------------------------------------------------------------
v1 = V("V-NET-1")
v1["name"] = "Digital access to air-gapped networks (getting in)"
v1["description"] = "Penetrating an isolated network: on removable media carried in, through a manipulated insider, or over an induced or unplanned network link."
v1["stage_note"] = (
    "Entry form: penetrating the isolated network. RAND scores one vector for both directions "
    "('Penetrating and exfiltrating', rand_full.txt L3723); the exit form is V-NET-1X, with the same score. "
    f"Split in the {GAP} so that a control that works in one direction only is credited only in that direction."
)

v1x = {
    "id": "V-NET-1X",
    "category": v1["category"],
    "category_name": v1["category_name"],
    "name": "Digital access to air-gapped networks (getting data out)",
    "source": "rand",
    "rand_feasibility": dict(v1["rand_feasibility"]),
    "rapidly_changing": v1["rapidly_changing"],
    "description": "Getting data out of an isolated network once inside it: on removable media, through covert channels, through a manipulated insider or over an induced emergency connection.",
    "source_ref": v1["source_ref"],
    "appendix_a_ref": v1["appendix_a_ref"],
    "stage": "exfil",
    "stages_skipped": [],
    "headline": v1["headline"],
    "stage_note": (
        "Exit form of V-NET-1, with the same RAND score. RAND scores one vector for both penetrating and "
        "exfiltrating isolated networks; it is split so that a control that works in one direction only, such as "
        "a budget on what leaves, is credited only in that direction."
    ),
    "assumes_defense": list(v1["assumes_defense"]),
    "ai_shift": v1["ai_shift"],
    "ai_shift_basis": v1["ai_shift_basis"],
    "split_from": "V-NET-1",
    "transcription_note": (
        f"Split from V-NET-1 ({GAP}). RAND: 'Nontrivial access can be used both to penetrate a sensitive system "
        "and to exfiltrate information collected' (rand_full.txt L3720-3721); the vector text covers 'penetrating "
        "and exfiltrating information' (L3723). Both forms carry RAND's 1/1/2/2/4, source_ref and appendix ref, "
        "and must stay identical in those (tests/engine/data-integrity.test.ts)."
    ),
}
insert_after(vectors, lambda v: v["id"] == "V-NET-1", v1x)

# Approaches: the exit stage uses the exit form; notes rewritten, not appended.
rem = A("remote")
rem["stages"]["exfil"] = ["V-X-3", "V-NET-1X"]
rem["notes"] = (
    "Classic foothold, escalate, exfiltrate. With NET-01 deployed, the code and credential vectors are countered, "
    "but bridging the air gap remains: V-NET-1 (residual) at entry and its exit form V-NET-1X at exfil, both with "
    "RAND's score, so neither stage falls below them: the reviewer's floor falls out of the structure. The two "
    f"forms are one RAND vector, split in the {GAP} so a one-direction control (NET-08's budget on what leaves) "
    "is credited only on the way out. Planted USB (V-PHYS-2) and off-site laptops (V-PHYS-3) are entry here "
    "because the operator then works remotely."
)
sup = A("supply_chain")
sup["stages"]["exfil"] = ["V-X-3", "V-NET-1X"]
sup["notes"] = (
    "A compromised product, package or component gives a foothold inside the trusted boundary, including behind "
    "an air gap. Kept staged: an implant still has to reach the weights and get them out, by network egress "
    "(V-X-3) or across the air gap (V-NET-1X: media, covert channels or an induced link). An implant with its own "
    "transmitter is stopped by shielding (PHY-02, HW-05), not by the transfer regime's media budget (NET-08)."
)

# Scenario: the Poisoned Chip's exit is the exit form.
chip = next(s for s in scenarios if s["id"] == "poisoned-chip")
chip["vectors"] = ["V-ML-2", "V-SUP-1", "V-NET-1X"]
next(st for st in chip["steps"] if st["phase"] == "Exfiltration")["vector_ids"] = ["V-NET-1X"]
chip["fit_note"] = (
    "HW-04 is a misfit stopper: chip tamper protection detects physical attack in operation, not fab-time "
    "implants. The covert RF exfiltration is V-NET-1X (the exit form of V-NET-1), so shielding (PHY-02, HW-05) "
    "carries it. The transfer regime (NET-08) counters the same vector but is not a stopper for this story: it "
    "budgets media crossings, and this implant transmits without any, so PHY-02 and HW-05 are the stoppers."
)

# Link copies for the split. Shielding acts only on the way out: HW-05 and PHY-02
# move from the entry record to the exit record (the review's follow-up).
for bid in ("HW-05", "PHY-02"):
    c = link(bid, "V-NET-1")
    c["vector_id"] = "V-NET-1X"
    c["note"] = (
        f"Exit form only ({GAP}): shielding contains channels out of the isolated network, so this link "
        "moved from the entry form V-NET-1 to V-NET-1X."
    )

for bid in ("NET-05", "DET-01", "PHY-06"):
    c = link(bid, "V-NET-1")
    copy = {k: v for k, v in c.items()}
    copy["vector_id"] = "V-NET-1X"
    copy["note"] = ((c.get("note", "") + " ") if c.get("note") else "") + f"Copied from V-NET-1 by the split ({GAP}); no strength change."
    insert_after(B(bid)["counters"], lambda x: x["vector_id"] == "V-NET-1", copy)

# ---------------------------------------------------------------------------
# 2. PHY-08: the sanctioned media route is NET-08's; its exit link rests on what PHY-08 adds
# ---------------------------------------------------------------------------
p8 = B("PHY-08")
assert "approved media only through controlled transfer" in p8["description"]
p8["description"] = p8["description"].replace(
    "approved media only through controlled transfer", "approved media only through the transfer regime (NET-08)"
)
insert_after(
    p8["counters"],
    lambda x: x["vector_id"] == "V-NET-1",
    {
        "vector_id": "V-NET-1X",
        "strength": "partial",
        "why": "No phones or other devices in the room to receive a covert RF or acoustic signal from an infected machine: the bridge AirHopper-class attacks need (rand_full.txt L3784-3786).",
        "note": (
            f"What PHY-08 adds on the way out beyond completing NET-08 ({GAP}). Its device ban and port removal "
            "also close the unsanctioned media route, but that is credited once, as NET-08's completed_by "
            "companion, not again on this rung."
        ),
    },
)

# ---------------------------------------------------------------------------
# 1. NET-08, the isolated-network data-transfer regime (review amendments applied)
# ---------------------------------------------------------------------------
net08 = {
    "id": "NET-08",
    "name": "Isolated-Network Data Transfer Regime",
    "category": "network",
    "summary_group": "network_isolation",
    "description": (
        "Every outbound crossing of the air-gapped SL5 Network's outer boundary, and every inbound crossing on "
        "media, goes through a staffed transfer station. Transfers are rare, logged and approved by more than one "
        "person. They use encrypted, write-once media of limited capacity (at least two orders of magnitude "
        "smaller than the weights), against an aggregate outbound budget across all forms of transfer (RAND: no "
        "more than 50 GB a month), enforced by a metered writer. Inbound media are scanned and sanitised before "
        "they cross; inbound network data still comes only through the one-way diode (NET-05). No outage "
        "justifies connecting an outside device to the isolated network (RAND SL5: security is prioritised over "
        "availability). Weights leave the isolated network only inside an ML-specific HSM (SRV-01). Checkpoint "
        "moves between Weight Enclaves inside the SL5 Network are encrypted media under custody (KEY-01, CUS-01), "
        "not this channel. Very strong on paper, and operationally harsh: research results, incoming data and "
        "every outage fix all go through one small, slow, staffed channel."
    ),
    "current_state": {
        "summary": (
            "Two-person-controlled removable-media transfer with designated transfer officers is standard on "
            "classified networks. The DoD banned USB media after agent.btz reached classified networks in 2008, and "
            "restricted write-capable drives on classified computers after the 2010 SIPRNet disclosures. No frontier "
            "lab runs an isolated network, so none runs this regime. No network is publicly known to enforce an "
            "aggregate monthly budget sized against a single multi-terabyte asset."
        ),
        "deployed_by": ["government_scif"],
        "baseline_state": "not_started",
    },
    "dimensions": {
        "technical_feasibility": {
            "value": 85,
            "notes": "Procedures, staffed transfer stations, write-once optical media and a metered writer are established technology; the hard part is living with the budget.",
            "trajectory": "stable",
        },
        "time_to_deploy_months": {
            "min": 6,
            "max": 18,
            "notes": "Covers the transfer stations, vetting and staffing transfer agents, media and sanitisation tooling, and defining which transfers are allowed. In practice it cannot finish before the isolated network (NET-01) and hardware port removal (PHY-08) exist. Comparable to PHY-08 (6-12) and NET-05 (9-18).",
        },
        "cost": {
            "upfront_millions": {"min": 5, "max": 25},
            "annual_ongoing_millions": {"min": 5, "max": 20},
            "notes": "Upfront: a transfer station per SL5 facility with a metered optical writer and a sanitisation kiosk (about $1-3M each with engineering, for a few facilities), plus workflow and audit tooling. Ongoing: 24/7 transfer agents and approvers (roughly 15-50 FTE across facilities at about $300k loaded), media, destruction and audits. Not counted: research output that cannot leave, and outages that must be fixed without outside devices.",
        },
        "vendor_dependency": {
            "value": 15,
            "key_vendors": ["optical_media", "cross_domain_solution_vendor"],
            "notes": "Commodity write-once media and writers; sanitisation tools from CDS vendors; the metered writer is simple custom hardware.",
        },
        "supply_scarcity": {
            "value": 30,
            "bottleneck": "Transfer agents trusted with SenL-5 access",
            "notes": "Staff with classified-network transfer experience exist but are few.",
        },
        "organizational_readiness": {
            # Set low on purpose (user, Nov 2026: "sounds very strong but not
            # necessarily plausible"). 10 is the catalogue's floor, NET-01's.
            "value": 10,
            "barriers": [
                "researcher_productivity_impact",
                "outage_response_constraints",
                "cultural_resistance",
                "transfer_latency",
            ],
            "notes": (
                "Very strong on paper, but it may not be plausible at a frontier lab, because it is operationally "
                "harsh. Results and logs that need to leave, datasets and tools that come in on media, and every "
                "outage fix all go through one small, slow, staffed channel, and nobody can plug in a debugger "
                "when the cluster is down. Researchers cannot move results out at will. It is NET-01's cultural "
                "problem, only sharper, so it gets NET-01's score, the lowest in the catalogue. The engine reads "
                "it through organisational transformation: a reluctant organisation gets less out of the block "
                "(about a fifth less at the app's default), a committed one gets all of it. Its counter links "
                "are judged on mechanism and are not lowered for this."
            ),
        },
    },
    "defense_type": "hybrid",
    "sl_requirement": {"first_recommended": 4, "first_required": 5},
    "adversary_exploitation": {
        "oc_threshold_to_exploit": 4,
        "ai_oc_shift": 0.5,
        "exploit_narrative": "Without a transfer regime, an air gap is crossed whenever someone needs to cross it: drives carry results out and tools in, and an outage invites a debugging laptop. That is the system RAND scored at 4 for OC5, 'not ethernet-connected but [with] lots of communications (e.g., via USB sticks)'. Stuxnet and agent.btz crossed exactly these paths.",
    },
    "dependencies": {
        "requires": ["NET-01"],
        "enhances": ["NET-01", "CUS-01"],
        "enabled_by": [],
        "completed_by": {
            "blocks": ["PHY-08", "NET-04", "PHY-02"],
            "standalone_share": 0.6,
            "why": (
                "The regime governs the sanctioned crossing only. With ports and personal devices still live "
                "(PHY-08), media bypass the station; without the hardware cap on the enclave boundary (NET-04), an "
                "induced or unplanned network link carries what the station would have refused; without TEMPEST "
                "shielding (PHY-02), an implant with its own transmitter needs no media at all."
            ),
        },
    },
    "defense_in_depth": {"layer_contributions": ["network_boundary", "access_control"], "shared_dependencies": []},
    "open_questions": [
        {
            "question": "Can frontier research live with it: results leaving at tens of gigabytes a month, datasets and tools arriving on sanitised media, and outages fixed without outside devices?",
            "uncertainty_level": "high",
            "impact_if_resolved_negatively": "The budget gets raised or exceptions appear, and every exception weakens the volume barrier against weight-scale transfer. This is why the block is scored as one of the hardest cultural changes in the catalogue.",
        },
        {
            "question": "How do distilled or released models leave, when they exceed the budget?",
            "uncertainty_level": "medium",
            "impact_if_resolved_negatively": "RAND's answer is only inside an ML-specific HSM (SRV-01). Until one exists, a release path is a large sanctioned crossing.",
        },
        {
            "question": "What if the covered model is served without an ML-specific HSM (SRV-01)?",
            "uncertainty_level": "medium",
            "impact_if_resolved_negatively": "Then deployment is a sanctioned weight-scale crossing outside this regime. The served approach already scores that production copy on its own, so no number is wrong, but this block does not protect it.",
        },
        {
            "question": "Can multi-person review recognise data hidden inside legitimate transfers?",
            "uncertainty_level": "high",
            "impact_if_resolved_negatively": "Review then bounds only volume, and low-volume payloads such as keys and self-distilled data pass.",
        },
        {
            "question": "The metered writer is the one place where data crosses. What stops it being compromised in the supply chain, or simply miscounting?",
            "uncertainty_level": "medium",
            "impact_if_resolved_negatively": "A tampered writer lifts the budget without anyone noticing. It should be a simple device that can be scanned and verified (the Novel Recommendations' simple-device argument, sl5_novel.txt L1253-1265), and its counts cross-checked against the physical media issued and destroyed.",
        },
        {
            "question": "If a lab trains across facilities, checkpoints move between Weight Enclaves on encrypted media often. Is that the large sanctioned crossing?",
            "uncertainty_level": "medium",
            "impact_if_resolved_negatively": "The SL5 Standard's network has no external connections but may span several facilities (sl5_standard.txt L1248-1250). Moves between its enclaves are outside this budget by design and rest on KEY-01 and CUS-01; if they are frequent and weight-scale, they are the obvious target.",
        },
    ],
    "real_world_parallels": [
        {
            "description": "After agent.btz spread from a USB drive into US classified networks (Operation Buckshot Yankee), the DoD banned removable media on its networks; after the 2010 SIPRNet disclosures it ordered write capability disabled on classified computers.",
            "source": "Public reporting; W. Lynn, 'Defending a New Domain', Foreign Affairs, 2010",
            "year": 2010,
        },
        {
            "description": "Stuxnet crossed the Natanz air gap on removable media carried by contractors, the sanctioned-crossing path a transfer regime controls.",
            "source": "Stuxnet analysis",
            "year": 2010,
        },
    ],
    "counters": [
        {
            "vector_id": "V-NET-1X",
            "strength": "strong",
            "why": "Every sanctioned crossing is rare, approved by several people and written to small encrypted media against an aggregate budget of tens of gigabytes a month, so weight-scale data cannot leave through it, even with approved access (RAND SL5 storage alternative A).",
            "note": (
                "Exit only: a volume budget does nothing against penetration. RAND SL5 storage alternative A "
                "(rand_full.txt L5258-5264); the SL5 Standard prohibits external connections (sl5_standard.txt L1248). "
                "Strong together with its companions: the device ban and hardware-removed ports (PHY-08) close the "
                "unsanctioned media route, the enclave cap (NET-04) bounds an induced network link, and shielding "
                "(PHY-02) closes RF channels. On covert channels (RAND L3757-3765): software-induced ones (CASPER's "
                "ultrasound, SATA and memory-bus radio) run at bits to kilobits per second, too slow for weights; a "
                "supply-chain implant with a purpose-built transmitter is not slow, and shielding, not this budget, "
                "closes it. This goes beyond what RAND scored, since RAND's V-NET-1 score describes an isolated "
                "system with 'lots of communications (e.g., via USB sticks)' (L3723-3724)."
            ),
        },
        {
            "vector_id": "V-NET-1",
            "strength": "partial",
            "why": "Inbound crossings are rare, staffed, scanned and approved, and no outage justifies connecting an outside device, which removes the induced emergency link RAND describes.",
            "note": "Partial at entry: an OC5 operation can ride a sanctioned import, as Stuxnet did, and imported software is the job of SW-01 and SC-07. Blue-dye exfiltration testing is credited to DET-01, not here.",
        },
        {
            "vector_id": "V-X-4",
            "strength": "partial",
            "why": "The only sanctioned way to carry data out is small, encrypted, logged media under a monthly budget enforced by a metered writer, so an approved insider cannot take weight-scale data out through it.",
            "note": (
                "Credited for the budget, the metered writer and the media's small capacity only, not for its "
                "multi-person approval: approvers can collude, and two-person integrity (PER-02) and dual "
                "authorisation (PER-06) already take that credit on the insider path. PHY-08 stays the primary "
                "barrier because it closes the unsanctioned routes; this block closes the sanctioned one."
            ),
        },
        {
            "vector_id": "V-SELF-1",
            "strength": "partial",
            "why": "Weights cannot leave the isolated network through a crossing budgeted at tens of gigabytes a month.",
            "note": "Weights only, like NET-04 on this vector. No link on self-distillation (V-SELF-8): 50 GB a month is about ten billion tokens, so the budget does not bound distillation data, and review cannot tell it from legitimate output (D28).",
        },
    ],
}
insert_after(bfiles["blocks-network.json"], lambda b: b["id"] == "NET-07", net08)

# NET-01: the rationale's text only (companions unchanged).
n1 = B("NET-01")["dependencies"]["completed_by"]
n1["why"] = (
    "An air gap is only as good as how data crosses it. With no diode, inbound data has no controlled, one-way "
    "path, so crossings get improvised; with no bandwidth cap, one breach exfiltrates the weights at line rate; "
    "with remote management still live, the BMC is a route in that bypasses the perimeter entirely. Media carried "
    "across the gap are governed by the transfer regime (NET-08), which builds on this block."
)

# ---------------------------------------------------------------------------
# 4. PHY-09, narrowed to the Novel Recommendations' physical measures
# ---------------------------------------------------------------------------
phy09 = {
    "id": "PHY-09",
    "name": "Physical Side-Channel Suppression (Optical, Acoustic, Power)",
    "category": "physical",
    "summary_group": "physical_facility",
    "description": (
        "Attenuates or drowns out the physical leakage that TEMPEST shielding does not cover, in the red zones: "
        "status LEDs masked or removed, display cables shielded, and acoustic and power-line noise generators "
        "where attenuation is not enough (SL5 Novel Recommendations). It complements TEMPEST shielding (PHY-02, "
        "HW-05), which covers radiated EM. It degrades these channels rather than closing them: a model that "
        "creates a leak on purpose may still find one."
    ),
    "current_state": {
        "summary": "TEMPEST shielding is standard in classified facilities, and masking LEDs, shielding cables and sound masking are known practice there. We know of no AI datacentre that masks equipment LEDs or runs acoustic or power noise generation in its machine halls.",
        "deployed_by": ["government_scif"],
        "baseline_state": "not_started",
    },
    "dimensions": {
        "technical_feasibility": {
            "value": 85,
            "notes": "Attenuation, LED masking, shielded cables and noise generation are established. Noise generation has side effects (it drowns legitimate signals on the same channel and wastes power), and against a model that creates a leak on purpose the Novel Recommendations doubt any hardening is complete (sl5_novel.txt L1659-1660).",
            "trajectory": "stable",
        },
        "time_to_deploy_months": {
            "min": 6,
            "max": 12,
            "notes": "Facility work: surveying every LED, cable run and acoustic path in the red zones, then masking, shielding and installing noise generators. Quicker where it is built in with PHY-01 and PHY-02. Comparable to PHY-08 (6-12).",
        },
        "cost": {
            "upfront_millions": {"min": 1, "max": 10},
            "annual_ongoing_millions": {"min": 0.5, "max": 2},
            "notes": (
                "Facility-scale figures for a few SL5 facilities, scaled from classified-facility practice. Masking "
                "or removing LEDs and fitting shielded display cables costs little in materials but is labour across "
                "every rack, switch and console in the red zones (hundreds of thousands of dollars per facility). "
                "Acoustic masking and power-line noise generation are priced per zone and per circuit, roughly "
                "$0.1-1M per facility. A TEMPEST engineer's survey of each zone adds a few hundred thousand "
                "dollars. Ongoing: re-surveys after hardware changes, maintenance and power for the noise "
                "generators. Directional: no AI datacentre has published a figure."
            ),
        },
        "vendor_dependency": {
            "value": 25,
            "key_vendors": ["tempest_engineer", "acoustic_masking_vendor"],
            "notes": "Specialist facility work with commodity materials.",
        },
        "supply_scarcity": {
            "value": 30,
            "bottleneck": "TEMPEST engineers",
            "notes": "The expertise exists in government facilities; it is the same small pool PHY-02 draws on.",
        },
        "organizational_readiness": {
            "value": 50,
            "barriers": ["facility_retrofit", "maintenance_friction"],
            "notes": "Facility work, not a culture change. The friction is technicians who can no longer read status lights at a glance.",
        },
    },
    "defense_type": "hybrid",
    "sl_requirement": {"first_recommended": 5, "first_required": 5},
    "adversary_exploitation": {
        "oc_threshold_to_exploit": 4,
        "ai_oc_shift": 0.5,
        "exploit_narrative": "Without it, status LEDs, sound and power draw are channels that shielding does not touch. Malware or an implant inside the air gap, or a misaligned model, can signal keys and coordination out at bits to kilobits per second: RAND cites CASPER's ultrasound through a computer's own speaker, and Guri's research shows the same through network-card LEDs and fans.",
    },
    "dependencies": {
        "requires": [],
        "enhances": ["PHY-02", "HW-05"],
        "enabled_by": [],
        "completed_by": {
            "blocks": ["PHY-02"],
            "standalone_share": 0.7,
            "why": "Suppressing optical, acoustic and power channels matters only if the radiated EM channel is also closed; without TEMPEST shielding the easiest covert channel is still open.",
        },
    },
    "defense_in_depth": {"layer_contributions": ["physical_perimeter"], "shared_dependencies": []},
    "open_questions": [
        {
            "question": "Can a model that deliberately modulates light, sound or power be denied a channel at all, short of releasing no outputs?",
            "uncertainty_level": "fundamental",
            "impact_if_resolved_negatively": "Covert channels for key-sized payloads stay open, so the defense has to ensure the model holds nothing worth leaking (AI-11, KEY-01).",
        },
        {
            "question": "Where should each leak be stopped: at the building's edge, or between systems in the same hall?",
            "uncertainty_level": "medium",
            "impact_if_resolved_negatively": "Stopping leaks only at the building's edge leaves a channel between an infected machine and a receiver planted inside the facility (sl5_novel.txt L1677-1680).",
        },
    ],
    "real_world_parallels": [
        {
            "description": "Guri's air-gap research demonstrated covert channels through network-card LEDs (ETHERLED), speakers, fans and memory buses, which RF shielding alone does not close.",
            "source": "M. Guri, air-gap research, 2014-2022",
            "year": 2022,
        }
    ],
    "counters": [
        {
            "vector_id": "V-SELF-4",
            "strength": "partial",
            "why": "Masked LEDs, shielded display cables and acoustic and power noise degrade the optical, acoustic and power channels a model could modulate.",
            "note": "Does nothing about timing channels or steganography in permitted outputs. The Novel Recommendations warn that against a model creating a leak on purpose, hardening may not be possible (sl5_novel.txt L1659-1660).",
        },
        {
            "vector_id": "V-NET-1X",
            "strength": "partial",
            "why": "Masked LEDs and acoustic and power noise degrade the optical and acoustic covert channels out of the air gap that RF shielding leaves open (RAND cites CASPER's ultrasound, rand_full.txt L3759).",
        },
        {
            "vector_id": "V-NET-2",
            "strength": "partial",
            "why": "Degrades the acoustic, optical and power side channels that TEMPEST shielding does not cover.",
            "note": "EM is covered by PHY-02 and HW-05. Cache and timing channels are not physical leakage and are not this block's job.",
        },
    ],
}
insert_after(bfiles["blocks-physical.json"], lambda b: b["id"] == "PHY-08", phy09)

# Constant inference time: a note on SRV-01, not a physical block.
s1 = link("SRV-01", "V-ML-4")
s1["note"] = s1["note"] + (
    " RAND SL5's constant inference time (running time does not depend on the weights' values, rand_full.txt "
    "L5351) belongs to this interface, but is not credited separately: for a frontier LLM behind an API, "
    f"weight-dependent timing carries a negligible share of what extraction needs ({GAP})."
)
B("SRV-01")["open_questions"].append(
    {
        "question": "What does constant inference time cost for mixture-of-experts models and speculative decoding at frontier scale?",
        "uncertainty_level": "medium",
        "impact_if_resolved_negatively": "RAND SL5 asks for running time that does not depend on the weights. If that is too costly, labs serve without it and a timing channel through the API stays open, though a narrow one for weight extraction.",
    }
)

# ---------------------------------------------------------------------------
# 5. Notes only on the open gaps
# ---------------------------------------------------------------------------
p5 = V("V-PHYS-5")
p5["residual_note"] = p5["residual_note"] + " " + (
    f"{GAP}: no counter is added. Every SL5 measure the sources name is this assumed defense or a better grade of "
    "it: FIPS 140-3 Level 4 plus specialized guidance from national security agencies (rand_full.txt L5276-5277; "
    "sl5_novel.txt L1286-1318). The weakness is not a "
    "seized set: HSMs zeroise on tamper and give an attacker few tries. It is that an OC5 actor can develop the "
    "attack at leisure on commercially bought units of the same model, then use it once. Government-specified, "
    "non-commercial anti-tamper would close that purchase route, but no such specification exists yet, so at most "
    "it would be a government-dependent, research-grade partial."
)

h4 = B("HW-04")
h4["research_note"] = (
    "Scaling tamper response to accelerator-sized dies is an unsolved packaging and materials problem, and no "
    "module is yet validated at FIPS 140-3 Level 4. RAND's SL5 form also asks for specialized guidance from "
    "national security agencies, because Level 4 'may not be a sufficient requirement'; that guidance does not "
    "exist yet."
)

V("V-X-5")["stage_note"] = (
    "No sourced control is a standing barrier here for a production API. RAND calls serving production models at "
    "SL5 an R&D gap (rand_full.txt L2626-2628) and exempts production use from its volume limits (L2623). The SL5 "
    "Standard's bandwidth cap assumes outputs are much smaller than the model (sl5_standard.txt L1279-1281). The SL5 "
    "Task Force recommends serving a weaker model at SL4 (sl5_novel.txt L792-794), which the 'model served "
    "externally' toggle represents. The ML-HSM's per-query limit is credited once, at V-ML-4 (SRV-01); crediting "
    "it here too would count one property at two stages of one path."
)

srv = A("served")
srv["notes"] = srv["notes"] + " " + (
    "The sources' answer to serving the SL5-covered model is not to: the SL5 Task Force serves weaker models at "
    "SL4 (sl5_novel.txt L792-794), and the SL5 Standard's network has no publicly accessible component "
    "(sl5_standard.txt L1243). With the toggle off, this approach does not exist."
)

V("V-SELF-7")["stage_note"] = (
    "No sourced control is a standing barrier here. The SL5 Standard has no misaligned-AI mitigations yet "
    "(sl5_standard.txt L180-184). The Novel Recommendations' AI-control, review and approval measures all end at a "
    "human who is treated as trusted (sl5_novel.txt L896-898, L2082-2084, L2118-2119), and that human is the "
    "person this step persuades."
)

# ---------------------------------------------------------------------------
# 6. The pre-existing double count: KEY-01 and HW-04 off V-PHYS-6
# ---------------------------------------------------------------------------
DC = (
    f"{GAP}: the partial link on V-PHYS-6 (armed break-in) was removed. {{what}} does not make a break-in fail; "
    "it acts here, at reach, where it is already strong, so crediting it at entry too counted one mechanism twice "
    "on the seizure path."
)
for bid, what in (("KEY-01", "Encryption"), ("HW-04", "Zeroisation")):
    b = B(bid)
    n = len(b["counters"])
    b["counters"] = [c for c in b["counters"] if c["vector_id"] != "V-PHYS-6"]
    assert len(b["counters"]) == n - 1, bid
    x2 = link(bid, "V-X-2")
    x2["note"] = ((x2.get("note", "") + " ") if x2.get("note") else "") + DC.format(what=what)

save("vectors.json", vectors)
save("approaches.json", approaches)
save("scenarios.json", scenarios)
for f, bl in bfiles.items():
    save(f, bl)
print("applied")
