---
type: Plan
title: "doc-migration, plan"
description: The sweeps of the doc-migration goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The fixers over every package: refused tags out, categories generated, twins folded, annotation leads written | `doc-standard` | doing [first sweep](history/2026-12-04-first-sweep.md) |
| 2 | Provenance and paths rewritten; decisions given their pointer and `governs` | 1 | doing |
| 3 | `@example` tags rewritten as run fences or deleted | 1 | doing |
| 4 | Overload blocks written on every dual | 1 | doing |
| 5 | The loop's pass, package by package: written categories and comments | `doc-loop`, 1 | doing [package review on #1087](history/2026-12-04-verified-package-review.md) |
| 6 | The ledgers removed | 2, 3, 4, 5 | doing |

## Blockers

The combined documentation pull request carries the remaining package work. Each package closes when its live documentation findings and ledgers agree at zero.
