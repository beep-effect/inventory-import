---
type: Decision
title: "Post-step-4 cuts on ubuntu-latest wait until the December 24 census"
date: 2026-12-18
state: answered
chose: benjamin
asked: dialog
decides: goals/ci-plan#5
options:
  - "Hold undisturbed until 2026-12-24T00:15Z"
  - "Optimize doc-ledgers:check now without changing partition rules"
  - "Reopen step 4 now to cut doc-ledgers:check and ubuntu-latest partitions"
recommended: "Hold undisturbed until 2026-12-24T00:15Z"
answer: "Hold undisturbed until 2026-12-24T00:15Z"
---

# Post-step-4 cuts on ubuntu-latest wait until the December 24 census

Benjamin chose "Hold undisturbed until 2026-12-24T00:15Z"; the agent recommended the same.

## Question

Forced `merge_group` runs `50228356066` and `50259862936` on `2026-12-18` exceeded
[SPEC.md](../../../goals/ci-plan/SPEC.md)'s 8-minute (`480 s`) ceiling because of two post-step-4 changes on `main`:

1. `Fleet / The documentation laws` ran `1,164 s` (`50228356066`) and `1,336 s` (`50259862936`: `239` tasks, `0` cached,
   `21m30.904s` turbo, `2,099 s` CPU, `13.1 GiB` private / `13.3 GiB` resident peak RAM). In `50259862936`, roughly
   `897 s` (`08:55:53Z` to `09:10:50Z`) went to a single task, `@beep/repo-cli:doc-ledgers:check`, where
   [DocCompanionBase.task.ts](https://github.com/beep-effect/inventory-import/blob/d941dab3d9477d0d0430d47b2f19b45ac1aeeceb/packages/tooling/tool/cli/src/commands/Laws/DocCompanionBase.task.ts) checks out
   a temporary detached `git worktree` of `LEDGER_BASE`, runs `bun install --frozen-lockfile --ignore-scripts`, and
   scans workspace companion links from scratch.
2. Commit `667fb7e7cd` (`2026-12-15`) switched CI from `beep-worker` to GitHub-hosted `ubuntu-latest` runners, pushing
   several other non-excepted forced partitions in
   [CiPartitions.data.ts](../../../packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts) past `480 s`:
   `Check, test and build of the documentation site` (`569–577 s`), `The root laws, the configs and the schemas`
   (`471–603 s`), `The root laws, the three longest` (`494–586 s`), `Two reviewers on one draft` (`538 s` in
   `50259862936`), `The root laws, the scratchpad's tests` (`433–506 s`), and `The root laws` (`461–483 s`).

Should `ci-plan` hold until the scheduled `2026-12-24` census, optimize `doc-ledgers:check` alone now, or reopen
step 4 immediately?

## Answer

Hold all `ci-plan` code, workflow, and partition changes undisturbed through the `2026-12-16`–`2026-12-23` UTC
measurement week
([split-tracks decision](../../check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md))
until `scheduled-task:aec5bf7e-6186-497a-b49e-60f01f7b380d` runs `bun run beep ci census` at
`2026-12-24T00:15:00.000Z`, then decide step 5 and any reopened cuts or exceptions together from the full week's p95
reading.

## Rationale

Keeping CI and the partition table unchanged through `2026-12-23` preserves a clean measurement week for `ci-plan`
step 5, `check-selection` step 6, and `check-relevance` step 6 without restarting the seven-day clock mid-window.

Not chosen:

- **Optimize `doc-ledgers:check` now without changing partition rules.** Would remove the `897 s` companion-base
  install/scan from `Fleet / The documentation laws`, but changes CI timings mid-week during the shared Dec 16–23
  measurement window.
- **Reopen step 4 now to cut `doc-ledgers:check` and `ubuntu-latest` partitions.** Would lower `merge_group` wall times
  immediately, but alters `CiPartitions.data.ts` mid-week and restarts `ci-plan`'s seven-day census clock.

## How to reverse

Record a new answered decision authorizing a `doc-ledgers:check` optimization or reopening `goals/ci-plan#4` before
`2026-12-24T00:15:00.000Z`.
