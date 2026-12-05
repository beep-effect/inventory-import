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
