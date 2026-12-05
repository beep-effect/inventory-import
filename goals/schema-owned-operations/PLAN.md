---
type: Plan
title: Schema ownership migration plan
description: Record architecture choices, inventory and migrate consumers in parallel, then enforce and verify the result.
---

# Implementation plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Settle ownership, scope and naming against concrete uses. | done |
| 2 | Inventory tracked sources, classify candidates and collect unique tells. | done |
| 3 | Migrate by owner and update every caller, including tests. | done |
| 4 | Turn verified tells into deterministic checks with positive and negative fixtures. | done |
| 5 | Reconcile the standard, skills, edit hook and advisory trait. | done |
| 6 | Repeat the census, run behavioral and publication checks and establish merge readiness of the single PR. | doing |

## Verification

Both ledger implementations passed their slow suites, nine cases in two files. All eight Catalog domain proof files passed. Removing each of the 16 upstream patches in turn caused its corresponding test to fail as expected. The CLI suite passed 3,241 tests across 220 files, the Inventory fast suite passed 343 tests, and the legacy sorting address suite passed 17 tests. The isolated law and edit-hook fixture checks an untracked caller in its own temporary Git repository.

The [app](APPS.md), [product](PRODUCT.md) and [tooling](TOOLING.md) reports distinguish the deterministic findings from the wider traits review. The PR's publication receipt and hosted checks establish readiness on its actual head and base.
