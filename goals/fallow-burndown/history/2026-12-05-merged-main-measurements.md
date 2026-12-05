---
type: History
title: Fallow measurements after the CSV, catalog reader and optimistic write changes
description: Workspace inventory and coverage of three landed changes on main at f5b83a78f.
---

# Measurements on merged main

GitHub Actions checked out `f5b83a78fa7b498027cb9bca30177b0690ca9101` and ran Fallow 3.53.0
with the repository configuration. The workspace scan covered 3,132 files and 52,763 functions.
The full function output includes both first-party helpers under `apps/inventory/src/build/`.
[Run and command log](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/job/145665426025) · [Download the reports and coverage maps](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/artifacts/15932081471)

| Workspace measure | Opening revision `b2ed32333` | Merged revision `f5b83a78f` |
| --- | ---: | ---: |
| Dead-code report findings | 152 | 158 |
| Clone groups | 265 | 247 |
| Clone instances | 634 | 598 |
| Duplicated lines | 5,952 | 5,888 |
| Functions above 7 cyclomatic or 10 cognitive | 521 | 483 |
| Estimated CRAP of at least 30 | 204 | 188 |

Of the 483 over-limit functions, 460 exceed 7 cyclomatic, 267 exceed 10 cognitive, and 244 exceed both.
The 158 dead-code findings comprise one file, six exports, 134 namespace members named `Encoded`,
one component prop, 13 duplicate export names and three duplicate export aliases. The totals span all intervening
changes to main and the correction to the build-helper scan scope.
[Opening measurements and scope](2026-12-04-baseline.md)

## Retained schema companions

All 134 namespace findings have an exported class or schema value, a corresponding exported namespace,
and an `Encoded` declaration at Fallow's reported location on `f5b83a78f`. They span 86 files.
The 130 file, parent and member combinations from the earlier trace are all present. The four additional
members are `Leftovers.Encoded`, `SweepReport.Encoded`, `LeaseHome.Encoded` and `HeldLease.Encoded`.
Each has its own exported `S.Opaque` class and encoded interface in the pre-push lease module.
Rule R5 requires that interface for each class. Retain all 134, with each symbol and line recorded
in the workspace artifact above. The CLI's generated encoded type checks use the `encoded:write` task.
[Earlier per-symbol report](https://github.com/beep-effect/inventory-import/actions/runs/47504147634/artifacts/15926710901) · [Four schema declarations](https://github.com/beep-effect/inventory-import/blob/f5b83a78fa7b498027cb9bca30177b0690ca9101/packages/tooling/tool/cli/src/commands/Ci/PrePushLeases.schema.ts#L433-L574) · [Schema contract](../../../docs/standards/schema-first.md)

## Coverage on the merged revision

The same hosted job ran each package's fast suite with Node 22.23.4, Bun 1.4.4 and Vitest V8 5.1.2.
Fallow read the resulting Istanbul map separately for each scope. No measured function in these three scopes
reached 30 CRAP. The workspace estimate above also includes files outside these coverage maps.

| Package | Passing tests | Files included for coverage | Selected function | Cyclomatic / cognitive | Coverage | Measured CRAP |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| CSV | 157 | All TypeScript under `src` | `firstInvalidUtf8` | 3 / 3 | 100% | 3.0 |
| Catalog domain | 576 | `Review.rules.ts` and `TableView.rules.ts` | `comparedValue` | 7 / 8 | 92.9% | 7.0 |
| Client | 205 | `Optimistic.atoms.ts` | `run` | 5 / 4 | 94.1% | 5.0 |

The CSV byte validator originally measured 20 / 29 at 100% coverage. The catalog reader comparison measured
`comparedValue` at 64.3% coverage and 9.2 CRAP before the stored-item regression case landed.
The optimistic write originally measured 24 / 28 with 93.2% coverage and 24.2 CRAP.
[CSV comparison](2026-12-05-csv-encoding.md) · [Catalog reader comparison](2026-12-05-catalog-readers.md) · [Optimistic write comparison](https://github.com/beep-effect/inventory-import/actions/runs/47508801711)

The [workspace inventory](2026-12-05-workspace-inventory.md) records the scope and package ranking before this merged scan.
