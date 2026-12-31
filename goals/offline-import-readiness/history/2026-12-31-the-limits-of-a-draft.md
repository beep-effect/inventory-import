---
type: History
title: What limits a draft in the offline page
description: Readings by the number of cells, a time limit that was wrong, a page that kept the whole draft for each edited row, and what is known to be left.
---

# What limits a draft in the offline page

Read on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings), after [the page was measured](2026-12-31-the-page-measured.md) and on the same machine. Every reading here is one run, with nothing else running beside it.

- **The number of cells decides how long a person waits.** The longest wait for one answer grew by about 7 seconds for each million cells.
- **The 30 seconds after which a tab gave up were wrong.** They refused a file within every limit that needed about 40. A tab now waits three minutes, and then says that the device did not finish in time.
- **The page kept the whole draft once for each edited row on screen.** It no longer does. With 10,000 rows it held 247 MB after ten edits, now 86.
- **A file within every limit was refused** when 500 of its rows held more than about 1.5 million characters. [That is repaired](2026-12-31-files-with-many-filled-columns.md).
- **The widest file can now be saved and edited, but not pleasantly.** 50,000 rows of 145 columns take two and a half minutes to save and over a minute for each edit, with 4.7 GB of memory.

**The size that counts is 3,000 rows.** [An import takes at most 3,000 rows](../../../decisions/2026-12-31-an-import-takes-3000-rows.md), online and offline. The orchestrator chose this, as the recommended option, when the question to Benjamin had no answer within the hour. [It was built separately](2026-12-31-the-row-limit.md), and nothing on this page changes a limit on rows or cells. To repeat a reading above it, raise `maxStagedRows` in a local build. The widest file read at that size, 180 columns with every cell filled, took 12.3 seconds to save, 5.2 for an edit and 6.9 to reopen, with a longest wait of 4.2 seconds and a peak of 1.8 GB. The readings at 50,000 rows stay as what was measured. They no longer decide what is offered.

## By the number of cells

CSV files with 15 filled columns or fewer. Seconds until the page rests again.

| Rows x columns | Cells | File | First save | One edit | Average of nine more | Reopen | Edit in a second tab (seen in the first) | Longest wait for one answer | Peak: first save, one edit, whole run |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 50,000 x 15 | 0.75 M | 3.6 MB | 24.7 | 14.0 | 14.4 | 15.7 | 14.5 (26.0) | 6.2 | 1.4, 1.7, 2.6 GB |
| 10,000 x 145 | 1.45 M | 2.0 MB | 30.6 | 13.3 | 13.3 | 14.0 | 13.4 (22.3) | 9.9 | 1.6, 2.0, 3.2 GB |
| 50,000 x 30 | 1.5 M | 4.3 MB | 39.9 | 20.8 | 21.4 | 20.1 | 20.8 (36.1) | 10.9 | 1.7, 1.8, 3.4 GB |
| 50,000 x 60 | 3.0 M | 5.8 MB | 68.3 | 32.7 | 33.3 | 31.1 | 33.4 (57.0) | 21.0 | 2.4, 2.4, 5.0 GB |
| 50,000 x 145 | 7.25 M | 10.1 MB | Refused after 134.8 | | | | | Not read | 4.1 GB |

Two cautions:

- **The columns past the eighth are empty.** A file with every cell filled is heavier for the same number of cells.
- **The last peak includes ten edits, each of which kept a draft.** These runs are from before that was repaired.

On this machine the old limit of 30 seconds would have been met at about 4.3 million cells. That is an estimate, from the line through these readings. On a machine half as fast it would be about 2 million. That is arithmetic, not a reading.

### Every cell filled

| Rows x columns | Cells | File | First save | One edit | Nine more | Reopen | Second tab opens | Edit in the second tab (seen in the first) | Longest wait | Peak |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 3,000 x 180 | 0.54 M | 2,770,153 bytes | 12.3 | 5.2 | 45.1 | 6.9 | 5.1 | 5.5 (8.7) | 4.2 | 1.8 GB |

