---
type: History
title: The first offline readings
description: Three runs of six file sizes through the reader, the database worker and the review in Chromium, and what a full disk does to a save.
---

# The first offline readings

Read on 2026-12-29 with the measuring command at commit `9c0451a9512bc4d13e63636cd93fd7b15c5c7222`. A 50,000-row file was read, saved, reviewed and reopened in every quiet run. Its first save took 15 to 26 seconds. A tab gives up after 30, but the two times do not cover the same work ([below](#time)). In one run beside another session's heavy job the save did not finish in time and was refused.

When the disk is full, deleting the copied inventory does not free room for a save. No limit is set or proposed here.

## Conditions

- Chromium 161.0.8219.4, headless, with a new profile on disk for each run.
- Linux 7.0.0-56-generic x64, a virtual machine with 10 processors and 50.5 GB of memory, shared with other sessions.
- One run at a time, the three of a size back to back. In every run in the tables, programs waited for memory less than 0.01% of the time, and pressure read 0 just before and just after. Between 36 and 43 GiB was available before and after.
- The one-minute load before a run was between 0.2 and 7.2, except for the workbook of 5,000 rows, where it was 20. Its times may be too long.
- The records come from Linux's process list, so memory can be compared with other Linux runs only.

## Commands

```sh
bun run beep app offline-measure sample
bun run beep app offline-measure file --rows 5000
bun run beep app offline-measure file --rows 50000
bun run beep app offline-measure file --rows 50000 --full
bun run beep app offline-measure file --rows 5000 --workbook
bun run beep app offline-measure file --rows 5000 --full --workbook
bun run beep app offline-measure space
```

Each prints one record as JSON. All runs of a file gave records of the same shape.

## Time

Seconds, for runs 1, 2 and 3.

| File | Size in bytes | Reading | Staging | First review | One saved edit | Nine more edits | Reopening |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CSV, the 25-row sample | 8,778 | 0.2, 0.2, 0.2 | 0.6, 0.6, 0.8 | 0.1, 0.1, 0.1 | 0.8, 0.8, 0.8 | 6.8, 6.6, 10.0 | 2.4, 2.4, 2.9 |
| CSV, 5,000 rows | 315,775 | 1.0, 1.0, 1.0 | 2.5, 2.4, 2.2 | 1.2, 1.5, 1.2 | 1.6, 1.7, 1.2 | 15.6, 15.2, 10.8 | 4.1, 3.6, 2.8 |
| CSV, 50,000 rows | 3,208,065 | 5.1, 5.1, 5.1 | 15.9, 20.4, 15.0 | 11.6, 10.0, 7.7 | 6.3, 6.2, 4.7 | 50.2, 61.5, 44.1 | 6.1, 6.4, 6.3 |
| CSV, 50,000 long rows | 10,458,077 | 5.3, 6.4, 5.2 | 22.6, 26.1, 19.6 | 9.8, 11.6, 7.7 | 5.6, 9.0, 5.4 | 50.1, 71.6, 50.7 | 7.3, 6.5, 6.0 |
| Workbook, 5,000 rows | 192,963 | 2.4, 2.3, 2.6 | | 2.0, 1.5, 1.5 | | | |
| Workbook, 5,000 long rows | 3,125,403 | 2.1, 1.8, 1.8 | | 0.9, 0.9, 0.8 | | | |

- Staging runs from the page's request to the committed answer. It includes the permission checks before and after, the storage estimate and the encoding of the whole source ([Owner.browser.ts](../../../apps/inventory/src/web/Offline/Owner.browser.ts)). The 30-second limit starts only when the encoded request is sent and ends with the worker's answer, so the room left under it is larger than these times suggest. How much larger was not measured. Choosing a file also reads it again and keeps a copy of it. All of that took 22 to 34 seconds for the two files of 50,000 rows.
- One saved edit ends with the committed answer in the page. In the app a review of the whole file follows it, and that time is not included.
- Reopening is a new browser on the same profile, from the permission check to the draft in the page. The review after it is not included.
- The long rows bring the CSV just under the reader's 10 MiB and the workbook just under its 3 MiB.
- A workbook stops after the review, because the local package cannot save one yet.
- The readings at `9c0451a` read the CSV with `readLocalCsv` and the workbook with a copy of the reader's starter in the measuring page. The page now reads both with [`readLocalFile`](../../../packages/catalog/web/src/Reading/LocalFile.rules.ts), around the same worker. The readings were not repeated.

## Peak memory

Megabytes (1,000,000 bytes) of the largest renderer process, its workers included, for runs 1, 2 and 3. The mark is reset before each phase but starts from what the process then holds, so a phase carries what earlier ones left.

| File | Reading | Choosing and staging | First review | One saved edit | Nine more edits | Reopening |
| --- | --- | --- | --- | --- | --- | --- |
| CSV, the 25-row sample | 157, 157, 158 | 572, 586, 935 | 540, 554, 902 | 579, 594, 941 | 629, 614, 907 | 534, 553, 536 |
| CSV, 5,000 rows | 224, 226, 225 | 909, 912, 834 | 669, 670, 670 | 709, 711, 707 | 772, 767, 775 | 524, 543, 520 |
| CSV, 50,000 rows | 450, 420, 421 | 1,216, 1,074, 1,077 | 1,149, 1,123, 1,140 | 1,050, 1,202, 1,239 | 1,391, 1,456, 1,381 | 846, 846, 844 |
| CSV, 50,000 long rows | 498, 501, 500 | 1,142, 1,259, 1,314 | 1,205, 1,366, 1,394 | 1,531, 1,401, 1,395 | 1,707, 1,493, 1,650 | 922, 922, 954 |
| Workbook, 5,000 rows | 239, 240, 241 | | 246, 243, 241 | | | |
| Workbook, 5,000 long rows | 289, 290, 289 | | 266, 270, 269 | | | |

## Stored bytes

Megabytes, the browser's own estimate for the origin, the kept file included, for runs 1, 2 and 3.

| File | After staging | After ten edits | After reopening |
| --- | --- | --- | --- |
| CSV, the 25-row sample | 10.60, 10.59, 10.59 | 10.71, 10.70, 10.70 | 10.46, 13.54, 10.45 |
| CSV, 5,000 rows | 11.21, 11.20, 11.22 | 11.32, 11.32, 11.33 | 13.99, 13.99, 10.90 |
| CSV, 50,000 rows | 18.25, 18.23, 18.23 | 18.36, 18.35, 18.34 | 14.65, 17.46, 17.46 |
| CSV, 50,000 long rows | 28.08, 28.09, 28.08 | 28.19, 28.20, 28.20 | 42.00, 42.01, 44.69 |

Reopening the longest file raised the estimate by about 14 to 16 MB. Why was not looked into.

## Runs left out of the tables

Another session's heavy job started during the first set of the long CSV. These runs were repeated once the machine was quiet, and the tables hold the repeats.

| Run | Time programs waited for memory | Load before | Result |
| --- | --- | --- | --- |
| Long CSV, 1 | 0% | 5.0 | Every phase done, staging 21.4 s |
| Long CSV, 2 | 0.6% | 4.6 | Every phase done, staging 28.0 s, nine more edits 91.6 s |
| Long CSV, 3 | 1.0% | 17.4 | Choosing refused with `Busy` after 43.8 s, so nothing followed |
| Long workbook, 1 to 3 | 1.3%, 5.0%, 10.2% | 19 to 44 | Both phases done, reading 3.1 to 4.2 s |
| Full disk, 1 to 3 | 0.8%, 1.9%, 0% | 25 to 43 | The same outcomes as below |

The page gives up on a request after 30 seconds and says `Busy`. The record does not time the save alone when it is refused, but 43.8 seconds is a reading and a wait of that length. Whether that draft was stored afterwards was not read.

## What a full disk does to a save

`offline-measure space` stores the 25-row sample's draft beside a copied inventory of 20,000 items, then lowers Chromium's limit for the origin and waits 35 seconds, because Chromium goes on using the room it last worked out. Three runs gave the same outcomes. The sizes are from run 1.

| Tried | Limit | Stored before and after | What came back |
| --- | --- | --- | --- |
| Save an edit with room | None | 14.56 to 14.63 MB | Saved as revision 1 |
| Save an edit | 15.15 MB | 14.64 to 14.64 MB | `Save` refused. The worker's transaction aborted with `QuotaExceededError` |
| Read the draft | 15.15 MB | 14.64 to 14.64 MB | `Save` refused, the same abort |
| Have the worker drop the copy, then ask for a comparison | 15.15 MB | 14.64 to 14.64 MB | `Busy` refused, the same abort |
| Save the edit again | 15.15 MB | 14.64 to 14.64 MB | `Save` refused, the same abort |
| Read the draft with a higher limit | 15.68 and 16.73 MB | 14.64 to 14.64 MB | `Save` refused, the same abort |
| Read the draft with a higher limit | 18.82 MB | 14.64 to 14.64 MB | Read, still revision 1 |
| Have the worker drop the copy | None | 14.64 to 15.28 MB | Dropped, 0 items left |
| Save an edit | 15.15 MB | 15.28 to 15.28 MB | `Save` refused by the page before it asked the worker, since more was stored than allowed |
| Read the draft in a new browser | None | 22.25 MB after | Read, still revision 1 |

What this says for step 4:

- **A failed write looks like any other failed save.** The browser's reason is `QuotaExceededError`, but the page gets only `Save`. Telling a full disk from another failure needs the reason passed on at each place that drops it:
  - [Database.service.ts](../../../packages/drivers/pglite/src/Database.service.ts) turns every failed transaction into `Transaction`.
  - [draftStore.ts](../../../packages/catalog/local/src/internal/draftStore.ts), lines 27 and 28, and [inventoryReplica.ts](../../../packages/catalog/local/src/internal/inventoryReplica.ts), lines 68 and 69, do the same to every failed query.
  - [owner.ts](../../../packages/catalog/local/src/internal/owner.ts), lines 96 to 98, answers any cause with `Failed`.
  - [Owner.browser.ts](../../../apps/inventory/src/web/Offline/Owner.browser.ts) turns that answer into `Save` (line 245) or, for a comparison, `Busy` (line 255).
- **After it, the database answers nothing until there is room.** Reading the draft failed too. Reading worked again with about 4 MB free, and not with 2 MB.
- **The refused edit did not come back in these runs, but the code allows it to.** With room again, and in a new browser, the draft was at the last saved revision. The runs do not show which statement failed, so this is no rule.
  - PGlite runs a statement in memory and then copies its changed files to IndexedDB (`syncToFs`). A failed copy does not undo the statement, and after the next one PGlite again copies every file that differs. Effect's client sends `BEGIN` and `COMMIT` as ordinary statements, and `PgliteClient.ts` passes no `onCommitFailure`.
  - If the edit's own `COMMIT` is the first write to meet the full disk, the edit is committed in memory while the page says it was not saved. The next statement that finds room stores it. The draft is then one revision further, and trying the edit again at the old revision is refused as out of date (`draftStore.ts`, line 171).
  - These runs waited 35 seconds after lowering the limit with the feed live. The feed answers every 20 seconds and the worker then writes its place in the feed. That write probably failed first, and the edit then stopped at `BEGIN`. This was read in the code and not seen in a run.
- **Dropping the copy did not free room.** While the disk was full the copy could not be dropped. With room, dropping 20,000 items raised the stored bytes by 0.6 MB. The next save at the first limit was refused.

So releasing the copied inventory with today's delete and saving once more does not rescue a save. Whether another way of dropping it does is for step 4 to try: a smaller file, a table emptied with `TRUNCATE`, or the copy in a database of its own.

## Not measured

- Tabs, the time between tabs, an upgrade, and a copied inventory beside a large file. They belong to step 7.
- Drawing. The measuring page has no screen, so what a person waits for is longer.
- Any other browser, system or machine, and a disk that is really full rather than a lowered limit.
