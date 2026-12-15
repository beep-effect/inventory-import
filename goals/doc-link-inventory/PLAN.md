---
type: Plan
title: doc-link-inventory plan
description: Sequence, dependencies and progress for doc-link-inventory.
---

# doc-link-inventory

The [specification](SPEC.md) gives the proof for each step in order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Derive directed pairs from merged schema declarations | None | done [evidence](history/2026-12-15-direct-companions.md) |
| 2 | Reconcile aliases, re-exports and uncertain identities | 1 | done [evidence](history/2026-12-15-companion-identities.md) |
| 3 | Expose an inventory command and reconcile the whole repository | 2 | done [evidence](history/2026-12-15-link-command.md) |
| 4 | Record the pilot and workspace totals | 3 | done [evidence](history/2026-12-15-census.md) |

## Current blocker

None.

## Closing note

The [inventory command](history/2026-12-15-link-command.md) identifies schema companions
from declarations and records each direction separately. The [census](history/2026-12-15-census.md)
found 4,496 pairs across 85 owners. All 8,992 directions lacked a matching `@see` destination,
including 627 inputs that already linked to their schemas inline. Four unresolved re-exports
remain visible for review.

The [link law](../doc-link-law/SPEC.md) can use the directed IDs to check for regressions.
The [review sweep](../doc-link-sweep/SPEC.md) can use the block inventory to cover unchanged
and private documentation, including modules outside the published reference.
