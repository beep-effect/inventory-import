---
type: Decision
title: "A cell the file readers cannot read faithfully becomes an unreadable cell with its reason"
date: 2026-12-01
state: answered
governs:
  - packages/foundation/modeling/xlsx/src/Xlsx.ts#readSheets
  - packages/foundation/modeling/xlsx/src/XlsxDiagnostic.schema.ts#XlsxPartProblem
  - packages/foundation/modeling/xlsx/src/internal/ooxml.ts#writtenCellChars
  - packages/foundation/modeling/xlsx/test/unreadable.test.ts
---

**Decision:** 26 findings in the two file readers every import goes through (@beep/xlsx 19, @beep/csv 7), for example xlsx sheet.ts:561: a blank shared-string index shows the sheet's first string in that cell, a silent wrong value. An hour of 99 rolls into another valid-looking date (sheet.ts:574). A style index of -1 turns a number into a date with no warning (:481). A serial past year 9999 in a 1904 workbook fails the whole import (XlsxSerial.schema.ts:104). A valid workbook whose main part has another name is called not-a-workbook. A part that is not a worksheet reads as an empty sheet. A file the writer produced fails its own cell limit. The rest turn crashes into typed errors and close CSV cap gaps. Which rule? Held by the package quality loop; shortlist round 4 ([shortlist](../goals/package-quality-loop/shortlist.md), "File readers").

**Answer:** Unreadable cell, with warning. Any value the reader cannot read faithfully becomes an unreadable cell that the review shows with its reason, never a wrong value or a failed import. maxCellChars measures decoded text. A selected alias sheet is refused as malformed. All 26 fixes go in one pull request per package. I chose; the agent recommended the same.

**Why:** The file readers never show a wrong value and never fail a whole import over one cell; the review says which cell and why, and the person decides. Rejected: Fail the whole file (Any such cell refuses the file with a typed error naming the cell. Simpler, but one bad cell blocks every other row); Decide one by one (Each of the 26 comes back as its own question).

**Where:** `packages/foundation/modeling/xlsx/src/internal/sheet.ts:561`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:574`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:481`, `packages/foundation/modeling/xlsx/src/XlsxSerial.schema.ts:104`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:180`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:359`, `packages/foundation/modeling/xlsx/src/internal/workbookPart.ts:276`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:500`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:538`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:177`, `packages/foundation/modeling/xlsx/src/XlsxCell.schema.ts:252`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:582`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:216`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:567`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:567`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:321`, `packages/foundation/modeling/xlsx/src/XlsxWorkbook.schema.ts:470`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:246`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:248`, `packages/foundation/modeling/csv/src/internal/machine.ts:638`, `packages/foundation/modeling/csv/src/internal/machine.ts:633`, `packages/foundation/modeling/csv/src/Csv.ts:409`, `packages/foundation/modeling/csv/src/Csv.ts:503`, `packages/foundation/modeling/csv/src/Csv.ts:514`, `packages/foundation/modeling/csv/src/Csv.ts:497`, `packages/foundation/modeling/csv/src/internal/machine.ts:291`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
