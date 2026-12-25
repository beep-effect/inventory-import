# Take back an import

While the items an import created are unchanged, a person can take the whole import back in one step; an item changed
since is kept and named, and the take-back is recorded in the import's history.

## Sub-features

- `take-back-ready` the Result step's **Take back this import** is enabled once the import's writes are done.
- `take-back-confirm` the confirm says what it removes and keeps.
- `take-back-done` the Result step reads "Took back <file>" and the Review comes back with every decision.
- `take-back-kept` a changed item is kept and listed (driven by `take-back-kept`).

## How to get to it (user POV)

- After an import, on the Result step, press **Take back this import**.

## Driving it with the take-back journey

Preconditions:

- The skill's Launch and Doctor passed, or the journey has signed in to a preview. Keep other writers idle
  while comparing counts. The journey reads the initial inventory and uploads a copy of the messy sample with a
  unique filename and a fresh range of valid SKUs. The examples below start with zero items; a stack that kept
  earlier runs starts higher. Replace `<file>` with the exact `take-back-<uuid>.csv` name from this run.

- **Whole feature.** Run `bun run beep app journey take-back --origin <origin>`. The last line reads
  `take-back PASS  took back 155 items: the Items page lists none of them, and the Result step and Activity record the take-back`.
  It took 53 seconds on 2026-12-10.
- **Before.** `record.txt` reads `Items, before: 155 items`; `05-items-before.png` shows the Items page.
- **Confirm.** `record.txt` reads `Take back: Take back 155 items`; `06-take-back-confirm.png` shows the dialog
  "Take back this import?" with "This removes the 155 items that <file> created."
- **Result.** `record.txt` reads `Result: Took back <file> · Dana Whitfield · <when> · removed 155 items`;
  `07-took-back.png` shows it.
- **Stored, a second view.** `record.txt` reads `Items, after: 0 items` (`08-items-after.png`: "No items yet") and
  `Activity: Took back an import Dana Whitfield <file>: removed 155 items <when>` (`09-activity.png`, the
  **Events** view).

Each attempt prints a fresh `run-*` folder under `.scratch/shots/verify-import/take-back/` or the parent
chosen with `--evidence`. Use that attempt’s screenshots and records together. Retry with the same parent
directory, where the recovery receipt stays.

## Gotchas

- Retry against the same origin with the same evidence folder. Before confirming, the journey saves the starting count, draft ID
  and run ID in `pending-take-back.json`. A retry checks the origin, import ID and filename and uses the app's
  take-back endpoint for an unchanged, creation-only import. It stops if ownership or safety is uncertain.
  Keep the receipt until the retry succeeds. Use separate evidence folders for different sites and never run two
  journeys concurrently in the same folder. The first run holds `take-back.lock` until it exits. A competing
  run stops before reading the receipt. After a hard stop, verify the owner has exited before removing only
  `take-back.lock`. Preserve `pending-take-back.json` and retry with the same parent directory.
- On a populated site the Items count must rise by 155 and return to its initial value. Activity must name the
  current file even when several earlier take-backs removed the same number of items.
- On a preview the Result can arrive while items are still appearing or disappearing. The journey reloads Items
  up to 15 times, two seconds apart, to check the expected count. Recovery keeps the receipt if the saved
  starting count does not return.
- The button is disabled while the take-back is being checked; the journey waits for it (up to a minute).
- A take-back that fails leaves the heading "Imported <file>"; the journey still reads the Items page and
  Activity and names each page that disagrees, instead of stopping at the heading.

## Keeping a changed item

Run `bun run beep app journey take-back-kept` from the repository root. The command starts its own in-memory
Dev stack and closes it on success or failure. It takes no origin or preview credentials. The kept item disappears
with the stack.

Open the exact `.scratch/shots/verify-import/take-back-kept/run-<suffix>/` folder printed by the command.
Each invocation gets a new folder. A failed run can leave partial screenshots. Only a successful run writes
`record.txt`. Check the confirmation in `05-keep-confirm.png` for 154
items to take back and Kraft Pellets (`TJF-4602`) to keep. The Result in `06-kept.png` names that item.
After reloading Items, the journey checks its stored ID and the new unit cost of $12.34 in `07-stored-cost.png`.
Check `08-activity.png` and `record.txt` for 154 removed and one kept.
