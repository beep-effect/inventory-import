---
type: History
title: Merged workspace inventory and documentation category coverage
description: Workspace measurements on e8f92ef1c, live XLSX reader calls, and coverage of documentation category repairs.
---

# Merged workspace inventory

Fallow 3.53.0 scanned 3,200 files and 54,892 functions on merged main `e8f92ef1c`.
The table uses the static reports from each revision. Between the two scans the repository added three support
entry points and TypeScript project definitions for the documentation app, system chrome and documentation model.
The differences include that scope change and the intervening changes on main.
[Hosted reports](https://github.com/beep-effect/inventory-import/actions/runs/47521484260/artifacts/15934523607) · [Prior measurements](2026-12-05-merged-main-measurements.md)

| Workspace measure | `f5b83a78f` | `e8f92ef1c` |
| --- | ---: | ---: |
| Dead-code findings | 158 | 148 |
| Clone groups | 247 | 211 |
| Clone instances | 598 | 475 |
| Duplicated lines | 5,888 | 6,012 |
| Functions above either complexity limit | 483 | 339 |
| Above 7 cyclomatic | 460 | 325 |
| Above 10 cognitive | 267 | 145 |
| Estimated CRAP at least 30 in the static report | 188 | 132 |

The 148 dead-code findings comprise 134 namespace members, three class members, eight duplicate export names
and three duplicate export aliases. Of the 134 namespace members, 133 have the same file, parent and member as
the previous report. The new member is `PushCache.Encoded`, the encoded union of its two tagged cases required
by the schema contract. The previous `CutPlan.Encoded` row disappeared.
[PushCache union](https://github.com/beep-effect/inventory-import/blob/e8f92ef1c/packages/tooling/tool/cli/src/commands/Ci/PrePushCache.schema.ts#L51-L109) · [Schema standard](../../../docs/standards/schema-first.md)

All three flagged class members have calls in the production XLSX reader. The sheet stream passes each XML
event to `SheetReader.push`, takes the layout from `finish()`, and reads `warnings` when assembling the
result. The workbook warning path also reads the property. Retain all three.
[Sheet stream and warnings](https://github.com/beep-effect/inventory-import/blob/e8f92ef1c/packages/foundation/modeling/xlsx/src/Xlsx.ts#L151-L177) · [Workbook warnings](https://github.com/beep-effect/inventory-import/blob/e8f92ef1c/packages/foundation/modeling/xlsx/src/Xlsx.ts#L240-L248)

## Documentation parser and category repair

On `e8f92ef1c`, all 38 tests across DocBlock, DocExtract, DocLoopReview and DocLeadFix passed. With Vitest
V8 coverage of `DocBlock.rules.ts`, Fallow measured `descriptionOf` at 1 cyclomatic, 0 cognitive and 1.0
CRAP with 100% coverage. It measured `blockTags` at 2/1 and 2.0 CRAP with 85.7% coverage. The single
function scoring at least 30 in the covered module was the reduction inside `rewriteCategories` at line 736.
It measured 10/8 and 110.0 CRAP with 0% coverage in those four suites.
[Hosted tests and commands](https://github.com/beep-effect/inventory-import/actions/runs/47521484260/job/145678610640)

The documentation maintenance suite exercises inline duplicate tags, fenced Markdown, omitted roles,
multi-line replacements, and a second repair on the same input. The source of the repair was identical on
`e8f92ef1c` and `742e49ecc`. Revision `bd9afa40c` separates replacement of the retained category
from removal of duplicates and adds a CRLF fixture for a value continuing onto the closing line.
The paired measurement runs the original four suites plus DocMaintenance and the same CRLF fixture
on each source revision. This supplies a common coverage scope for the category rewrite.
[Maintenance fixtures](https://github.com/beep-effect/inventory-import/blob/742e49ecc/packages/tooling/tool/cli/test/DocMaintenance.test.ts)

All 53 tests passed on both revisions. With those five suites, the category reducer at line 736 on
`742e49ecc` measured 10 cyclomatic, 8 cognitive and 10.0 CRAP with 100% coverage. On `bd9afa40c`
the reducer at line 759 measured 3 cyclomatic, 2 cognitive and 3.0 CRAP. The extracted
`replaceCategory` measured 2 cyclomatic, 1 cognitive and 2.0 CRAP. Both had 100% coverage.
No measured function in this file reached 30 CRAP on either side of this five-suite comparison.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47526334582/artifacts/15936272541)
and [changed report](https://github.com/beep-effect/inventory-import/actions/runs/47526334582/artifacts/15936980828).
