---
type: History
title: Catalog item review and table command validation
description: Source revisions, tests and function measurements for the server and screen's catalog review rules and the table assistant.
---

# Catalog readers

The catalog domain's item builder measured 23 cyclomatic and 7 cognitive. The two review passes that prepare and classify rows measured 15/11 and 20/23. The assistant's command checker measured 22/24. These functions serve the review screen, the server's import decision and the table controls. Three smaller over-limit functions in the same review file handle rival problems and how stored values are compared. [Workspace report](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)

The batch starts at `5a3658dcf`. Revision `2e75c51d0` separates item text and field validation, stored-item decisions, rival facts, and the construction of each reviewed row. Table command validation checks the search box, the column, its operators and its operands. A failure still rejects the entire command. The tests exercise those entry points through the catalog domain, including stored and changed items, rival decisions, accepted proposals, empty filters and invalid filter values.

The paired hosted run uses the entire catalog domain fast suite with Vitest V8 coverage of the two files. Fallow uses each revision's own coverage map for the CRAP comparison. [Package tests and Fallow reports](https://github.com/beep-effect/inventory-import/actions/runs/47506777078)

The base and changed runs each passed 575 tests across 67 files. The table gives cyclomatic and cognitive complexity together and the measured CRAP score from each revision. Every function Fallow reported in these two files on the changed revision was within 7 cyclomatic, 10 cognitive and 30 measured CRAP.

| Function | Base complexity | Changed complexity | Base CRAP | Changed CRAP |
| --- | --- | --- | ---: | ---: |
| `toItem` | 23 / 7 | 5 / 4 | 23.0 | 5.0 |
| `first` | 15 / 11 | 1 / 0 | 15.0 | 1.0 |
| `rows` | 20 / 23 | 2 / 1 | 20.0 | 2.0 |
| `problemsOf` | 9 / 10 | 4 / 2 | 9.0 | 4.0 |
| `comparedValue` | 11 / 14 | 7 / 8 | 14.1 | 9.2 |
| `shownSide` | 9 / 11 | 7 / 9 | 9.0 | 7.0 |
| `check` | 22 / 24 | 4 / 3 | 22.0 | 4.0 |

The changed comparison covered 64.3% of `comparedValue`. A subsequent regression case exercises both sides of a unit change and a tracking-flag change through the stored-item review. The figures above precede that case. [Base coverage and Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47506777078/artifacts/15927655895), [changed coverage and Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47506777078/artifacts/15927252439).
