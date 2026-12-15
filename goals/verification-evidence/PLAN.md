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
| 4 | Define stable criterion IDs and evidence records. Resolve the tested revision, dependencies and run result. Report missing and stale evidence before enforcing it. | A read-only report for both pilots, including tests of changed inputs, stale results, manual observations and unavailable runs. | 2, 3 | doing [Claims](history/2026-12-15-claims.md) |
| 5 | Apply evidence validation to enrolled goals in the existing completion command. Check the authoritative main revision and preserve the open pull request checks. | A failing fixture for each invalid claim and a passing rerun. Document enrollment and rollback. | 4 | doing [Claims](history/2026-12-15-claims.md) |
| 6 | Follow the existing weekly run from a complete local generation through candidate counting, proposal and settlement. Repair missing links in the owning goal. | Counts, prediction, observation window, rework, red main and unknowns, with no session content. | [Agent loop](../agent-loop/PLAN.md) steps 3 and 4 for the final observation | doing [Settlement](history/2026-12-15-settlement.md) |
| 7 | Extend the pressure report to distinguish useful feedback from generic failures. Record a baseline, move one high-delay check earlier, replay the same failures and repeat the window. | Comparable before and after measurements, cost and agreement with full checks. | [Back pressure](../back-pressure/PLAN.md) step 0 for the baseline | doing [Diagnostics](history/2026-12-15-diagnostics.md) |
| 8 | Verify all five acceptance claims, publish the evidence references, record remaining limits and run the completion check on main. | Closing note and the completion verdict. | 5, 6, 7 | todo |

## Starting points and blockers

Start with [the workflow suite](../../packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts),
[the engine journal tests](../../packages/foundation/modeling/workflow/test/EngineRunner.test.ts),
[the import proof](../../packages/catalog/domain/test/Import.prove.test.ts) and
[the interrupted write](../../apps/inventory/test/server/TakeBackCutOff.slow.test.ts).
A passing suite on one adapter says nothing about another until the same cases run there.

The inventory and diagnostic baseline can start independently. Check the latest operational state against
[the weekly readback](../agent-loop/history/2026-12-15-operational-readback.md) before claiming a live
observation. Record an unmet evidence threshold as such and leave settlement open until a qualifying
proposal reaches its observation date. Never create a proposal just to close this goal.

On December 15, 2026, Benjamin approved a monthly GitHub Actions budget of $25 for the
beep-effect organization. GitHub confirmed the increase from $0 with the automatic cutoff
and existing alerts enabled. The repository remains private. On the rerun for `15196e341d`,
[domain verification](https://github.com/beep-effect/inventory-import/actions/runs/49661653498/job/152991487103)
and [the aggregate check](https://github.com/beep-effect/inventory-import/actions/runs/49661653498/job/152999481756)
passed, confirming that hosted jobs could run again.

## Decisions and closeout

Use the [decisions listed in the specification](SPEC.md#decisions). Record new product or architectural
choices in the owning exploration before implementing them. Each step records its command, revision,
expected failure, observed result and remaining uncertainty in a dated history file. Link it from the
status cell. The closing note must distinguish results reproduced on fixtures from those observed in operation.
