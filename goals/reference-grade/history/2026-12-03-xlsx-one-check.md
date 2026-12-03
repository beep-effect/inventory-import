---
type: History
title: "The xlsx read checked once, whole"
description: How the xlsx reader went from a checked make at every level (since step 5's #734) to one check of the whole read, and what each costs on a large workbook.
from: goals/reference-grade
---

# The xlsx read checked once, 2026-12-03

Step 5's [xlsx lane](2026-12-03-step-5-xlsx.md) (#734) built each row, sheet, the workbook and the read with a checked
`make`, and each walked every cell again: a large file read about a third slower. The orchestrator asked for this
right after, because a person loading a big file waits that much longer.

`readWorkbook` in `src/Xlsx.ts` now puts the read together as plain data (the rows as the reader holds them,
`ReadRow`) and decodes it once through `S.toType(XlsxRead)`, which runs every check of the read, its sheets, its rows
and its cells. A refusal there is the reader's own fault and dies with the `SchemaError`, as a checked `make` threw
before. The cells are still made one by one with their checks, as #734 left them. `toRow` stays for `Xlsx.rows`, which
hands rows one at a time.

The same workbook as #734's (50,000 rows of 10 columns, 1.5 MB), on node 22, the fastest two of ten reads each, the
three versions run in turn, twice:

| Version | Read |
| --- | ---: |
| before #734, nothing checked | 2.31 to 3.47 s |
| main, a checked `make` at each level | 3.24 to 3.59 s |
| one check | 1.50 to 1.54 s |

This machine was shared with other sessions' runs, so the first two spread. The one check was the fastest every
time. #734's own numbers (1.92 s, 2.56 s) were on node 26 and are not comparable with these.

Checked: the package's type-check and its 208 tests (the hostile and unreadable workbooks among them, each refusal
unchanged), catalog-web's reader (40) and parity (24) tests. The timing was a throwaway test, not committed. Not seen
on screen.
