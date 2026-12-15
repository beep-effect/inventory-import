---
type: Plan
title: Agent routing migration plan
description: Sequence the selector, launchers, isolated loop adapters, guidance and local proof before closing the goal.
---

# Agent routing migration plan

## Current blocker

None. [Implementation PR #1793](https://github.com/beep-effect/inventory-import/pull/1793) landed through the
merge queue at `2f4ff8e94c`. The [local evidence](history/2026-12-15-local.md) records the synthetic checks
and the limits of each adapter.

| # | Step | Status |
| --- | --- | --- |
| 1 | Inventory launch sites and capabilities. Build the tested selection policy for both objectives, account eligibility, overrides, credits and exhaustion. Add AgentRouting tests in the CLI package. | done |
| 2 | Wire Successor.schema.ts, Orchestrator.command.ts and successor delivery to the selection. Update the stale Sol example and test flags, effort forwarding and duplicate prevention. Route domain work before Claude dispatch. | done |
| 3 | Migrate DocLoopReview.task.ts and the shared DocLoopFix.task.ts path. Update DocLoop.task.ts attribution, command help and decision references. Prove structured output, timeouts and isolation. | done |
| 4 | Migrate agent-record’s WeeklyLoop.task.ts. Prove file-only assessment, environment filtering and refusal before private data can reach an unsafe adapter. Preserve the outer publication runner. | done |
| 5 | Reconcile account-pool and orchestrate skills, docs/account-pool.md, docs/agents.md, Claude domain guidance and generated command docs. Record the fleet handoff below in history. | done [handoff](history/2026-12-15-local.md) |
| 6 | Run the SPEC suites and synthetic local smoke checks. Link sanitized history here, resolve discrepancies and merge each implementation PR through the gate. | done |
| 7 | Close in a separate documentation PR with checked acceptance, final statuses and a closing note. After merge verify with `bun run beep goals done agent-routing`. | done |

## Closing note

The launch planner and successor now select the provider, model and effort together. The same CI context
can lead to different choices. Repairing an assertion selected Astra medium. Reducing back-pressure selected
Neon. An explicit Claude plan selected Fable medium for the native domain agent. A binding Sol conflict
stopped the plan before launch.

On the merged implementation, the CLI suites passed all 7 AgentRouting, 19 OrchestratorWake and 23 DocLoop
tests. Agent-record passed all 14 Loop tests. The simulated lease exercised duplicate prevention without
claiming the role. The disposable documentation and weekly runs showed why the runner matters. Only the
local Claude subscription adapter demonstrated the required isolation controls for both jobs.

The [five-host handoff](history/2026-12-15-local.md#fleet-handoff) records the separate rollout and rollback
work. The server still uses its existing recovery order for running threads. Enrollment, machine settings,
schedules and publication authority stayed unchanged.

After this documentation change merges, verify the result against main with
`bun run beep goals done agent-routing`.
