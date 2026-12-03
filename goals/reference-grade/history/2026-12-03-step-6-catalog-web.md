---
type: History
title: "Step 6, catalog-web's last orDie named"
description: How the last seven Effect.orDie, in catalog-web's upload, became named defects in step 6 of reference-grade (#704), and what was seen on screen.
from: goals/reference-grade
---

# Step 6: catalog/web, 2026-12-03

Merged in #704. `catalog/web`, 7 places, all in `Upload.atoms.ts`, once schema-and-unions lane k (#596) had merged. Named at the
place, each with the kernel's `Invariant` (`Effect.catchTag("SchemaError", ...)`): the request the page sends its
own reader worker, encoded, and the six messages that worker sends back, decoded (its progress, the head, the
workbook, a chunk's rows, and the `FileMoved` and `ChunkNotLoaded` it reports). The page and the worker are one
build, so a message that does not read is our own code's. The census's one `Effect.die` this package held whose
kind the rule does not allow, `read.ts`'s `input-decode`, is named too: a browser's `File` always has a name and a
whole count of bytes, so only an empty file is refused (as the file's problem, unchanged) and anything else dies
with `Invariant`; `readSpreadsheet.test.ts` gives it a file whose size reads `NaN` and sees it die named, with
nothing read. A person meets none of these unless our code is wrong, and then reads what they read before, "Something
went wrong on our side", as `sayError` says any defect. Seen on screen, 2026-12-03, `bun run dev` on #704's branch:
"Use items_messy.csv" reached Review with "200 rows read · 20 values fixed for you", Needs a decision 24, Cannot
import 21, Ready 155; `messy.xlsx` (the reader's test fixture), chosen with Choose file, reached "Match columns"
with "Review 7 rows". Not seen: a moved file and a reader chunk that did not load, whose decodes these are, as
neither can be provoked on `bun run dev` without changing code; their tests (`UploadOwner.test.ts`,
`ReaderWorker.test.ts`) pass.
