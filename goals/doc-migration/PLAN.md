---
type: Plan
title: "doc-migration, plan"
description: The sweeps of the doc-migration goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
The remaining sweeps share [PR #1087](https://github.com/beep-effect/inventory-import/pull/1087). The [package review record](history/2026-12-04-verified-package-review.md) records which packages received a review and which had an empty queue.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The fixers over every package: refused tags out, categories generated, twins folded, annotation leads written | `doc-standard` | doing [first sweep](history/2026-12-04-first-sweep.md) |
| 2 | Provenance and paths rewritten; decisions given their pointer and `governs` | 1 | doing |
| 3 | `@example` tags rewritten as run fences or deleted | 1 | doing |
| 4 | Overload blocks written on every dual | 1 | doing |
| 5 | The loop's pass, package by package: written categories and comments | `doc-loop`, 1 | doing |
| 6 | The ledgers removed | 2, 3, 4, 5 | doing |

## Blockers

The documentation standard has landed. Step 5 still depends on the [documentation loop’s acceptance run](../doc-loop/SPEC.md). The package sweeps in steps 1–4 can proceed independently of that run.
