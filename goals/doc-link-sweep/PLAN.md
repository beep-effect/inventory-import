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
| 2 | Pilot on the access domain | 1 | done [pilot](history/2026-12-16-access-pilot.md) |
| 3 | Review all package and root batches | 2 | doing [agent briefings host](history/2026-12-20-agent-briefings-host.md) |
| 4 | Retire the transition | 3 | todo |

## Next review

Refresh the access inventory on `6ecfd2505a` to cover the five files identified in the [pilot report](history/2026-12-16-access-pilot.md#closed-inventory-on-2026-12-17).
