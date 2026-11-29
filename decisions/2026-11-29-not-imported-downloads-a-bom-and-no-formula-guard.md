---
type: Decision
title: "the not-imported downloads get a BOM and no formula guard"
date: 2026-11-29
state: answered
---

A product decision for the two files a person downloads of rows that did not get in: "Download N not imported" on the
Result step and the review region's download. The ideal-architecture brief left it open when `@beep/csv` was built.
Asked by dialog, the recommended option first.

- Question: what do those downloads add for the spreadsheet program that opens them?
- Options: a BOM and no formula guard; a BOM and the formula guard; neither; a BOM and a guard on `=` and `@` only.
- Answer: "BOM, no formula guard". I chose; the agent recommended the same.

Why: with the mark, Excel reads accented text as written when the file is opened by double-click, and our reader strips
the mark on a second import. The guard puts an apostrophe before any cell that starts `=`, `+`, `-` or `@`, so a
quantity of -5 would download as '-5, and a row fixed in that file and imported again would arrive with the apostrophe.
Every cell stays exactly as the person's file had it; a cell that was a formula in their file is still one in the
download.

What this accepts, as the option I chose said: neither file guards formulas, as neither does today. A cell or a column
heading that starts `=`, `+`, `-` or `@` in the uploaded file is written as it was, and a spreadsheet program may
evaluate it when the download is opened. The download holds no formula the uploaded file did not hold, and it goes only
to people of the organization that uploaded it; a reviewer other than the uploader can be the one who opens it. Look at
this again if a download ever leaves the organization, or carries text that did not come from the file.

Not built: today neither file has a mark or a guard. No stored data changes. The writer both files will use is settled
in `explorations/ideal-architecture/decisions/2026-11-29-beep-csv-against-effect-encoding-csv.md`.
