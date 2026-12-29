---
type: Plan
title: Evidence for agent-written changes, plan
description: Pilot reusable checks on workflows and catalog recovery, verify claims on main, and track diagnostic latency.
---

# Plan

[The specification](SPEC.md) defines the outcomes. The workflow and catalog pilots
compare service implementations. The goal closed on December 29, as [the closing note](#closing-note) says.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory the workflow and catalog rules, existing proofs, stories, recovery tests and mutants. Run the defects against the original tests first. | A matrix of risks, commands, counterexamples, gaps and applicable proof techniques. Identify a second service pair with shared observable behavior. | Nothing | done [Inventory](history/2026-12-15-service-agreement.md) |
| 2 | Define the obligation schema, enrollment command and package template. Exercise the checker against a fresh fixture, both pilots and a removed check. | An agent guide and a CI check that names the affected package, requirement and repair. | 1 | done [Enrollment](history/2026-12-15-enrollment.md) |
| 3 | Build a shared suite that runs identical inputs through independent layers and compares each observable result. Include failed decoding, guard refusal, corrected input, repeated delivery, interruption and recovery where applicable. | Workflow and second-service comparisons with replayable failing traces and controls that fail when an action repeats or history changes. | 1 | done [Comparisons](history/2026-12-15-service-agreement.md) |
| 4 | Define stable criterion IDs and evidence records. Resolve the tested revision, dependencies and run result. Report missing and stale evidence before enforcing it. | A read-only report for both pilots, including tests of changed inputs, stale results, manual observations and unavailable runs. | 2, 3 | done [Main receipts](history/2026-12-16-main-receipts.md) |
| 5 | Apply evidence validation to enrolled goals in the existing completion command. Check the authoritative main revision and preserve the open pull request checks. | A failing fixture for each invalid claim and a passing rerun. Document enrollment and rollback. | 4 | done [Main receipts](history/2026-12-16-main-receipts.md) |
| 6 | Follow the existing weekly run from a complete local generation through candidate counting, proposal and settlement. Repair missing links in the owning goal. | Counts, prediction, observation window, rework, red main and unknowns, with no session content. | [Agent loop](../agent-loop/PLAN.md) steps 3 and 4 for the final observation | dropped [Scheduled review](../agent-loop/history/2026-12-27-scheduled-review.md) |
| 7 | Extend the pressure report to distinguish useful feedback from generic failures. Record a baseline, move one high-delay check earlier, replay the same failures and read again. Each reading holds at least 20 eligible refusals. | Comparable before and after measurements, cost and agreement with full checks. | [Back pressure](../back-pressure/PLAN.md) step 0 for the baseline | done [Second reading](history/2026-12-29-closeout.md#the-second-reading) |
| 8 | Verify every acceptance claim, publish the evidence references, record remaining limits and run the completion check on main. | Closing note and the completion verdict. | 5, 7 | done [Closing note](history/2026-12-29-closeout.md) |

## Starting points and blockers

Start with [the workflow suite](../../packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts),
[the engine journal tests](../../packages/foundation/modeling/workflow/test/EngineRunner.test.ts),
[the import proof](../../packages/catalog/domain/test/Import.prove.test.ts) and
[the interrupted write](https://github.com/beep-effect/inventory-import/blob/d9c6a65e7974b68b7f2b43ec08a0ab5944e4464b/apps/inventory/test/server/TakeBackCutOff.slow.test.ts).
A passing suite on one adapter says nothing about another until the same cases run there.

The evidence reader and completion gate are in place. A passing job can still be stale on a later
revision. [Both reports passed on December 17](history/2026-12-17-observations.md#pilot-receipts).
At closeout both [went stale after a merge and passed again](history/2026-12-29-closeout.md#the-claims) once CI had run.

The [December 16 rates](history/2026-12-16-live-rates.md) cover 69 of 2,180 first-parent commits.
The [December 17 follow-up](history/2026-12-17-rollout.md) found zero labelled proposals.
The December 27 run proposed nothing, because the capture misses sessions in T3 worktrees.
Step 6 is dropped with [agent-loop](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md).
Its outcome was never observed, and this goal closes without claiming it.

The [December 17 reading](history/2026-12-17-observations.md) counted 2,324 late refusals.
None had a known write time. The [hook cost](history/2026-12-16-hook-cost.md) informs the
back-pressure rollout. Each reading needs stable checks and ordinary edits with measured
delivery of useful late refusals.

The [December 21 review](history/2026-12-21-placement-window.md) rules out the baseline proposed for December 18.
Since December 29 [no seven-day window is waited for](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).
The [baseline, the replay and the move of `tags` to the edit](history/2026-12-29-tags-at-the-edit.md) came first, and
[the second reading](history/2026-12-29-closeout.md#the-second-reading) followed with 20 new useful late replies.
Memory is under the [agreed ceiling](../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md).
The second reading's highest peak was 336 MiB.

## Decisions and closeout

Use the [decisions listed in the specification](SPEC.md#decisions). Record new product or architectural
choices in the owning exploration before implementing them. Each step records its command, revision,
expected failure, observed result and remaining uncertainty in a dated history file. Link it from the
status cell. The closing note must distinguish results reproduced on fixtures from those observed in operation.

## Closing note

Closed on December 29. [The evidence for each claim](history/2026-12-29-closeout.md) holds the commands, revisions and limits.

**What changed.** A domain package can enroll its rules, and CI refuses a missing check or a planted fault that survives.
The same scenarios run through both implementations of the workflow and of the confirm plan. A goal's enrolled claims go
stale when the code they cover changes. The `tags` law now answers at the edit as well as in CI.

**Shown on fixtures and replays:** the checker's refusals, the planted mismatches between services, and the earlier
answer from `tags` on 33 pull requests that CI had refused.

**Seen in operation:** both pilots passing on `main`, their evidence going stale and being repaired, and two readings of
real edits inside the time targets.

**Not claimed.** Step 6 was dropped, so nothing here says that a change to agent guidance made agents better. No hand-built
tag has been refused at a real edit yet, and the two readings do not show that replies got faster.

**What was learned.** Start a reading at the first call of the new hook, not at the time on its commit. Here they were 15
minutes apart, and two refusals from the old hook would have been counted.
