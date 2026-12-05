---
type: History
title: Excel date markers and number format sections
description: Trace and exercise the XLSX date-format classifier, delimiter handling and first-section selection.
---

# Excel date formats

On merged main `e8f92ef1c`, Fallow 3.53.0 measured `isDateFormat` at 28 cyclomatic and 36 cognitive
with estimated CRAP 30.6. It also measured `firstSection` at 11/15 with estimated CRAP 37.1 and the
date literal reader at 9/9. The source was identical at the implementation base `742e49ecc`.
This classifier controls the public format predicate, whether a numeric workbook cell becomes a date,
and how a cell's displayed value is classified.
[Workspace measurements](https://github.com/beep-effect/inventory-import/actions/runs/47521484260/artifacts/15934523607) · [Workbook reader](https://github.com/beep-effect/inventory-import/blob/742e49ecc/packages/foundation/modeling/xlsx/src/internal/workbookPart.ts#L142)

The test revision `79a3fcb69` adds cases to the existing comparison with SheetJS for quoted date letters,
bracketed blocks, numeric exponents, General, calendar codes and meridiem markers. Separate cases pin how
the reader consumes the character after a fill or escape, ignores mixed elapsed units and handles an
unrecognized calendar code. The display tests also exercise a semicolon inside quotes, a missing closing
quote or bracket, an empty first section and a third section for serial zero.

Revision `ebaa75018` gives quoted literals and bracketed blocks one delimiter search. Each caller still
decides what an unterminated literal means for its result. The classifier skips literal text and numeric
runs, recognizes calendar and meridiem markers, and checks elapsed units in their brackets. The first-section
reader counts real separators and cuts at the earliest one.

The paired hosted run uses the complete XLSX package suite from `79a3fcb69` on both source revisions.
It collects Vitest V8 coverage of `src/internal/numberFormat.ts` and gives each revision's Istanbul map
to Fallow. The static estimates above and the coverage-based comparison have different provenance.

All 219 XLSX tests passed on both revisions. The following functions had 100% measured coverage on each side.

| Function | Cyclomatic before → after | Cognitive before → after | Measured CRAP before → after |
| --- | ---: | ---: | ---: |
| `isDateFormat` | 28 → 6 | 36 → 9 | 28.0 → 6.0 |
| `firstSection` | 11 → 7 | 15 → 7 | 11.0 → 7.0 |
| `dateTextFrom` | 9 → 7 | 9 → 6 | 9.0 → 7.0 |

The new literal skipper measured 7 cyclomatic and 7 cognitive with 100% coverage. Three numeric functions
in the module still exceeded a limit. Format classification measured 11/10, General rendering 13/16
and fixed or padded rendering 9/9. The next comparison exercises notation boundaries, signs on values
rounded to zero, and the upper limit for rendering fixed digits.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47526778526/artifacts/15935954531)
and [changed report](https://github.com/beep-effect/inventory-import/actions/runs/47526778526/artifacts/15936501468).
