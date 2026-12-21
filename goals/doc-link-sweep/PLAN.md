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
| 3 | Review all package and root batches | 2 | doing |
| 4 | Retire the transition | 3 | todo |

## Next review

Verify the four [agent briefings host corrections](history/2026-12-20-agent-briefings-host.md).
The [access web merge](history/2026-12-19-access-web-integration.md#inventory-at-the-merge)
records the outstanding Access reconciliation.
