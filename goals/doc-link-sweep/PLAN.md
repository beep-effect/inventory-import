---
type: Plan
title: doc-link-sweep plan
description: Sequence, dependencies and progress for doc-link-sweep.
---

# doc-link-sweep

The [specification](SPEC.md) gives the proof for each step in order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Add full-inventory input and resumable receipts | doc-link-law | done [evidence](history/2026-12-16-review-receipts.md) |
| 2 | Pilot on the access domain | 1 | doing [pilot](history/2026-12-16-access-pilot.md) |
| 3 | Review all package and root batches | 2 | todo |
| 4 | Retire the transition | 3 | todo |

## Access verification

[The companion law](../doc-link-law/SPEC.md) is complete. [The Access edits](https://github.com/beep-effect/inventory-import/pull/2024)
merged with all hosted checks passing. Before starting step 3, reconcile the [pilot](history/2026-12-16-access-pilot.md)
with the final inventory. Every item needs two current verdicts, including decisions to leave it unchanged.
