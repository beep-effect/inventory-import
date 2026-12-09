---
type: Plan
title: Effect process exit codes, plan
description: Inventory process-status handling, prove a deterministic check, migrate its findings and evaluate the agent trait.
---

# Plan

The [specification](SPEC.md) gives the motivating case and the acceptance checks.

Benjamin settled the scan boundary, teardown policy and fixture output on 2026-12-05 and approved the
[registered trait](../../.agents/traits/let-typed-failures-carry-exit-codes.md). Implementation can begin.

| # | Step | Proof | Status |
| --- | --- | --- | --- |
| 1 | Apply the agreed scan boundary and record the inventory at the implementation revision. Inspect process bindings, writes, calls and child-program strings. | File, line, owner and reason for each candidate, with counts by disposition. | done [inventory](INVENTORY.md) |
| 2 | Reuse the Git file selection from [listed.ts](../../packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts). Resolve the global process and imported bindings in the syntax tree. Check calls to the process exit function and writes to its exitCode property, including aliases and literal bracket access. Register the public law command in the check pipeline. | Positive tests cover global and imported process, renamed imports, and an assignment in a helper. Passing fixtures cover status reads, a shadowing local object, simulated child-program strings, child status inspection and the crash signal. The full run lists every remaining violation. | done [#1523](https://github.com/beep-effect/inventory-import/pull/1523) |
| 3 | Migrate every confirmed violation, using the inventory to check status, reporting and resource cleanup. Keep invalid arguments silent by suppressing reporting for that failure alone. Document the law once enforced. | Subprocess regression tests pass and the full law reports zero violations. | done [#1505](https://github.com/beep-effect/inventory-import/pull/1505), [#1523](https://github.com/beep-effect/inventory-import/pull/1523) |
| 4 | Evaluate the registered trait on labeled examples of expected failures and mappings that need the whole exit. | The traits catalog loads it and its evaluation meets the thresholds in the trait standard. | done [evaluation](TRAIT-EVALUATION.md) |
| 5 | Re-run the inventory and close the goal with the commands, counts and observed process behavior. | The acceptance checks in the specification have evidence at the closing revision. | done [closeout](history/2026-12-09-closeout.md) |
