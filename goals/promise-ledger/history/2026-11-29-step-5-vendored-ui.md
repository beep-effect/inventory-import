---
type: History
title: "Promise ledger, step 5: vendored UI"
description: "The vendored UI Promise ledger fell from 69 places to zero. Browser observations and the remaining test dependency."
from: goals/promise-ledger
---

# Step 5 · Vendored UI

The UI ledger fell from **69 places in 10 files to zero**. The grid runs clipboard work on the page runtime
from keyboard and menu events. Row creation, cell file actions, file uploads and step validation compose as
Effects. Validation failures keep the step in place and are logged at Debug. The date and range modules
provide default exports so the toolbar can hand their imports directly to React.lazy and retain lazy loading.
The existing named exports still serve direct callers. The changed places are marked "Local change".

`bun run beep laws lower` ran and found no shape-rule changes. That command does not read the Promise ledger
on this base. `bun run promises:check` identified all ten entries as obsolete. They were removed, and the check
passed with the TypeScript-backed pass reading the newly unlisted files. The UI tests passed (63 tests).

`check:changed` found one failing task, the app type check. The step 6 file
`apps/inventory/test/web/gridCallbacks.test.ts` expects the previous Promise-returning `settle` signature.
Its callback and failure assertions need to run the Effect instead. The step 5 branch leaves that file with
its owner.

## Seen on screen

- Grid gallery on port 5175. In row 1, Text, typed `step five edited` and pressed Enter. The grid read
  `r1.text string "step five edited"`. Right-click showed **Copy**, **Cut** and **Clear**. Pressed **Copy**
  and read the exact edited text from the clipboard. Focused row 2, Text, and pressed Ctrl+V. Read
  `r2.text string "step five edited"` and **1 cell pasted**. Paste was enabled locally in the development
  gallery for this check, and the gallery edit was removed.
- Upload. Opened and cancelled **Choose file**. Then chose `items_clean.csv` with the staging request held
  in the browser to make cancellation repeatable. Read **Reading**, pressed **Cancel**, then read
  **Cancelled. Nothing from items_clean.csv was saved.** The Upload step showed **Choose file** again.
- Import. With the request hold removed, pressed **Use items_clean.csv** on a fresh local database.
  The app selected Review automatically. Clicked **Match** and read **Match columns**, then clicked
  **Review** and read **All 25 ready · 25 to import** and **Stock value $6,167,374.06**. Pressed
  **Import 25 items**. The selected Result step read **Imported items_clean.csv**, **Imported 25**,
  **Not imported 0** and **Already there 0**.
- Row expansion, grid file-cell upload and deletion, the toolbar date/range filters, and custom upload
  or validation callbacks were not seen on screen.

Screenshots are in `.scratch/shots/` in the step 5 worktree. Port 5175 was stopped after the check.
