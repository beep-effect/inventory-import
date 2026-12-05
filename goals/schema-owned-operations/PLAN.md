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

## Publication against a failing main

Benjamin chose to keep the schema PR scoped on December 5. Compare failures on the proposed merge with an untouched checkout of the same base, repair every additional finding, and use the documented draft-publication check when the gate reports matching failures. Keep the PR open through the upstream repair and rerun the prospective merge before marking it ready.

At upstream `742e49ecc`, all 46 ledger laws ran. Ten failed with 50 diagnostics across 25 paths. The affected laws cover assertions, atom names, block files, defaults, defects, dual APIs, Effect function returns, prop types, readonly data and workflow scripts. The CI repair opened for this base is [PR #1289](https://github.com/beep-effect/inventory-import/pull/1289). Its scope and the final merge gate determine which failures remain after it lands.

The paired documentation shards returned matching diagnostics after the pre-existing Better Auth category was retained. The paired root shards reported the same eight failed tasks and the same two import violations. The draft comparator refused their output. The imports diagnostic reports 3,410 scanned files on main and 3,414 on the feature, the formatter prints its runtime, and the internals summary includes the generated Turbo log name. Recheck after the upstream repair changes those failing tasks. The schema-operations law and its nine regression tests passed on the scoped branch.
