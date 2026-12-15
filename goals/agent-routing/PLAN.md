---
type: Plan
title: Agent routing migration plan
description: Sequence the selector, launchers, isolated loop adapters, guidance and local proof before closing the goal.
---

# Agent routing migration plan

## Current blocker

Awaiting a [separate implementation launch](../../explorations/account-pool/decisions/2026-12-14-routing-packet-only.md).
Benjamin settled the [scope and acceptance checks](SPEC.md). The admission PR changes documents only.
On December 14, `bun run beep goals done standing-authority` printed `goals/standing-authority: complete`.
There were 21 active goals before admission at `58dddf95c4`, within the
[26-goal limit](../../explorations/ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md).

| # | Step | Status |
| --- | --- | --- |
| 1 | Inventory launch sites and capabilities. Build the tested selection policy for both objectives, account eligibility, overrides, credits and exhaustion. Add AgentRouting tests in the CLI package. | done |
| 2 | Wire Successor.schema.ts, Orchestrator.command.ts and successor delivery to the selection. Update the stale Sol example and test flags, effort forwarding and duplicate prevention. Route domain work before Claude dispatch. | doing |
| 3 | Migrate DocLoopReview.task.ts and the shared DocLoopFix.task.ts path. Update DocLoop.task.ts attribution, command help and decision references. Prove structured output, timeouts and isolation. | doing |
| 4 | Migrate agent-record’s WeeklyLoop.task.ts. Prove file-only assessment, environment filtering and refusal before private data can reach an unsafe adapter. Preserve the outer publication runner. | doing |
| 5 | Reconcile account-pool and orchestrate skills, docs/account-pool.md, docs/agents.md, Claude domain guidance and generated command docs. Record the fleet handoff below in history. | done [handoff](history/2026-12-15-local.md) |
| 6 | Run the SPEC suites and synthetic local smoke checks. Link sanitized history here, resolve discrepancies and merge each implementation PR through the gate. | doing |
| 7 | Close in a separate documentation PR with checked acceptance, final statuses and a closing note. After merge verify with `bun run beep goals done agent-routing`. | todo |

## Fleet handoff

Start with the [existing recovery guide](../../docs/account-pool.md). The server cycles through Claude plans,
Console, ChatGPT plans and OpenAI credits from the current pool, trying peers first. A new launch can choose
Neon even though the enrolled recovery list lacks it. Never promise the server follows the task-specific order.

For DankStation, beep-worker, tbk-worker, dankserver and tom-pc-1-wsl, list verified capabilities separately
from unknowns. Identify beep-effect’s doctrine, picker and enrollment manifest owners and the T3 server’s
recovery responsibility. Describe how a future rollout would carry task intent and effort, verify Antigravity,
test quota transitions and earliest reset, preserve session or summary handoff, compare redacted plans and
restore the previous manifest. Leave enrollment and all rollout tests to that separately authorized work.
