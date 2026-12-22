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

## Next work

Benjamin chose on 2026-12-22 to [fix every missing link and read only the blocks the sweep changes](../../explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits.md).

1. Merge the ten package pull requests queued on 2026-12-21 and rebuild the inventory.
2. Give the review a mode that covers only the blocks a branch changed, and prove it on `@beep/table-schema`.
3. Fix the packages with gaps, one pull request each, the CLI, the catalog domain and the table schema first.
4. Reconcile the inventory and the receipts, then start step 4.

The [access reread](history/2026-12-17-access-integration.md#verification-after-the-six-edits) covered
all 800 items at that merge. The [agent briefings and kit description merges](history/2026-12-21-merged-links.md)
left neither package with a missing link.
