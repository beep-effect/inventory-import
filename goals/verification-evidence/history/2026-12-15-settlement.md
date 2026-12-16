---
type: History
title: Agent outcome evidence still pending
description: The weekly evidence threshold, the read-only proposal report and the remaining observations for a real settlement.
---

# Agent outcome evidence still pending

[Step 6](../PLAN.md) follows the [weekly report](../../agent-loop/history/2026-12-15-weekly-rework-budget.md).
The installed service at `7b38e90b7e` found an upper bound of 69 distinct sessions over 13 days.
It skipped rework for 196 linked merges because no pattern could yet cover 14 days. This was a
short-span refusal after the generation became available. The count of qualifying cases remains unknown.

The [settlement command](../../agent-loop/history/2026-12-15-settlement.md), built from `cb62c35f83`,
found zero labelled proposals. The fixtures demonstrate the refusal paths only. A scheduled run
must produce a qualifying proposal before we can record a prediction, the full observation window,
its actual results and the aggregate coverage from `agents rates`. The proposal remains for Benjamin
to merge or close.

[PR 1915](https://github.com/beep-effect/inventory-import/pull/1915) landed at
`c1aa98000f23e6f8d97f035d382c105890b0bd12`, tree `fb08b31c1b8c8f53cfbd32586bb15cc053ba8d30`.
The [hosted fixture results](2026-12-15-service-agreement.md#hosted-counterexamples-and-their-limits)
cover the proposal reader and settlement on the proposed merge. The
[push to main](https://github.com/beep-effect/inventory-import/actions/runs/49661160958)
failed in planning. The scheduled observation and follow-up remain open.
