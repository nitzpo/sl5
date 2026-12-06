import type { BlockState, Category, DefenseType, Stage } from "../engine/types";

/**
 * Plain names for the reader. The data's `name` fields are the standards'
 * names ("ICD 705 SCIF-Grade Construction"); the catalogue leads with what a
 * defender would call the thing, and keeps the code and the full name
 * secondary. A "|" marks where a two-line label (the clusters' hexagons)
 * breaks; elsewhere it reads as a space.
 *
 * `tests/ui/names.test.ts` checks every block and vector in the data has one,
 * so a new block cannot ship with a blank tile.
 */
export const BLOCK_NAMES: Readonly<Record<string, string>> = {
  "NET-01": "Air|gap",
  "NET-02": "Weight|enclave",
  "NET-03": "Dual|encryptors",
  "NET-04": "Bandwidth|cap",
  "NET-05": "Data|diodes",
  "NET-06": "Protected|cabling",
  "NET-07": "Encrypted|site links",
  "NET-08": "Data-transfer|regime",
  "IAM-01": "Phishing-proof|identity",
  "DET-01": "Security ops|& response",
  "DEC-01": "Deception|& decoys",
  "END-01": "Patching &|endpoints",
  "END-02": "Media &|port control",
  "CFG-01": "Config|integrity",
  "HW-01": "Root of|trust",
  "HW-02": "Memory|isolation",
  "HW-03": "Interconnect|encryption",
  "HW-04": "Chip tamper|protection",
  "HW-05": "Tamper-evident|racks",
  "HW-06": "Signed|code",
  "HW-11": "Composition|checks",
  "HW-07": "Trusted|execution",
  "HW-09": "Verified|boot",
  "KEY-01": "Weight|encryption",
  "KEY-02": "Fail-secure|keys",
  "CUS-01": "Weight|custody",
  "ACA-01": "Verified|access gates",
  "SRV-01": "Hardened|inference API",
  "SRV-02": "Public-scale|serving",
  "SRV-03": "Distillation|resistance",
  "PHY-01": "SCIF|construction",
  "PHY-02": "TEMPEST|shielding",
  "PHY-03": "Mantraps",
  "PHY-04": "Intrusion|detection",
  "PHY-06": "Red/black|zones",
  "PHY-07": "Hardware|inspection",
  "PHY-08": "No devices|or ports",
  "PHY-09": "Side-channel|suppression",
  "PHY-10": "Guard|posts",
  "PHY-11": "Protective|force",
  "PHY-12": "Government|response",
  "PER-01": "Position|risk levels",
  "PER-02": "Two-person|rule",
  "PER-03": "Behavior|monitoring",
  "PER-04": "Deep|vetting",
  "PER-06": "Dual|authorization",
  "PER-08": "No remote|access",
  "PER-09": "Duress|protection",
  "GOV-01": "Governance|vetting",
  "SC-01": "Supplier|diversity",
  "SC-03": "Training-data|screening",
  "SC-04": "Sub-tier|flow-down",
  "SC-07": "Custom|components",
  "SC-08": "Hardware|provenance",
  "SW-01": "ML software|supply chain",
  "AI-01": "AI-insider|controls",
  "AI-02": "Decorrelated|review",
  "AI-04": "Agent|quotas",
  "AI-05": "Containment|drills",
  "AI-06": "Kill|switch",
  "AI-07": "Outbound|API defense",
  "AI-08": "Inbound|API defense",
  "AI-09": "Confined|sandboxes",
  "AI-10": "AI-control|protocols",
  "AI-11": "No self|weight access",
  "AI-12": "Training|attestation",
};

/**
 * A short one-line name for the map when space is tight (a small window, or
 * the bottom panel open): at most about 11 characters wide, so it fits a
 * hexagon at the map's 10px floor. Narrow letters (i, l, f, t, r, j), the
 * space and light punctuation count half, so "Safe serving" (12 characters)
 * is no wider than "Signed code" (11): both about 5.56 em in Helvetica's
 * metrics. The full name is always on the status line under the map (on
 * hover or focus) and in the details panel.
 */
