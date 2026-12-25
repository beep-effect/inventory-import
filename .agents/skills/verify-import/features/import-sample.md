# Import the sample file

A person on the first screen imports the sample file without hunting for one, sees what will happen to each row, says
how many items to import, and reads on the Result step what was imported and what was left out, in counts that add up
to the rows in the file.

## Sub-features

- `sample-use` loads `items_messy.csv` from the first screen through the same path as a chosen file.
- `review-counts` shows each row's outcome (Ready, Needs a decision, Cannot import, Left out, Already there) and All.
- `confirm-says` names what Confirm will do ("Import 155 items") before anything is written.
- `result-counts` shows Not imported, Imported, Updated, Already there and All, read back from what was stored.
- `result-adds-up` the Result step's counts add up to the rows read from the file.

## How to get to it (user POV)

- Open the app; the Import page is the first screen. Under **Sample files**, press **Use items_messy.csv**.
- Or choose a file with **Choose file** with `--repeatable`.

## Driving it with the import-sample journey

Preconditions:

- For a fresh database run `import-series`, below: it makes these checks first, on its own stack. To drive a stack you
  keep, the skill's Launch and Doctor passed and the sample was never imported on it.

- **Whole feature.** Run `bun run beep app journey import-sample --origin <origin>`. The last line reads
  `import-sample PASS  confirmed 155, the Result step agrees, and its counts add up to the 200 rows read`.
- **Review.** `record.txt` reads `Review, Show: Needs a decision 24 · Cannot import 21 · Ready 155 · All 200`, and
  `02-review.png` shows the same.
- **Confirm.** `record.txt` reads `Confirm: Import 155 items`; `03-confirm.png` shows the dialog "Import 155 items?".
- **Result.** `record.txt` reads `Result, Rows to show: Not imported 45 · Imported 155 · Already there 0 · All 200`;
  `04-result.png` shows the heading "Imported items_messy.csv".
- **Stored, a second view.** Open `<origin>/items` and check that the count line starts `155 items`. Use T3’s `preview_*` tools for main-agent checks and isolated headless Playwright for the `qa` agent. See [The browser for QA](../../../../docs/kit.md#the-browser-for-qa).

## Gotchas

- Run it once per stack: a second run finds Already there 155 and stops with a sentence that says so. After that, add
  `--repeatable`.
- The numbers above are the messy sample's on 2026-12-09. When the sample or a rule changes them, the journey still
  judges by agreement between the steps, not by these numbers; update this file.

## Repeat on a populated preview

Run `bun run beep app journey import-sample --origin <preview-origin> --preview --repeatable` with the preview
credentials. Keep other writers idle. Each run uploads a uniquely named CSV with fresh SKUs and leaves 155 new
items in inventory. The journey compares the Items count before and after and saves both screenshots alongside
the file and verdict. A subsequent run starts from that new count. Use the default journey on a fresh site to
exercise the built-in sample button, or use `journey take-back` when the inventory must return to its starting count.

## Check repeated imports on a disposable site

Run `bun run beep app journey import-series` with Chromium available. It launches its own empty Dev stack,
imports the built-in sample, uploads two fresh copies, and takes back a fourth import. A separate browser
checks the inventory count and reloads the original TJF-4602 to compare its stored identity. The final
465 items disappear when the stack exits. Open the printed evidence folder to inspect each attempt.
