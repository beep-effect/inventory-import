---
type: History
title: Catalog sheet layout and total-row notices
description: Measure the catalog on the first parent and landed workbook traversal, then exercise its uncovered total-row warning.
---

# Catalog sheet layout and total-row notices

The hosted run checked out the first parent of #1204, `3f0195bb0`, and its landed merge,
`976d51b54`. Both ran the full catalog-domain fast suite, with V8 coverage of
`packages/catalog/domain/src/**/*.{ts,tsx}`. Fallow 3.53.0 read each revision's Istanbul map.

| Measurement | First parent | Landed merge |
| --- | ---: | ---: |
| Tests passed | 576 | 576 |
| Functions with measured CRAP of 30 or higher | 30 | 29 |
| `layoutSheet` cyclomatic complexity | 62 | 6 |
| `layoutSheet` cognitive complexity | 91 | 5 |
| `layoutSheet` measured coverage | 72.36% | 93.65% |
| `layoutSheet` measured CRAP | 143.2 | 6.0 |

The landed traversal still runs through `layoutSheet`. Its reported nested functions peak at
6 cyclomatic and 6 cognitive. The callback that describes a column header measured 6/6, and
the callback that collects extra cells measured 4/3. Both had full coverage. In the same file,
the total-row warning callback at line 546 measured 5 cyclomatic, 4 cognitive and 30.0 CRAP
with 0% coverage. It was the only measured function in the file at or above 30.
[First-parent report](https://github.com/beep-effect/inventory-import/actions/runs/47521076596/artifacts/15933267806) · [Landed report](https://github.com/beep-effect/inventory-import/actions/runs/47521076596/artifacts/15933048409)

The follow-up fixtures read a workbook with one total and one with a subtotal and grand total.
Each checks that the rows keep their cells in the imported table and that a single warning
identifies the exact source rows in singular or plural wording.
