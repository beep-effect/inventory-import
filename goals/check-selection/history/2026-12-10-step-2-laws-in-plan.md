---
type: History
title: "check-selection step 2: first-stage laws in the plan job, PR marks, and nightly similar-code"
description: "What step 2 built (#1609, merged as af0cc9c06e): scoped non-CLI pull requests run first-stage laws inline inside plan (15m timeout, read-only shared cache) before any heavy job starts, ci plan writes structured marks to GITHUB_STEP_SUMMARY and mirrors lane:*/skipped:* labels, and similar-code-review runs at night in ci.yml."
---

# Step 2: the laws in the plan's stage

Built on branch `check-selection/step-2-laws-in-plan` and merged in `#1609` (`af0cc9c06ef027cd8ce8d0c90f84934fb9030d24`,
2026-12-10 13:43 UTC).

## Benjamin's answers

Asked by dialog on 2026-12-10, recorded in `explorations/check-selection/decisions/`:

- [The plan job takes fifteen minutes](../../../explorations/check-selection/decisions/2026-12-10-the-plan-job-takes-fifteen-minutes.md):
  15 minutes, matching the `laws` runner timeout.
- [The plan marks are summary and computed labels](../../../explorations/check-selection/decisions/2026-12-10-the-plan-marks-are-summary-and-computed-labels.md):
  `ci plan` writes structured marks to `GITHUB_STEP_SUMMARY` and mirrors `lane:*` and `skipped:*` labels on same-repo
  pull requests (advisory only; no gate reads labels).
- [Similar-code review runs at night; Fallow audit stays PR-only](../../../explorations/check-selection/decisions/2026-12-10-similar-code-review-runs-at-night-and-fallow-audit-stays-pr-only.md):
  closes the nightly backstop gap left by `#1507` for `similar-code-review` via `ci similar-code-full` + `ci similar-code`
  wired into `night`'s `needs`.

## What was built

- **First-stage laws in `plan` (`CiPlan.rules.ts`, `CiPlan.task.ts`, `ci.yml`):**
  - `runsLawsInPlan` returns true on pull requests whose change was read, is not a run-everything plan (`leftOut` is
    non-empty), and does not modify the CLI workspace (`@beep/repo-cli`, which invalidates all ~40 root law tasks and
    takes ~20 minutes cold on one runner).
  - When `runsLawsInPlan` is true, `jobsFor` leaves `laws` out of the matrix jobs and `ci plan --github` emits
    `root_law_parts` and `docs_law_parts` from `firstStage`; `plan` connects to the shared turbo cache read-only and
    runs the root and documentation laws before any heavy job (`parts`, `model`, `reason`, `preview`, `audit`,
    `similar-code-review`) starts.
  - Full plans, CLI edits, merge groups, pushes, and nights keep the 5-runner `laws` matrix.
  - Kept `commit-record`'s report-only `beep commits check --report HEAD^1..HEAD^2` step inside `plan`.
- **Pull request marks (`CiPlan.rules.ts`, `CiGitHub.service.ts`, `CiPlan.task.ts`, `CiPlan.command.ts`):**
  - `planMarks` derives one `lane:*` (`lane:documents`, `lane:selected`, or `lane:full`) plus `skipped:*` labels for
    unallocated job groups (`skipped:parts`, `skipped:model`, `skipped:reason`, `skipped:preview`, `skipped:fallow`).
  - `planSummaryMarkdown` writes the marks and allocated/left-out tables to `GITHUB_STEP_SUMMARY`.
  - `ci plan --github --pr <number>` syncs managed `lane:*`/`skipped:*` labels via `CiGitHub` (`addLabels`,
    `removeLabel`) without touching human workflow labels; skipped on fork PRs and best-effort on API errors.
- **Nightly `similar-code-review` (`ci.yml`):**
  - `similar-code-review` runs on `schedule` and `workflow_dispatch` via `ci similar-code-full` + `ci similar-code` and
    is included in `night`'s `needs`.
- **Tests and generated files:** updated `CiPlan.test.ts`, `SharedCacheWorkflow.test.ts`, `CheckProfile.test.ts`,
  `HostBudget.test.ts`, `RuleFiles.test.ts`, `test/support/ciGitHub.ts`, `PrePushWorkflows.data.ts`, `docs/commands.md`,
  and `.fallow-similar-code-verdicts.json` (two `related-but-distinct` verdicts for `planLines`/`planSummaryMarkdown`
  and `planMarks`/`planLines`).

## Follow-up refinements

- **Narrowed `runsLawsInPlan` to documents-only PRs (`#1663`, merged as `009e083a6b` at 2026-12-10 16:26 UTC):**
  recorded in [the delegated decision](../../../explorations/check-selection/decisions/2026-12-10-narrow-runs-laws-in-plan-to-documents-only-prs.md).
  Code PRs hit cold law caches inside `plan`'s 15-minute timeout, so every code PR returned to the 5-runner `laws`
  matrix while documents-only PRs keep running laws inline in `plan`.
- **Narrowed code-only law partitions on documents-only PRs (`#1655`, merged as `dc62fb1872` at 2026-12-10 17:54 UTC):**
  recorded in [the delegated decision](../../../explorations/check-selection/decisions/2026-12-10-narrow-code-only-law-partitions-on-documents-only-prs.md).
  `laws-ledgers`, `laws-scratch`, `laws-heavy`, and `laws-documentation` moved from `Every` to `profiled("rest")` on
  `pull_request` (while `merge_group`, `push`, `schedule`, and `workflow_dispatch` still run all five law partitions in
  full), leaving `laws-root` alone for documents-only PRs.

## Live observations

- On `#1609` run `48492911499` (before `runsLawsInPlan` routed CLI/`lane:full` edits to the 5-runner `laws` matrix):
  `The plan of this run` mirrored `lane:full` onto `#1609`, ran alone for 15 minutes until timeout, zero heavy jobs
  started (all 9 skipped), and both required gates (`Check, test and build` and `Proofs and search of the model`) went
  red.
- On `#1609` run `48528435287` (`a58e1970e0`): all 28 checks passed (including `Fallow similar code review`) and merged
  cleanly through the queue.
- On `#1671` run `48610119927` (`e40579895e`, single-file `goals/` change with `#1663` and `#1655` in `main`):
  `The plan of this run` ran `laws-root` alone in **1m 50s** (`17:56:53Z`–`17:58:43Z`), zero heavy jobs started (all 7
  skipped), `Proofs and search of the model` passed in 4s (`17:58:54Z`), and `Check, test and build` passed in 3s
  (`17:59:09Z`) — **2m 16s** from `plan` start to both required gates green (3m 08s wall-clock from `17:56:01Z`
  including 75s of GitHub Actions runner-queue wait).
