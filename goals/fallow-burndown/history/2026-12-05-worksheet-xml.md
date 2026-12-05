---
type: History
title: Reading worksheet tags and cells
description: The worksheet reader separates the XML depth rules from cell decoding, warnings and row accounting.
---

# Reading worksheet tags and cells

Six functions in the worksheet XML reader exceeded the agreed limits in the workspace inventory. The file had the same contents on the comparison base, `5a3658dcf`. [Opening inventory](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)

| Function | Cyclomatic | Cognitive |
| --- | ---: | ---: |
| start | 34 | 45 |
| endCell | 23 | 38 |
| columnOf | 14 | 14 |
| styleFormat | 9 | 9 |
| closed | 8 | 7 |
| finish | 8 | 8 |

Revision `e0df8e82f` dispatches opening tags by their depth, keeps shared formula resolution and value decoding in separate operations, and checks duplicate columns before appending to a row. Cell references still use a bounded letter scan followed by a digit scan. A regression test exercises absolute references, the last legal column, one column past the boundary and malformed row suffixes.

The hosted comparison runs the XLSX package at both revisions and collects V8 coverage for `src/internal/sheet.ts` in Istanbul JSON format. Fallow reads each map beside the source that produced it. [Package tests, maps and complexity reports](https://github.com/beep-effect/inventory-import/actions/runs/47505215254)

## Measured results

Both revisions passed the same 209 XLSX tests. Fallow 3.53.0 read the Istanbul maps from Vitest's V8 provider. The changed file had zero functions above either complexity limit and zero measured CRAP scores of 30 or higher. The new cell-reference regression was added after this comparison. [Base report and coverage](https://github.com/beep-effect/inventory-import/actions/runs/47505215254/artifacts/15926627624) and [changed report and coverage](https://github.com/beep-effect/inventory-import/actions/runs/47505215254/artifacts/15926841949).

| Function | Changed cyclomatic / cognitive | Measured CRAP before → after | Measured coverage before → after |
| --- | ---: | ---: | ---: |
| start | 7 / 7 | 34 → 7 | 100% → 100% |
| endCell | 7 / 6 | 23 → 7 | 97.9% → 95.5% |
| columnOf | 7 / 8 | 15 → 7 | 82.6% → 90.9% |
| styleFormat | 6 / 5 | 9 → 6 | 100% → 100% |
| closed | 7 / 6 | 8 → 7 | 100% → 100% |
| finish | 3 / 2 | 8 → 3 | 100% → 100% |
