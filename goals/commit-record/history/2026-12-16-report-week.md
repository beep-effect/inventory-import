---
type: History
title: "Commit report week ending December 16"
description: "Hosted run inventory, report-step samples, landed-history replay and the merge-note decision."
---

# Commit report week ending December 16

The [observation window](../../../explorations/change-taxonomy/decisions/2026-12-16-commit-record-waits-for-dec-16-report-week.md)
ran from December 9 at 22:41:31 UTC through December 16 at 22:41:31 UTC. This extends the
[interim reading](2026-12-15-report.md). The [plan job](../../../explorations/change-taxonomy/decisions/2026-12-09-the-commit-report-runs-in-the-plan-job.md)
ran the check with `--report HEAD^1..HEAD^2`. The fleet migration moved the step into the reusable CI workflow.

## Hosted evidence

The Actions workflow runs API for `ci.yml`, filtered by `event=pull_request` and paginated by UTC creation day
within the window, returned 1,874 runs for 1,873 distinct head SHAs. At collection 639 succeeded, 326 failed,
903 were cancelled and six had no conclusion. Those are workflow outcomes. The report step passes even when
commits fail validation. The check-run API did not expose the Markdown step summary in its output.

| December (UTC) | Runs | Sample job with successful report step |
| --- | ---: | --- |
| 9 | 27 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/48435044092/job/148771485251) |
| 10 | 628 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/48676132060/job/149614529216) |
| 11 | 149 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/48899780630/job/150387539287) |
| 12 | 22 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/48965280634/job/150603536101) |
| 13 | 26 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/49100972001/job/151038768147) |
| 14 | 0 | No runs |
| 15 | 515 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/49666112261/job/153030136564) |
| 16 | 507 | [plan](https://github.com/beep-effect/inventory-import/actions/runs/49913980773/job/153834556976) |

Each sample is the latest successful run returned for the day. Cancelled runs may have stopped before reporting.

## Landed-history replay

At `e90b10523f`, run `bun run beep commits check --report <range>` with the following ranges. This applies the
closing rules and workspace list to landed branch commits. It cannot measure superseded or unmerged heads.

| Range | First-parent merges | Non-merge commits | Refused | Missing class |
| --- | ---: | ---: | ---: | ---: |
| `1426ca74fd..e90b10523f` | 497 | 2,565 | 1,783 | 1,425 |
| `af9d0ca..e90b10523f` after the installer fix | 280 | 1,240 | 474 | 116 |

Missing classes fell sharply. Wrong class sets and unknown scopes still occur. The final 39 commits after
`ff9fbfc1fac1` include 16 refusals. The week elapsed, but the reports did not read clean.

The installer selects `prepare-commit-msg`. Strict mode passed all three commits of `af9d0ca^1..af9d0ca^2`
and exited 1 on all ten refusals in `372e3164b0^1..372e3164b0^2`. No local hooks ran during the compute hold.
The preparation CLI on this worktree’s staged paths filled all six classes and `Advances: goals/commit-record`.
The census at `--at 69818ec91` reproduced research 04's fifteen class totals across 4,920 commits.
`commits query --class schema --since 2026-12-15 --limit 1` returned JSON for `55ac01084`.

## Merge records

None of the 497 merge messages had a parsed Change-Class trailer. Benjamin chose
[Git notes with reconstruction](../../../explorations/change-taxonomy/decisions/2026-12-16-merge-queue-record-lives-in-git-notes.md).
The serialized reference job on successful main pushes fills missing first-parent records, including merges
skipped by earlier runs. It publishes only the dedicated notes ref in the new steps. The job has no PR trigger
and adds no local pre-push task. Fetch the ref with
`git fetch origin refs/notes/commit-record:refs/notes/commit-record` and compare
`git notes --ref=commit-record show af9d0ca` with `bun run beep commits record af9d0ca`.
A disposable merge produced one note on the first pass and zero on the second. Verify the hosted ref after merge.
