# Round 3 (29 Nov – 1 Dec 2026): the batch, SRV-03, the budget, the calm UI

The sources behind D32, D33 and D34 in [`../decisions.md`](../decisions.md), copied from the agents'
scratch folders so they survive. They are records of the time: the shipped code and
data, and [`../../scoring-model.md`](../../scoring-model.md), win over any number here.

| File | What it is | Decision |
|---|---|---|
| `batch-review-key-parts.txt` | The independent review of the 29 Nov batch (C1, B1, B4, B5, A6, A6-b, B2, B3, B6): bottom line, verdict table, combined effect, the questions put to the owner, the check for tuning. Sections 2–3 and 5–6 (ids, per-proposal notes, what breaks, order of work) are left out. | "1. ok" to all eight recommendations |
| `srv03-distillation-proposal.txt`, `srv03-distillation-review.txt`, `srv03-block-draft.json` | SRV-03, distillation-resistant serving: the proposal, its independent review, and the drafted block | the owner's distillation answer |
| `budget-research-findings.txt` | The web research behind the $1B five-year default budget | "ok" to $1B over 2026–2030 |
| `ux-review-short.txt` | Short version of the independent usability review of 30 Nov (the short answer, the 15 problems by heading, the interaction model) | the usability pass |
| `v1-v2-inventory-short.txt` | Short version of the v1/v2 feature inventory of 30 Nov (its conclusions) | the usability pass |
| `pending-end02-phy08-*.txt`, `pending-*.json`, `pending-names-ts.diff` | END-02 (software port control) and PHY-08 no longer hard-requiring the SCIF: the proposal, its review, the drafted blocks and the names diff (the file names keep "pending" from before the owner's answer) | "A yes"; applied in D33 |
| `phy08-companions.txt` | PHY-08's soft-gate companions, chosen by mechanism and committed before measuring | D33 |
| `plan-rules-study.txt` | The prototype study of the stories' start order (5 Dec 2026, at `677d2fb`): today's order (R0) against threat-first rules (R1, R2, R3), with tables, long builds, churn and runtimes. Its scripts and raw tables stayed in the agent's scratch folder. The shipped rule is its R3 plus the lab's own model in the ranking, which the study left as its question Q3 | D34 |
| `plan-rules-review.txt` | The independent review of D34's first version (6 Dec 2026): amend, then accept. The projection's blind spot and its fix, the own model's weight stated plainly, a UI claim, the captions' line, speed | D34, amended as it asked |

The owner's answers to the 59 questions of 29 Nov are on the Notion page "SL5 Explorable
v2: questions to align on (Nov 2026)",
https://app.notion.com/p/42658933bf32812195c2d7883dc94810. D32 refers to it and does
not copy it.
