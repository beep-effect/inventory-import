---
type: Plan
title: doc-link-inventory plan
description: Sequence, dependencies and progress for doc-link-inventory.
---

# doc-link-inventory

The [specification](SPEC.md) gives the proof for each step in order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Derive directed pairs from merged schema declarations | None | doing |
| 2 | Reconcile aliases, re-exports and uncertain identities | 1 | todo |
| 3 | Expose an inventory command and reconcile the whole repository | 2 | todo |
| 4 | Record the pilot and workspace totals | 3 | todo |

## Current blocker

None. Begin with the two account schemas and the wrong-target counterexample.
