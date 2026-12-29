---
type: History
title: "The late checks by step"
description: "The first failed step of each of the before week's 2,324 failed jobs, the step of today that does its work, and the 99 failures no step accounts for."
---

# The late checks by step

The [criterion](../SPEC.md#acceptance) asks for a stage and a share for every late check. The
[December 24 reading](2026-12-24-hook-cost-and-late-shares.md#the-late-check-criterion) had them for jobs and not for
steps. This page gives them for the 32 refusing steps of `ci.yml` in
[`LateChecks.data.ts`](../../../packages/tooling/tool/cli/src/commands/Check/LateChecks.data.ts).

## Method

- The week is the [saved one](2026-12-21-plan-comparison.md#before-week-by-job): 2026-12-10 to 12-17 UTC, 970 attempts
  with a failed job, 2,324 failed jobs.
- Each attempt's jobs were read from GitHub again, one call for each attempt. GitHub returned all 970. The failed jobs
  of every attempt, by name and end time, are those the census saved.
- The census has since gained six more attempts, with nine failures. They were not in the saved week and are left out.
- A failed job counts once, at its first failed step. A step that failed later in the same job is not counted.
- Every step's stage is `ci`, as for the jobs: that week no late check had refused anything before CI.

## Shares

| Step of today | Failures | Share |
| --- | ---: | ---: |
| The laws the plan gives this runner | 1,010 | 43.46% |
| The work the plan gives this runner | 700 | 30.12% |
| List the pairs that have no verdict | 304 | 13.08% |
| Fallow audit | 157 | 6.76% |
| Enforce complexity limits on introduced test functions | 16 | 0.69% |
| Two reviewers, one draft | 13 | 0.56% |
| The root laws | 11 | 0.47% |
| Reject tracked files changed by installation | 5 | 0.22% |
| Compare deployed read callers and rollback replies | 2 | 0.09% |
| Exercise the registered reads with isolated tenants | 2 | 0.09% |
| Change a sign-in username and verify both sign-in methods | 2 | 0.09% |
| Check affected domains | 2 | 0.09% |
| Gate 9, the reasoner | 1 | 0.04% |
| **Remainder**: no failed step, setup, or a step with no successor | 99 | 4.26% |
| **All** | **2,324** | **100%** |

The other 19 steps have a share of 0. Either the week did not have the step, or it was never the first to fail.

## Mapping

Steps were renamed and joined after that week. A step keeps its count when its name is unchanged. The others were mapped
by the command they ran:

| Step then | Step of today | Failures |
| --- | --- | ---: |
| The root laws, in the four law jobs | The laws the plan gives this runner | 857 |
| The documentation laws, in its own job | The laws the plan gives this runner | 153 |
| The root laws, in the plan job | The root laws | 11 |
| The build, test, slow-test, screen, proof, mutant and search steps (14 names) | The work the plan gives this runner | 700 |
| Every candidate has a verdict, and the same across the repository | List the pairs that have no verdict | 304 |
| The `fallow-rs/fallow` action, which has no name | Fallow audit | 157 |

"List the pairs that have no verdict" runs the command that refused then, but now only reports. Its share says what
the check refused that week, not what it would refuse today.

The full table, by job and step, is `firstFailedSteps` in the same file.

## Remainder

| What failed | Failures |
| --- | ---: |
| The job never got a runner, so it has no steps | 72 |
| The job failed while "The root laws" was cancelled, and no step failed | 3 |
| Setup: an installation, or keeping turbo's times | 10 |
| The preview: showing the plan, deploying, seeding people | 14 |
| **All** | **99** |

The preview's three steps still exist. They are not on the late list, because they deploy and do not check.

## What holds the list

- A step without a stage, or a mapping to a step that is not on the list, does not compile.
- A [test](../../../packages/tooling/tool/cli/test/Pressure.test.ts) fails when the steps and the remainder no longer add
  up to 2,324, or when a job's steps no longer add up to that job's count.
- `bun run beep laws late-checks`, part of `bun run check`, refuses a check of `ci.yml` on neither list.
