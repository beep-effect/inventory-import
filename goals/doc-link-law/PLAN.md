---
type: Plan
title: doc-link-law plan
description: Sequence, dependencies and progress for doc-link-law.
---

# doc-link-law

The [specification](SPEC.md) gives the proof for each step in order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Implement shared comparison and diagnostics | doc-link-inventory | done [evidence](history/2026-12-15-companion-links.md) |
| 2 | Integrate local and full checks | 1 | done [evidence](history/2026-12-15-companion-checks.md) |
| 3 | Enable the merge-base regression gate | 2 | done [evidence](history/2026-12-15-companion-regressions.md) |
| 4 | Teach the rule and verify navigation | 3 | done [evidence](history/2026-12-15-companion-navigation.md) |

## Current blocker

None.

## Closing note

[Step 4](history/2026-12-15-companion-navigation.md) merged in [#1952](https://github.com/beep-effect/inventory-import/pull/1952).
The shared check blocks newly missing directions. The [sweep](../doc-link-sweep/SPEC.md) owns
the review of every first-party block, the remaining repairs and the switch to zero gaps.