export const BLOCK_SHORT: Readonly<Record<string, string>> = {
  "NET-01": "Air gap",
  "NET-02": "Enclave",
  "NET-03": "Encryptors",
  "NET-04": "Bandwidth",
  "NET-05": "Diodes",
  "NET-06": "Cabling",
  "NET-07": "Site links",
  "NET-08": "Transfers",
  "IAM-01": "Identity",
  "DET-01": "Sec ops",
  "DEC-01": "Decoys",
  "END-01": "Patching",
  "END-02": "Media/ports",
  "CFG-01": "Config",
  "HW-01": "Root trust",
  "HW-02": "Isolation",
  "HW-03": "Chip links",
  "HW-04": "Tamper",
  "HW-05": "Racks",
  "HW-06": "Signed code",
  "HW-11": "Composition",
  "HW-07": "TEE",
  "HW-09": "Boot",
  "KEY-01": "Weight enc",
  "KEY-02": "Fail-secure",
  "CUS-01": "Custody",
  "ACA-01": "Access",
  "SRV-01": "Safe API",
  "SRV-02": "Safe serving",
  "SRV-03": "Anti-distil",
  "PHY-01": "SCIF",
  "PHY-02": "TEMPEST",
  "PHY-03": "Mantraps",
  "PHY-04": "Intrusion",
  "PHY-06": "Red/black",
  "PHY-07": "Inspection",
  "PHY-08": "No devices",
  "PHY-09": "Side-chan.",
  "PHY-10": "Guards",
  "PHY-11": "Force",
  "PHY-12": "Response",
  "PER-01": "Risk tiers",
  "PER-02": "Two-person",
  "PER-03": "Monitoring",
  "PER-04": "Vetting",
  "PER-06": "Dual auth",
  "PER-08": "No remote",
  "PER-09": "Duress",
  "GOV-01": "Governance",
  "SC-01": "Suppliers",
  "SC-03": "Data check",
  "SC-04": "Sub-tier",
  "SC-07": "Custom",
  "SC-08": "Provenance",
  "SW-01": "ML stack",
  "AI-01": "AI insider",
  "AI-02": "Review",
  "AI-04": "Quotas",
  "AI-05": "Drills",
  "AI-06": "Kill switch",
  "AI-07": "Outbound",
  "AI-08": "Inbound",
  "AI-09": "Sandboxes",
  "AI-10": "AI control",
  "AI-11": "Self-read",
  "AI-12": "Attest",
};

/** The block's short one-line name (falls back to its plain name). */
export function blockShort(id: string, fallback?: string): string {
  return BLOCK_SHORT[id] ?? blockName(id, fallback);
}

/**
 * Who runs a control today (`current_state.deployed_by` in the block data),
 * in plain words for the details panel. `tests/ui/model.test.ts` checks every id in
 * the data has one, so a raw id never reaches the reader.
 */
