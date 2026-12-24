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
| 3 | Review all package and root batches | 2 | doing [package merges and inventory](history/2026-12-22-package-merges.md) |
| 4 | Retire the transition | 3 | todo |

## Next work

Benjamin chose on 2026-12-22 to [fix every missing link and read only the blocks the sweep changes](../../explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits.md).

The [package merges and inventory](history/2026-12-22-package-merges.md) left 9,116 directions to write across 68 owners.

1. Give the review a mode that covers only the blocks a branch changed, and prove it on `@beep/table-schema`.
2. Recompute the inventory on the merged pilot. Follow the [grouping decision](../../explorations/jsdoc-interconnections/decisions/2026-12-22-group-the-remaining-link-repairs.md) and
   [lane assignments](history/2026-12-22-review-lanes.md) for eleven pull requests across four lanes and five waves.
   Merge each wave before starting the next. Keep owners separate within each group, commit shared schemas first
   and preserve both readers’ verdicts on every changed block. Escalate after three unresolved rounds.
3. Reconcile the inventory and the receipts, then start step 4.

The [access reread](history/2026-12-17-access-integration.md#verification-after-the-six-edits) covered
all 800 items at that merge. The [agent briefings and kit description merges](history/2026-12-21-merged-links.md)
left neither package with a missing link.
