---
type: Decision
title: "Leave rehearse_relevance coupled to workflow_dispatch during the Dec 15–22 measurement week"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#5
options:
  - "Leave ci.yml and MergeGitHub untouched during the Dec 15–22 measurement week — Step 5 is already rehearsed, steady-state runs use the 03:17 UTC schedule, and avoiding ci.yml churn keeps the post-Dec-15 measurement window clean (matching how rehearse_red stays on workflow_dispatch)."
  - "Decouple rehearse_relevance now — skip heavy nightly jobs when rehearse_relevance=true and update MergeGitHub.nightRun / CiGitHub.greenNightHead to ignore relevance-only dispatches (so manual relevance runs spend 1 runner and can neither fail nor falsely clear a red night)."
  - "Remove rehearse_relevance from workflow_dispatch inputs now that Step 5 is proved — prevents accidental full-night triggers; future ad-hoc checks use local bun run beep ci relevance-weekly or wait for the 03:17 UTC schedule."
recommended: "Leave ci.yml and MergeGitHub untouched during the Dec 15–22 measurement week — Step 5 is already rehearsed, steady-state runs use the 03:17 UTC schedule, and avoiding ci.yml churn keeps the post-Dec-15 measurement window clean (matching how rehearse_red stays on workflow_dispatch)."
answer: "Leave ci.yml and MergeGitHub untouched during the Dec 15–22 measurement week — Step 5 is already rehearsed, steady-state runs use the 03:17 UTC schedule, and avoiding ci.yml churn keeps the post-Dec-15 measurement window clean (matching how rehearse_red stays on workflow_dispatch)."
---

# Leave rehearse_relevance coupled to workflow_dispatch during the Dec 15–22 measurement week

## Question

In `.github/workflows/ci.yml`, `workflow_dispatch` with `rehearse_relevance=true` ran the entire forced nightly suite
alongside `Weekly CI relevance`. In the Step 5 rehearsal (`49614578506`), `Weekly CI relevance` (`152792880000`) passed
in `3m 34s` and opened rehearsal issue `#1921`, while the piggybacked full-repo `Fallow similar code review` job
(`152796896151`) failed on unrelated pre-existing pairs, turning `main`'s night red and triggering a repair lane. Because
`MergeGitHub.nightRun` and `CiGitHub.greenNightHead` treat every `workflow_dispatch` run on `ci.yml` as a nightly run,
skipping nightly jobs in `ci.yml` alone would falsely clear a red night unless both services also require a full nightly
run. How should we handle `rehearse_relevance` in `.github/workflows/ci.yml` during [check-relevance](../../../goals/check-relevance/PLAN.md)?

## Answer

Benjamin chose to leave `.github/workflows/ci.yml` and `MergeGitHub` untouched during the `2026-12-15`–`2026-12-22`
measurement week; the agent recommended the same (`dialog`, 2026-12-15).

- Step 5 rehearsal (`49614578506`) is complete and closed, and steady-state cache warming and Monday reporting run via the
  `03:17 UTC` `schedule` trigger.
- Leaving `ci.yml` and `MergeGitHub.service.ts` / `CiGitHub.service.ts` unchanged preserves a clean post-Dec-15
  measurement window (matching how `rehearse_red` stays on `workflow_dispatch`). Any decoupling of `rehearse_relevance`
  is deferred until after Step 6 closes if desired later.

## Rationale

Editing `.github/workflows/ci.yml` or `Ci` rules mid-week forces full-CI changes across `main` and merge-queue runs and
distorts the seven-day baseline/after comparison when no further `rehearse_relevance` dispatch is needed during normal
weekly operation.

- **Rejected — Decouple `rehearse_relevance` now:** Touches `.github/workflows/ci.yml`, `PrePushWorkflows.data.ts`,
  `MergeGitHub.service.ts`, and `CiGitHub.service.ts` mid-measurement-window.
- **Rejected — Remove `rehearse_relevance` now:** Modifies `.github/workflows/ci.yml` mid-measurement-window and removes a
  manual rehearsal hook that stays harmless when unused.

## How to reverse

Record a new answered decision changing `ci.yml` `workflow_dispatch` handling and updating `MergeGitHub.nightRun` and
`CiGitHub.greenNightHead` together so non-full dispatches never satisfy `main`'s nightly gate.
