---
type: History
title: "check-relevance step 4, live PR and merge-group proof for preview and Fallow"
description: "Live check runs after step 4 and check-selection step 2 showing Preview, Fallow audit, and Fallow similar code review taking zero runners when skipped, app and CLI runs starting them, and the aggregate-gate runner count open for SPEC Box 7."
---

# Step 4 live proof: Preview and Fallow allocated by `ci.yml`'s plan

Read on 2026-12-15 from live GitHub pull-request and merge-group runs merged after [step 4](2026-12-09-step-4-plan-allocates-preview-and-fallow.md) and `check-selection` step 2 landed on `main`.

## Observed runs

| Change class | Pull request / run | `The plan of this run` | `Preview` | `Fallow audit` | `Fallow similar code review` | Matrix jobs | Gate jobs (`Check, test and build` / `Proofs and search of the model`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Documents (`goals/`) | `#1671` (`docs(check-selection): measure < 3m goals/ PR and mark step 2 done`) | `pass` (`1m41s`) | `skipping` (`0`) | `skipping` (`0`) | `skipping` (`0`) | `skipping` (`0`) | `pass` (`3s`) / `pass` (`2s`) |
| Documents (`goals/`) | `#1786` (`docs: seed goals/app-history`, 2 files) | `pass` (`1m45s`) | `skipping` (`0`) | `skipping` (`0`) | `skipping` (`0`) | `skipping` (`0`) | `pass` (`2s`) / `pass` (`3s`) |
| Documents merge group | `#1786` merge group run `49469553105` | `success` (`51s`) | `skipped` | `skipped` | `skipped` | `success` (full group ran) | `success` (`3s`) / `success` (`2s`) |
| App change | `#1778` (`feat(usage): move 7 on Durable Objects...`) | `pass` (`41s`) | `pass` (`1m40s`) | `pass` (`1m22s`) | `pass` (`1m3s`) | `pass` (reached jobs ran) | `pass` (`4s`) / `pass` (`3s`) |
| CLI non-app code | `#1772` (`feat(back-pressure): a told CI refusal...`, 11 files) | `pass` (`35s`) | `skipping` (`0`) | `pass` (`1m14s`) | `pass` (`50s`) | `pass` (all ran) | `pass` (`3s`) / `pass` (`3s`) |

What the checks show:

1. **Zero runners for skipped started jobs on documents-only PRs:** on `#1671`, `#1786`, and merge group `49469553105`, `Preview`, `Fallow audit`, and `Fallow similar code review` were skipped (`0` s, no runner started), while `#1786`'s merge group still ran every required code/law matrix job.
2. **App changes start both Preview and Fallow:** `#1778` ran `Preview` (`1m40s`), `Fallow audit` (`1m22s`), and `Fallow similar code review` (`1m3s`).
3. **Non-app CLI code changes start Fallow and skip Preview:** `#1772` ran `Fallow audit` (`1m14s`) and `Fallow similar code review` (`50s`), while `Preview` took `0` s with no runner.

## Open wording question for SPEC Box 7

SPEC Acceptance Box 7 (`goals/check-relevance/SPEC.md`) states: "A pull request that changes one file under `goals/` starts one runner besides the hold check, and neither the preview nor the Fallow audit takes one: read from its checks."

On live documents-only PRs (`#1671`, `#1786`), `Preview`, `Fallow audit`, `Fallow similar code review`, and `matrix.name` all take zero runners, while three jobs besides `Not held` start an `ubuntu-latest` runner on the pull request:

1. `The plan of this run` (`1m41s` / `1m45s`),
2. `Check, test and build` (`3s` / `2s`), the required aggregate gate job under ruleset `28105025`,
3. `Proofs and search of the model` (`2s` / `3s`), the second required aggregate gate job.

(`Remove the preview` also runs for `29s`–`31s` when a PR closes, as already noted in [step 4's note](2026-12-09-step-4-plan-allocates-preview-and-fallow.md).) Because two required 2–3 s aggregate gate jobs run beside `The plan of this run`, SPEC Acceptance Box 7 stays unticked (`[ ]`) pending Benjamin's ruling on whether "one runner" refers only to `The plan of this run` as the single work runner (or if the gate check count adjusts), while SPEC Acceptance Box 8 is marked passed.
