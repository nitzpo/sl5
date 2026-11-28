# research/sl5con: sensitivity runs and the "room's answers → rerun" scripts

Built on 28 Nov 2026 while planning the SL5Con session (Dec 4 2026). The idea of the session is live expert calibration: the room votes on numbers the model guesses at, and the engine reruns on the room's answers. These scripts answer two questions:

1. **Which authored numbers move the results?** A one-at-a-time sensitivity sweep ("tornado"): each constant set low, then high, with the effect recorded on the baseline, the stories and the full catalogue.
2. **What does the model say on the room's numbers?** `medians.mjs` turns each poll answer into a model value (e.g. "2 of 10 campaigns may succeed" → bar τ = 0.2), reruns the engine and prints "the model on my numbers vs. on yours". It's the offline prototype of the live finale. The deck needs a browser version, but this defines the answer → value mapping and lets you rehearse every possible ending.

The plan and question bank live in the Notion page "SL5Con talk (Dec 4): plan and question bank". Recent public sources that bear on v2 (searched 28 Nov 2026) are in `recent-sources-2026-11.md`.

## What's here

| Path | Engine | What |
|---|---|---|
| `v2/` | v2, branch `ccr-b3d0e506-skjj99` @ `9d027aa` (after D28) | sweep, break-even values, the four-gap what-ifs, question cases, medians |
| `v1/` | v1 @ `ec5d9bd` | sweep, question cases, medians (no bar τ, no detection: several questions have no v1 parameter) |
| `*/engine-knobs.diff` | | what `apply-knobs.mjs` does to the engine, for review |
| `*/out/` | | results as run on 28 Nov: `tornado.md` (ranked), `results.json`, `question-cases.md` (every bin of every question), v2 also `thresholds.txt`, `gaps.md` |
| `*/example-medians.json`, `*/example-case-room.json` | | an example set of room answers, and the engine case it produces |

## Running

The scripts expect to sit in `app/scripts/tornado/` of a checkout of the matching commit:

```bash
git worktree add ../sl5-v2 9d027aa          # or ec5d9bd for v1
cp -r research/sl5con/v2/. ../sl5-v2/app/scripts/tornado/
cd ../sl5-v2/app && npm ci
node scripts/tornado/apply-knobs.mjs        # once; idempotent
```

For v1, also copy `v1/run-ts.mjs` to `app/scripts/run-ts.mjs` (v1 doesn't have it).

`apply-knobs.mjs` adds `src/engine/knobs.ts` and replaces the authored constants with `knob(name, default)`. The engine then reads overrides from the `SL5_KNOBS` environment variable (JSON). With it unset, the output is byte-identical to the shipped engine: `npm run calibrate` matches, and the engine tests pass. `SL5_DATA` carries data-level overrides (sliders, lead times, AI shifts, gap closures, the served flag); see `outputs.ts`.

```bash
node scripts/tornado/run.mjs                              # full sweep (v2 ~25 s, v1 ~6 s) → out/
node scripts/tornado/run.mjs --case case.json             # one setting vs the base
node scripts/tornado/medians.mjs medians.json --emit case.json   # room's answers → case + comparison
node scripts/tornado/cases.mjs scripts/tornado/question-cases.json   # every bin of every question
node scripts/tornado/thresholds.mjs                       # v2 break-even values (~6 min)
node scripts/run-ts.mjs scripts/tornado/gaps.ts           # v2 four-gap leave-one-out
```

`medians.json` takes bin labels or raw numbers, e.g. `{"Q12": "90", "Q16": "90", "Q7": "serving"}`. A bin that contains the model's own value maps to that value, so "the room agrees" leaves the model unchanged.

## Caveats

- **v2 is work in progress.** The numbers in `v2/out/` are for `9d027aa`. Rerun after any engine or data change, and before the talk, pin the commit the deck uses.
- **The poll wording changed after these runs** (see the Notion page, "Review round 1"). The bins in `medians.mjs` follow the earlier draft, so update `BINS` when the questions are final.
- These are analysis scripts. The override hook is a source patch, not an engine option; if it's kept, it should become a proper option in v2.
