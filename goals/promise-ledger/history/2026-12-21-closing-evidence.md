---
type: History
title: What ran on the Promise ledger closing pull request
description: The original merge preceded the failed CI aggregate. Current local results and the original run answer separate questions.
---

# What ran on the Promise ledger closing pull request

The [closing note](2026-11-29-step-8-close.md#checked) records 163 of 166 local tasks
passing and names the three failures. I checked the hosted record on December 21.

[PR #354](https://github.com/beep-effect/inventory-import/pull/354) merged as `9f92bd64e7`
at 06:24:09 UTC on November 30. Its [slow job](https://github.com/beep-effect/inventory-import/actions/runs/46365766385/job/141670988212)
passed. The [package job](https://github.com/beep-effect/inventory-import/actions/runs/46365766385/job/141670988164)
passed 95 of 96 tasks. Two assertions in `DeployWorkflow.test.ts` disagreed with the workflow's
environment and steps. The diff included `TELEMETRY_TRACE_SAMPLING_RATE`. The closing change
left the workflow and that test unchanged relative to its first parent.

The [aggregate](https://github.com/beep-effect/inventory-import/actions/runs/46365766385/job/141681403605)
failed at 06:50:08 UTC, after the merge. The [main push](https://github.com/beep-effect/inventory-import/actions/runs/46366065217)
was cancelled. Neither run establishes a green gate at the time of the merge.

At `96f2ceebec`, all 14 deploy workflow tests passed. Three release tests hit their
30-second limits. At `822ab45bf0` the same release suite passed all 45 tests in isolation
with the original limits. These results cover individual suites.

On the same main revision, all 14 deploy workflow tests and all nine Promise tests passed
in their respective CLI test projects.

## Current main checks

At `1ad6e48c18`, `bun run check:full` passed 948 of 949 tasks. The slow app test
for closing a watch on sign-out took 82.624 seconds and exceeded its time limit.
The run failed even though the reconnect produced the expected `NotSignedIn` response.

At `a04ec2c364`, `bun run check` passed all 920 tasks on December 21. Turbo summary
`3NnZfg18lR7xhClm1VZyOGeW7nv` records 727 cache hits and 193 tasks that ran.
The latter include `@beep/repo-cli#promises:check`, which exited with status zero.

After that check, [#2229](https://github.com/beep-effect/inventory-import/actions/runs/50899052925)
changed Google Workspace documentation and comments. [#2232](https://github.com/beep-effect/inventory-import/actions/runs/50915680766)
changed the Claude model selection, its tests and documentation. Both pushes passed CI.
At `9392768b38` the root laws, including the partition that checks Promises, and the
driver, modeling and CLI jobs passed. Neither merge changed the Promise law or its entry points.
The hosted plan checks the changed packages. It does not run the local full command.

## Full check on December 21

The workstation ran both commands on main at `a04ec2c364`. The standard check passed
920 of 920 tasks. The full retry exited zero with 949 of 949 successful, including
915 cache hits (Turbo summary `3Nnytvt4qazHZIXxn73pTEm8t8N`).

I compared that revision with `5c20c12e84`. The [Workspace comments](https://github.com/beep-effect/inventory-import/pull/2229)
and [model routing](https://github.com/beep-effect/inventory-import/pull/2232) passed their main checks.
[PR #2230](https://github.com/beep-effect/inventory-import/pull/2230) passed its checks and added
a cleanup before Turbo starts. Its regression test checks that a deleted example is gone
when the child starts. The task list and partitions stayed the same. I therefore count
the earlier pass for that workload, with the cleanup covered separately by the CLI test.
The workstation run predates the cleanup. [Main CI](https://github.com/beep-effect/inventory-import/actions/runs/50925955065)
has its own result for the combined tree.