export const DEPLOYER_NAMES: Readonly<Record<string, string>> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google",
  google_tpu: "Google TPUs",
  cloudflare: "Cloudflare",
  apple_private_cloud_compute: "Apple Private Cloud Compute",
  nvidia_blackwell_users: "NVIDIA Blackwell users",
  hsm_manufacturers: "hardware security module makers",
  cloud_kms_default: "cloud key management, by default",
  large_tech_platforms: "large tech platforms",
  high_security_datacenters: "high-security data centers",
  some_large_tech_custom_silicon: "some large tech firms' custom chips",
  some_cloud_providers_root_access: "some cloud providers, for root access",
  some_telcos: "some telecoms operators",
  some_financial_institutions: "some financial institutions",
  financial_institutions: "financial institutions",
  financial_vaults: "financial vaults",
  banking_wire_transfers: "bank wire transfers",
  critical_infrastructure: "critical infrastructure",
  government_scif: "government SCIFs",
  government_networks: "government networks",
  government_classified_networks: "government classified networks",
  government_classified_facilities: "government classified facilities",
  government_clearance_system: "the government clearance system",
  government_insider_threat_programs: "government insider-threat programs",
  government_counterintelligence: "government counter-intelligence",
  government_some_components: "government, for some components",
  government_defense_procurement: "government defense procurement",
  government_dmea: "the DMEA (the government's trusted foundry program)",
  some_government_agencies: "some government agencies",
  some_classified_environments: "some classified environments",
  some_air_gapped_government_systems: "some air-gapped government systems",
  intelligence_community: "the intelligence community",
  military: "the military",
  military_facilities: "military facilities",
  military_restricted_areas: "military restricted areas",
  military_supply_chain: "the military supply chain",
  military_procurement: "military procurement",
  defense_contractors: "defense contractors",
  doe_nnsa_protective_forces: "the armed guard forces at US nuclear weapons sites (DOE/NNSA)",
  doe_recapture_recovery: "the US nuclear sites' recapture and recovery forces (DOE)",
  nrc_licensed_nuclear_plants: "licensed nuclear power plants (NRC)",
  nrc_licensee_law_enforcement_agreements: "nuclear power plants, by agreement with law enforcement",
  network_bound_disk_encryption: "servers whose disks unlock only on their own network",
  cloud_external_key_managers: "cloud customers who hold their keys outside the cloud",
  nuclear_facilities: "nuclear facilities",
  nuclear_weapons_programs: "nuclear weapons programs",
  nuclear_launch: "nuclear launch control",
  all_frontier_labs_partial: "all frontier labs, in part",
  // "partial_" ids: deployed in part, or by part of the group.
  partial_anthropic: "Anthropic, in part",
  partial_openai: "OpenAI, in part",
  partial_frontier_labs: "frontier labs, in part",
  partial_some_frontier_labs: "some frontier labs, in part",
  partial_some_ai_labs: "some AI labs, in part",
  partial_all_serving_labs: "every lab that serves models, in part",
  partial_nvidia_hopper_blackwell: "NVIDIA Hopper and Blackwell, in part",
  partial_nvidia_blackwell: "NVIDIA Blackwell, in part",
  partial_nvidia_h100_cc_mode: "NVIDIA H100 confidential-computing mode, in part",
  partial_nvidia_cc: "NVIDIA confidential computing, in part",
  partial_most_modern_servers: "most modern servers, in part",
  partial_firmware_only: "firmware only",
  partial_basic_sandboxing: "basic sandboxing only",
  partial_concept_only: "no one yet: a concept only",
  partial_some_software_sbom: "some software with a bill of materials, in part",
};

/** Who deploys a control, in words; an id without an entry still reads as
 * words, never as snake_case. */
export function deployerName(id: string): string {
  return DEPLOYER_NAMES[id] ?? id.replace(/^partial_/, "").replace(/_/g, " ");
}

