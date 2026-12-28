---
type: Plan
title: Evidence for agent-written changes, plan
description: Pilot reusable checks on workflows and catalog recovery, verify claims on main, and track agent outcomes and diagnostic latency.
---

# Plan

[The specification](SPEC.md) defines the five outcomes. The workflow and catalog pilots
compare service implementations. Each remaining step records its evidence as it lands.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory the workflow and catalog rules, existing proofs, stories, recovery tests and mutants. Run the defects against the original tests first. | A matrix of risks, commands, counterexamples, gaps and applicable proof techniques. Identify a second service pair with shared observable behavior. | Nothing | done [Inventory](history/2026-12-15-service-agreement.md) |
| 2 | Define the obligation schema, enrollment command and package template. Exercise the checker against a fresh fixture, both pilots and a removed check. | An agent guide and a CI check that names the affected package, requirement and repair. | 1 | done [Enrollment](history/2026-12-15-enrollment.md) |
| 3 | Build a shared suite that runs identical inputs through independent layers and compares each observable result. Include failed decoding, guard refusal, corrected input, repeated delivery, interruption and recovery where applicable. | Workflow and second-service comparisons with replayable failing traces and controls that fail when an action repeats or history changes. | 1 | done [Comparisons](history/2026-12-15-service-agreement.md) |
| 4 | Define stable criterion IDs and evidence records. Resolve the tested revision, dependencies and run result. Report missing and stale evidence before enforcing it. | A read-only report for both pilots, including tests of changed inputs, stale results, manual observations and unavailable runs. | 2, 3 | done [Main receipts](history/2026-12-16-main-receipts.md) |
| 5 | Apply evidence validation to enrolled goals in the existing completion command. Check the authoritative main revision and preserve the open pull request checks. | A failing fixture for each invalid claim and a passing rerun. Document enrollment and rollback. | 4 | done [Main receipts](history/2026-12-16-main-receipts.md) |
| 6 | Follow the existing weekly run from a complete local generation through candidate counting, proposal and settlement. Repair missing links in the owning goal. | Counts, prediction, observation window, rework, red main and unknowns, with no session content. | [Agent loop](../agent-loop/PLAN.md) steps 3 and 4 for the final observation | doing [Scheduled review](../agent-loop/history/2026-12-27-scheduled-review.md) |
| 7 | Extend the pressure report to distinguish useful feedback from generic failures. Record a baseline, move one high-delay check earlier, replay the same failures and repeat the window. | Comparable before and after measurements, cost and agreement with full checks. | [Back pressure](../back-pressure/PLAN.md) step 0 for the baseline | doing [Three days of delivery](history/2026-12-21-scheduled-and-pressure.md#first-useful-replies) |
| 8 | Verify all five acceptance claims, publish the evidence references, record remaining limits and run the completion check on main. | Closing note and the completion verdict. | 5, 6, 7 | todo |

## Starting points and blockers

Start with [the workflow suite](../../packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts),
[the engine journal tests](../../packages/foundation/modeling/workflow/test/EngineRunner.test.ts),
[the import proof](../../packages/catalog/domain/test/Import.prove.test.ts) and
[the interrupted write](https://github.com/beep-effect/inventory-import/blob/d9c6a65e7974b68b7f2b43ec08a0ab5944e4464b/apps/inventory/test/server/TakeBackCutOff.slow.test.ts).
A passing suite on one adapter says nothing about another until the same cases run there.

The evidence reader and completion gate are in place. A passing job can still be stale on a later
revision. [Both reports passed on December 17](history/2026-12-17-observations.md#pilot-receipts).
Check them again at closeout.

The [December 16 rates](history/2026-12-16-live-rates.md) cover 69 of 2,180 first-parent commits.
The [December 17 follow-up](history/2026-12-17-rollout.md) found zero labelled proposals.
The December 27 run proposed nothing, because the capture misses sessions in T3 worktrees.
Check the January 3, 2027 03:20 UTC run at 04:15 UTC. A qualifying proposal still needs
Benjamin’s approval and follow-up through the later of its prediction date and 30 days after merge.
The [weekly run](../agent-loop/history/2026-12-15-weekly-rework-budget.md) needs a qualifying pattern
before it can propose a change. Never create a proposal just to close this goal.

The [December 17 reading](history/2026-12-17-observations.md) counted 2,324 late refusals.
None had a known write time. The [hook cost](history/2026-12-16-hook-cost.md) informs the
back-pressure rollout. Each comparison week needs stable checks and ordinary edits with measured
delivery of useful late refusals.

The [December 21 review](history/2026-12-21-placement-window.md) rules out the proposed
December 18–25 baseline. Begin the first seven-day window at the first UTC midnight after
the measured checks stabilize and coverage is confirmed. Keep the end exclusive. After a
matched replay and a change in placement, start the second seven-day window at the next UTC
midnight. Restart an affected week if placement changes or coverage breaks.
The memory reading still exceeds the [agreed ceiling](../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md).
Recheck it with the back-pressure owner before adding work to the hook.

## Decisions and closeout

Use the [decisions listed in the specification](SPEC.md#decisions). Record new product or architectural
choices in the owning exploration before implementing them. Each step records its command, revision,
expected failure, observed result and remaining uncertainty in a dated history file. Link it from the
status cell. The closing note must distinguish results reproduced on fixtures from those observed in operation.
