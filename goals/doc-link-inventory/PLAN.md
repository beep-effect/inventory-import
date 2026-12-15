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
| 4 | Record the pilot and workspace totals | 3 | done [evidence and closing note](history/2026-12-15-close.md) |

## Current blocker

None. The census is recorded. Close the goal in a separate pull request after the step 4 evidence merges.
