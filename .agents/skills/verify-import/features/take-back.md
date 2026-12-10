# Take back an import

While the items an import created are unchanged, a person can take the whole import back in one step; an item changed
since is kept and named, and the take-back is recorded in the import's history.

## Sub-features

- `take-back-ready` the Result step's **Take back this import** is enabled once the import's writes are done.
- `take-back-confirm` the confirm says what it removes and keeps.
- `take-back-done` the Result step reads "Took back items_messy.csv" and the Review comes back with every decision.
- `take-back-kept` a changed item is kept and listed (not driven by the journey).

## How to get to it (user POV)

- After an import, on the Result step, press **Take back this import**.

## Driving it with the take-back journey

Preconditions:

- The skill's Launch and Doctor passed on a fresh stack; nothing was imported on it. The journey imports the sample
  itself, as `import-sample` does, so do not run `import-sample` first.

- **Whole feature.** Run `bun run beep app journey take-back --origin <origin>`. The last line reads
  `take-back PASS  took back 155 items: the Items page lists none of them, and the Result step and Activity record the take-back`.
  It took 53 seconds on 2026-12-10.
- **Before.** `record.txt` reads `Items, before: 155 items`; `05-items-before.png` shows the Items page.
- **Confirm.** `record.txt` reads `Take back: Take back 155 items`; `06-take-back-confirm.png` shows the dialog
  "Take back this import?" with "This removes the 155 items that items_messy.csv created."
- **Result.** `record.txt` reads `Result: Took back items_messy.csv · Dana Whitfield · <when> · removed 155 items`;
  `07-took-back.png` shows it.
- **Stored, a second view.** `record.txt` reads `Items, after: 0 items` (`08-items-after.png`: "No items yet") and
  `Activity: Took back an import Dana Whitfield items_messy.csv: removed 155 items <when>` (`09-activity.png`, the
  **Events** view).

Evidence goes to `.scratch/shots/verify-import/take-back/` unless `--evidence` names another folder.

## Gotchas

- Run it once per stack, on a fresh one: it imports the sample first and stops when the Review counts nothing Ready.
- The button is disabled while the take-back is being checked; the journey waits for it (up to a minute).
- A take-back that fails leaves the heading "Imported items_messy.csv"; the journey still reads the Items page and
  Activity and names each page that disagrees, instead of stopping at the heading.
- The kept-item case (`take-back-kept`) needs an item edited between the import and the take-back; it is driven by
  hand (the `item-editor` journey edits an item on its own stack).