/** "Deployed by: government SCIFs, military facilities." */
export function deployedByText(ids: string[]): string {
  const words = ids.map(deployerName).join(", ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Why a block is not built as far as you set it: past the budget line, or
 * waiting on a block it needs. The catalogue draws it as built (its
 * effective state) with a dashed outline, and says this on hover. */
export interface BlockConstraint {
  kind: "unfunded" | "capped";
  /** The state you set it to. */
  planned: BlockState;
  /** For "capped": the blocks it waits on. */
  requires: string[];
}

export function constraintWords(c: BlockConstraint): string {
  const planned = `You set it to ${STATE_WORDS[c.planned].toLowerCase()}`;
  if (c.kind === "unfunded") return `${planned}, but it is past the budget line, so it is not built beyond today.`;
  const needs = c.requires.map((id) => blockName(id)).join(" and ") || "another block";
  return `${planned}, but it waits on ${needs}, which is not far enough along yet.`;
}

/** "Counters an attack on the easiest path of N ways in": a block that sits on
 * three or more ways in, said in words (its label and the details panel),
 * not drawn. */
export function chokeWords(n: number): string | null {
  return n >= 3 ? `Counters an attack on the easiest path of ${n} ways in` : null;
}

/** The block's plain name on one line. Falls back to the data's name. */
export function blockName(id: string, fallback?: string): string {
  const n = BLOCK_NAMES[id];
  return n ? n.replace("|", " ") : fallback ?? id;
}

/** The plain name as one or two lines (hexagon labels). */
export function blockLines(id: string, fallback?: string): string[] {
  const n = BLOCK_NAMES[id];
  return n ? n.split("|") : [fallback ?? id];
}

/** Attack vectors, in the defender's words. RAND's own phrasing is the
 * vector's `name`, shown on hover in the details panel's counters. */
export const VECTOR_NAMES: Readonly<Record<string, string>> = {
  "V-CODE-1": "Unpatched software",
  "V-CODE-2": "Known, unfixed flaws",
  "V-CODE-3": "A zero-day",
  "V-CODE-4": "Zero-days at scale",
  "V-CRED-1": "Social engineering",
  "V-CRED-2": "Password cracking",
  "V-CRED-3": "Exposed credentials",
  "V-CRED-4": "Privilege escalation",
  "V-ACS-1": "Access-control crypto flaws",
  "V-ACS-2": "Backdoored access control",
  "V-ACS-3": "Access-control code flaws",
  "V-ACS-4": "Stolen key material",
  "V-BYP-1": "Misconfiguration",
  "V-BYP-2": "A less-guarded copy",
  "V-BYP-3": "A weaker login path",
  "V-ML-1": "ML-stack flaws",
  "V-ML-2": "Poisoned ML supply chain",
  "V-ML-3": "Prompt-triggered code execution",
  "V-ML-4": "Model extraction",
  "V-ML-5": "Distillation through the API",
  "V-NET-1": "Bridging the air gap (in)",
  "V-NET-1X": "Bridging the air gap (out)",
  "V-NET-2": "Side channels",
  "V-NET-3": "Wiretaps",
  "V-PHYS-1": "Hands on the systems",
  "V-PHYS-2": "Planted devices",
  "V-PHYS-3": "Devices in other locations",
  "V-PHYS-4": "Beating physical access control",
  "V-PHYS-5": "Breaking hardware security",
  "V-PHYS-5S": "Breaking hardware after an alarm",
  "V-PHYS-6": "Armed break-in",
  "V-PHYS-7": "Military takeover",
  "V-SUP-1": "Compromised equipment",
  "V-SUP-2": "Compromised code",
  "V-SUP-3": "Vendors with access",
  "V-HUM-1": "A bribed insider",
  "V-HUM-2": "Extortion",
  "V-HUM-3": "A planted hire",
  "V-HUM-4": "Leverage over the organisation",
  "V-HUM-5": "Access the organisation approves",
  "V-SELF-1": "Copying its own weights out",
  "V-SELF-2": "Abusing its own access",
  "V-SELF-3": "Escaping its sandbox",
  "V-SELF-4": "Covert channels",
  "V-SELF-5": "Subverting oversight",
  "V-SELF-6": "Hidden workloads",
  "V-SELF-7": "Manipulating its operators",
  "V-SELF-8": "Distilling itself out",
  "V-X-1": "Standing access to the weights",
  "V-X-2": "Reading weights off hardware",
  "V-X-3": "Bulk network egress",
  "V-X-4": "Carrying media out",
  "V-X-5": "Bulk output via the API",
  "V-X-6": "Getting seized hardware away",
  "V-X-7": "Training data out through the API",
  "V-X-8": "Weights out through the serving path",
};

export function vectorName(id: string, fallback?: string): string {
  return VECTOR_NAMES[id] ?? fallback ?? id;
}

/** Approaches (broad ways in). Never "route". */
export const APPROACH_NAMES: Readonly<Record<string, string>> = {
  remote: "Remote intrusion",
  insider: "Insider",
  physical: "Physical",
  supply_chain: "Supply chain",
  served: "Served model",
  ai_insider: "Own model (AI insider)",
  capability_copy: "Distillation",
  integrity: "Sabotage",
};

export function approachName(id: string | null | undefined, fallback?: string): string {
  if (!id) return fallback ?? "—";
  return APPROACH_NAMES[id] ?? fallback ?? id;
}

/** Short tier names for the ladder; the full definitions live in world-state. */
export const OC_NAMES: Readonly<Record<number, string>> = {
  1: "Hobbyist",
  2: "Professional",
  3: "Syndicate, insider",
  4: "Nation-state",
  5: "Top state priority",
};

export const OC_LONG: Readonly<Record<number, string>> = {
  1: "Hobbyists and opportunists",
  2: "Professional opportunists",
  3: "Criminal syndicates and insiders",
  4: "Leading cyber nation-states",
  5: "Top-priority state operations",
};

export const STAGE_LABELS: Readonly<Record<Stage, string>> = {
  entry: "Get in",
  reach: "Reach the weights",
  exfil: "Get them out",
};

export const STAGE_SHORT: Readonly<Record<Stage, string>> = {
  entry: "Get in",
  reach: "Reach",
  exfil: "Get out",
};

export const CATEGORY_NAMES: Readonly<Record<Category, string>> = {
  network: "Network",
  machine: "Machine",
  physical: "Physical",
  personnel: "Personnel",
  supply_chain: "Supply chain",
  ai_specific: "AI-specific",
};

export const CATEGORY_ORDER: readonly Category[] = [
  "network",
  "personnel",
  "machine",
  "physical",
  "supply_chain",
  "ai_specific",
];

export const STATES: readonly BlockState[] = ["not_started", "investing", "implementing", "deployed", "mature"];

export const STATE_WORDS: Readonly<Record<BlockState, string>> = {
  not_started: "Not started",
  investing: "Investing",
  implementing: "Implementing",
  deployed: "Deployed",
  mature: "Mature",
};

export const TYPE_WORDS: Readonly<Record<DefenseType, string>> = {
  hard_stop: "Hard stop",
  probabilistic: "Probabilistic",
  hybrid: "Hybrid",
};

export const TYPE_NOTES: Readonly<Record<DefenseType, string>> = {
  hard_stop: "holds as AI rises",
  probabilistic: "erodes against stronger attackers",
  hybrid: "part hard, part porous",
};

export function isOperational(state: BlockState | undefined): boolean {
  return state === "deployed" || state === "mature";
}

/**
 * A block's "what it is" in one line: the first sentence of its description,
 * cut at its first colon or semicolon when it runs long, and at a comma
 * (with an ellipsis) when it still does. The whole description is in the
 * details panel's "What it is, in full".
 */
export function firstSentence(text: string, max = 150): string {
  const t = text.trim();
  const end = /(?<![A-Z]|\be\.g|\bi\.e|\betc|\bvs)\.\s+(?=[A-Z0-9(])/.exec(t);
  let s = end ? t.slice(0, end.index + 1) : t;
  if (s.length > max) {
    const cut = /[:;]\s|\s[—–]\s/.exec(s.slice(40));
    if (cut && cut.index + 40 <= max) s = s.slice(0, cut.index + 40).trimEnd() + ".";
  }
  if (s.length > max) {
    // The last comma, else the last space, before the limit and outside any
    // brackets, so a cut never leaves one open.
    let depth = 0;
    let comma = -1;
    let space = -1;
    for (let i = 0; i < max - 1; i++) {
      const c = s[i];
      if (c === "(") depth++;
      else if (c === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && c === "," && s[i + 1] === " ") comma = i;
      else if (depth === 0 && c === " ") space = i;
    }
    s = (comma > 40 ? s.slice(0, comma) : s.slice(0, space)).replace(/[,;:]$/, "") + "…";
  }
  return s;
}
