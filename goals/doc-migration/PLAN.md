---
type: Plan
title: "doc-migration, plan"
description: The sweeps of the doc-migration goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`. The table tracks verification on landed main.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The fixers over every package: refused tags out, categories generated, twins folded, annotation leads written | `doc-standard` | doing [first sweep](history/2026-12-04-first-sweep.md), [category twins](history/2026-12-10-category-twins.md) |
| 2 | Provenance and paths rewritten; decisions given their pointer and `governs` | 1 | doing |
| 3 | `@example` tags rewritten as run fences or deleted | 1 | doing |
| 4 | Overload blocks written on every dual | 1 | doing |
| 5 | The loop's pass, package by package: written categories and comments | `doc-loop`, 1 | doing [package review on #1087](history/2026-12-04-verified-package-review.md) |
| 6 | The ledgers removed | 2, 3, 4, 5 | doing |

## Package migration receipts

The table records which integration pull requests changed source in each package. Package closure also requires the live documentation laws and example suite to pass.

| Pull requests | Packages |
| --- | --- |
| [#1087](https://github.com/beep-effect/inventory-import/pull/1087) | `@beep/agent-record`, `@beep/agent-record-ingest`, `@beep/agent-record-model`, `@beep/better-auth`, `@beep/browser`, `@beep/cli-help`, `@beep/csv`, `@beep/d1`, `@beep/doc-model`, `@beep/duckdb`, `@beep/infra`, `@beep/locale`, `@beep/observability`, `@beep/openrouter`, `@beep/schema`, `@beep/test-throw`, `@beep/unsafe-assert`, `@beep/utils`, `@beep/vocabulary`, `@beep/xlsx`, `@inventory/access-contract`, `@inventory/access-domain`, `@inventory/access-host`, `@inventory/access-web`, `@inventory/catalog-contract`, `@inventory/docs`, `@inventory/form`, `@inventory/kernel`, `@inventory/model-app`, `@inventory/taxonomy`, `@inventory/usage-contract`, `@inventory/usage-domain` |
| [#1087](https://github.com/beep-effect/inventory-import/pull/1087), [#1297](https://github.com/beep-effect/inventory-import/pull/1297) | `@beep/repo-cli`, `@inventory/app`, `@inventory/catalog-host`, `@inventory/catalog-web`, `@inventory/client`, `@inventory/ontology`, `@inventory/review` |
| [#958](https://github.com/beep-effect/inventory-import/pull/958), [#1018](https://github.com/beep-effect/inventory-import/pull/1018) | `@beep/identity`: at zero when the laws landed, and its last source change passed them |
| [#1033](https://github.com/beep-effect/inventory-import/pull/1033), [#1058](https://github.com/beep-effect/inventory-import/pull/1058) | `@inventory/agent-briefings-host`: written to the standard when it was added |
| [#1216](https://github.com/beep-effect/inventory-import/pull/1216) | `@beep/app-map`, `@beep/redaction`: written to the standard when they were added |
| [#1287](https://github.com/beep-effect/inventory-import/pull/1287) | `@beep/system-chrome`: written to the standard when it was added |
| None: vendored | `@beep/types`: copied from beep-effect and checked by `bun run beep vendor check`, which the goal's non-goals leave out |
| [#1016](https://github.com/beep-effect/inventory-import/pull/1016), [#1087](https://github.com/beep-effect/inventory-import/pull/1087) | `@inventory/catalog-domain` |
| [#1087](https://github.com/beep-effect/inventory-import/pull/1087), [#1167](https://github.com/beep-effect/inventory-import/pull/1167) | `@inventory/ui` |
| [#1638](https://github.com/beep-effect/inventory-import/pull/1638) | `@beep/infra`, `@inventory/access-domain`, `@inventory/model-app`: the last category-fixer twin blocks |

## Blockers

`doc-standard` and `doc-loop` have landed. Doc-loop step 3 is pull request 1620. Step 1 stays open: the lead fixer reports nothing left, the category fixer folded the last nine twin blocks in [the 2026-12-10 note](history/2026-12-10-category-twins.md), and the tag fixer's five remaining places are package names inside sentences, which it would cut. Steps 2, 3, 4 and 5 can each be their own pull request. Step 6 waits on them. The note lists the packages that still have no category-review ledger.