**Why 180 columns and not 200.** When this was read, the file with 200 was refused. The CSV of 3,070,353 bytes was refused after 4 seconds with "has cells too long to store", and the workbook of 3,350,345 bytes at once, over the 3 MB for a workbook. The reader cut a table into pieces of 500 rows, and a piece may hold 1,500,000 characters. At 200 filled columns 500 rows come to about 1.6 million, by arithmetic. No single cell is too long, so the words were wrong too. The reader now [cuts by size as well](2026-12-31-files-with-many-filled-columns.md). 200 columns were not read again with the measuring command.

## The time limit that was wrong

A tab gave up on an answer of the worker after 30 seconds. The 30 seconds of the plan is the figure this step was asked to measure against. It is nobody's target. The readings showed that the limit was wrong.

For 50,000 rows of 145 columns the worker needed about 40 seconds, and the page gave up before. The page then said "Your saved work could not be opened", although the draft could be there: in one run it opened after a reload. A second limit was in the way too. The worker asks the page, before it stores, whether the person may still do so, and waited 10 seconds for the answer, while the page was busy for 8 to 10 seconds reading 92 MB.

| Limit | Before | Now |
| --- | --- | --- |
| [One answer of the worker](../../../apps/inventory/src/web/Offline/Owner.browser.ts) | 30 seconds | 3 minutes |
| [The worker's question to the page](../../../packages/catalog/local/src/internal/askPage.ts) | 10 seconds | 1 minute |

A tab that waited in vain says "This device did not finish in time. Retry to see what is saved here." A first save says the same, because the save may still land. The record keeps the file, and the page stays locked with Retry, which opens what was saved. So the sign-out counts the file, and the person's choice to share it is kept. The question is asked once and not repeated, for a repeated save would only add to the wait. A save that left no draft is sent once more, but only while this browser still names that file. Another tab may have let it go during the wait.

An edit in the open workspace is another case. There the page reads the draft again after the wait. Where the edit is not in it, the page says "Not saved. Your last change is still in this tab." beside "Retry save" and "Reopen last save".

### The widest file with the new limits

50,000 rows of 145 columns, 10,059,327 bytes, before the memory repair:

| Phase | Seconds | Longest wait | Peak |
| --- | --- | --- | --- |
| First save | 157.8, of which 72.7 reading the file | 52.3 | 4.5 GB |
| First edit | 73.6 | 40.8 | 4.4 GB |
| Opened in two new browsers | 81.6 and 75.2 | Not read | 2.4 GB |

Two more edits were saved. At the fourth the page crashed ("Target crashed"). Whether the fourth edit was in the draft that opened afterwards was not checked.

With the memory repair the page survived all five edits that were tried. The first save took 154.0 seconds (longest wait 49.6, peak 4.2 GB), the first edit 68.0 (35.8, 4.4 GB), and four more 279.2 together, about 70 each (36.8, 4.7 GB). So the drafts that the page kept are the likely cause of the crash. It is one run each way, and the browser gave no reason.

Meanwhile the screen says "Checking offline access…", then shows the rows, then "Saving on this device…". There is no progress and no Cancel.

### What a longer wait opens up

Followed in the code, not seen in a run:

- A second press or a second file is ignored while the page is busy.
- Closing the tab asks first while the page saves, but not while it opens a draft.
- When the network returns during a save, the page checks access again and ends its own worker. The press is kept for a retry, which compares revisions first. A first save starts again from the kept file.
- A sign-out in another tab locks the page and ends its worker.
- The access check goes on every half second.

**A known limit.** While a page resumes, a connection that gets no answer cannot be closed for up to three minutes. A sign-out in another tab does not wait that long: it [gives up on the database's lock after four seconds](../../../apps/inventory/src/web/Offline/Cleanup.browser.ts). The files stay locked and marked for removal, and a later cleanup removes them. This was read in the code, not seen in a run.

**Another known limit.** A question to the page that ran out of time looks like a refusal. To tell them apart, the driver's error and the worker's message would each need a new word, which a tab of an older build could not read. With a minute to answer it should be rare.

## Memory: a draft kept for each edited row

With collection forced before each reading, one CSV of 10,000 rows and 15 columns:

| | After the first save | After one edit | After ten | 20 seconds later |
| --- | --- | --- | --- | --- |
| Page, before | 42 MB | 64 MB | 247 MB | 247 MB |
| Page, after | 42 MB | 64 MB | 86 MB | 86 MB |
| Worker, before and after | 33 MB | 26 MB | 27 MB | 27 MB |

A cell gets a new input when its saved value changes. That input keeps the functions of its first drawing for as long as it is on the page, and one of them was made inside [the component that has the draft](../../../apps/inventory/src/web/Offline/LocalDraft.component.tsx). So each edited row kept a whole draft. By the code, that is up to 25 drafts on a page of the default size and 100 on the largest. Turning pages was not tried. The functions are now made outside the component and keep only the draft's id and revision.

In a snapshot of the page's memory after ten edits of 1,000 rows, 12 drafts were alive before and 3 after: the one on screen, the one React keeps from the drawing before, and one more behind a button's function.

No test guards this, for a test in Node has no page that keeps an input. To repeat the reading: open a review of 10,000 rows in Chromium, in a build with a higher `maxStagedRows`, change the quantity in ten rows of one page, and take a heap snapshot in the developer tools, which collects first. Its size is the figure above, and the drafts are the objects with `source`, `revision`, `pending` and `redo`. Here a changed copy of the measuring command did the same for the file of `bun run beep app offline-measure file --rows 10000 --columns 15`, and for 1,000 rows. That copy is not in the repository.

## An edit beside many copied items

| File | | Compare | One edit | Nine more | Peak |
| --- | --- | --- | --- | --- | --- |
| 5,000 rows beside 2,000 items | Before | 1.5 | 2.9 | 25.8 | 1.1 GB |
| | After | 1.5 | 2.3 | 20.0 | 1.1 GB |
| 50,000 rows beside 20,000 items | Before | 14.7 | 20.0 | 192.0 | 3.3 GB |
| | After | 14.8 | 19.7 | 193.5 | 3.3 GB |

Each edit was reviewed twice, once to know which SKUs to ask the copy for and once to draw. Now [both use one review](../../../packages/catalog/web/src/Review/OfflineComparison.rules.ts). At 5,000 rows a count in the page showed two reviews for an edit before and one after.

There is no gain at 50,000 rows beside 20,000 items. A count with the change in place shows why: there an edit is drawn first, in one review of about 12 seconds, and the question comes after and finds that review. By the code it would have found it before the change as well. At 5,000 rows the question comes first. Why the order differs was not looked into.

## Signing out with a large draft

| Draft | What the person was told | Afterwards |
| --- | --- | --- |
| 10,000 rows with ten edits | "1 file not uploaded, 10 decisions not saved." | The private database and its reserve are gone |
| 50,000 rows of 145 columns, with the old limits | "1 file not uploaded." | The same, and the page says "This browser is not prepared…" |

The first save of the second one had ended in "Your saved work could not be opened". After a reload the draft did open, and only then was the person signed out. So a draft that cannot be opened at that moment was not seen to be cleared. By the code it is, because [signing out](../../../apps/inventory/src/web/Offline/Cleanup.browser.ts) never opens the draft.

## A full disk

One refused file now takes back [the whole copy](../../../packages/drivers/pglite/src/internal/savedFiles.ts). In a stand-in for the browser's storage, a save that was reported as refused came back after a reload, for the files stored before the refused one stayed. The browser throws when the same copy goes on to remove a file, and that is now heard as well. Whether a browser ever refuses a single file that way was not verified.

## Known limit: a draft that will not open

There is no "Remove this file from this device". When a draft will not open, a person can press Retry, or sign out and prepare the browser again. Signing out also removes every other file this account has here.

Two ways to build it:

- **Offer what exists.** `disable` in the cleanup removes one membership's private data, but the page calls it only from an open workspace. It would need a place on the locked screen and a warning. It also ends the preparation, so the person must be online to prepare again.
- **A smaller function** that removes the database and the kept file and leaves the preparation. The person could choose another file at once, also offline. It needs a cleanup of its own that survives a closed tab, as the present one does.

In both, choices that were not sent are lost, and an import that was already shared stays online. The warning has to say so.
