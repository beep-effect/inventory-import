---
type: Decision
title: "A workbook whose main part has another name is read, not refused as damaged"
date: 2026-12-01
state: answered
---

**Decision:** Since #493, the xlsx reader opens a workbook whose main part has another name (`xl/main.xml` in place of `xl/workbook.xml`). The reader finds that part through its root relationship and its spreadsheet content type. The app never reached the reader with such a file. `catalog/web`'s `read.ts` turned any zip whose bytes name no workbook part into `"<file>" could not be read: it looks damaged or incomplete.` That happened before it called the reader, even when the zip has content types or an .xlsx or .xlsm name. Should such a zip go to the reader now, or wait for the move of `catalog/web`?

**Answer:** Now, in its own pull request. Keep it to that one change, plus a test that a renamed workbook reaches the reader and that a plain zip is still refused with its words. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

**Why:**
- `read.ts` is the upload's reading, not the write side that Alchemy is moving.
- ui-grammar does not reach `catalog/web` (its step 12) tonight.
- A workbook another program saved with a renamed main part imports instead of being called damaged.
- A file cut short still says "damaged or incomplete", now from the reader.
- A zip that is no Office file is still refused as "a zip archive".

Rejected: wait for the move of `catalog/web`. Until then a renamed workbook keeps being called damaged.

**Where:** `packages/catalog/web/src/internal/spreadsheet/read.ts` (`archiveKind`, `otherZip`), on `main` at e11164a9 (2026-12-01).
