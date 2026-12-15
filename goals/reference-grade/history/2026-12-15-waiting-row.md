---
type: History
title: "Import focuses the row waiting for a decision"
description: "Two reviewers chose different dates for row 135. Import moved focus to the conflict and opened no confirmation dialog."
---

# Import focuses the row waiting for a decision

[Hosted Chrome run](https://github.com/beep-effect/inventory-import/actions/runs/49575484805/job/152652223711)
on application commit `12cb94c9b5e09f565e4265cbeca0e72472c01a42` settles Step 9, finding 12.
The [temporary harness](https://github.com/beep-effect/inventory-import/commit/995cf5d65c3f2a940735b019791f5cbc2769f1b8)
ran against a fresh local stack on the runner. It buffered three live updates to Marcus's browser
while both reviewers saved through the app. Two earlier attempts to delay HTTP requests
([first](https://github.com/beep-effect/inventory-import/actions/runs/49573964796),
[second](https://github.com/beep-effect/inventory-import/actions/runs/49574397014))
stopped at `Route is already handled!` and supplied no verdict.

1. Open the two-reviewer variant of the messy sample. Of 200 rows, 155 were ready, 24 needed
   a decision and 21 could not import. Dana accepted “Use finished-goods for the 2 ticked”.
   The ready count rose to 156.
2. For Rubber Storage Bin on row 135, Dana saved April 6, 2024. Marcus still saw both choices
   and chose June 4, 2024. Release the buffered updates.
3. Marcus saw “1 row waits for you” with “Use mine” and “Keep theirs”. Press “Import 157, skip 43”.

Playwright found the visible waiting group at `[data-review-waiting]:focus`, counted zero
confirmation dialogs and recorded no page errors. The check ended before either reviewer
resolved the conflict. It covers the destination of the Import action while a row waits.
