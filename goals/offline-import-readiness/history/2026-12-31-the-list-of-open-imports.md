---
type: History
title: The first screen lists open imports at once and counts them one by one
description: Why the list of open imports no longer reviews each file, what the first screen asks for instead, the readings before and after, what one count spends its time on, and the limits that stay.
---

# The first screen lists open imports at once and counts them one by one

Written on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings), whose readings start on this screen.

`GET /api/v1/imports/open` worked out the full review of up to five files, one after another, before the first screen could show a card. A card shows the file's name, how many rows are left to decide, who loaded it and when. Only the count needs a review.

## What it does now

- The list answers with [one line for each import](../../../packages/catalog/contract/src/Import/values/OpenImportLine.value.ts): file, person, date, rows, change number, history, and whether items of it are stored. Remove needs nothing else.
- [A queue](../../../packages/catalog/web/src/Upload/OpenCounts.atoms.ts) then asks for each import's own view, `GET /api/v1/imports/:id`, and waits for the answer before it asks for the next. Continue uses the same read.
- No count is stored. It still comes from the one review, so it cannot differ from what the review shows.
- A count is said plainly only when it answers a request sent after the import last changed. An older one is said in the past tense, with what is being done about it: "3,500 of 3,500 rows could not be imported. Not counted again yet."
- When the list is read again and names a later change than the count was made from, the import is counted once more.
- The sentence for a reader who does not see the cards is about the last count that landed. It goes when that card leaves the list or is owed a count again.
- The Remove dialog keeps the import as it was when the dialog was opened. If somebody changed the import meanwhile, the server refuses the removal, and the screen says that nothing was removed.
- A card keeps its height in every state. Its sentence has room for three lines below 768 px and two from there up.

[Row 13 of the atoms goal](../../atoms/PLAN.md) stopped each card from mounting its import's read, because the list had already worked out every view and could hand it over. The list no longer has a view to hand over, so the first screen asks for one count per card again. It asks one at a time because a count is a whole review in one worker's memory: two at once took twice as long as one, and more memory.

## Readings

One workstation, the local Workers runtime, made-up files whose rows cannot be imported. Other work ran on the machine, so readings of the same count differ by up to a half. Memory is the resident size of the process that runs the app's Worker: at the start of the reading, then the highest during it. The process keeps memory from earlier requests, so only the rise within one reading says something.

| Reading | Before | After |
| --- | --- | --- |
| List, five files of 3,500 rows | 9.8 s and 11.6 s, 13,216 bytes | 26 ms and 23 ms, 1,058 bytes |
| Memory of that list | 983 to 1,074 MiB, 1,071 to 1,083 MiB | 958 MiB, no rise |
| One count, 3,500 rows | 2.1 s, 2.1 s | 2.7 s, 3.2 s |
| One count, 10,000 rows | 6.1 s, 7.1 s | 8.2 s, 7.9 s |
| Two counts at once, 10,000 rows | 13.9 s, 12.7 s | 15.2 s, 811 to 1,016 MiB |
| One count, 50,000 rows | 34.7 s, 1,382 to 1,460 MiB | 34.7 s, 994 to 1,121 MiB |
| Two counts at once, 50,000 rows | 65.7 s, 1,216 to 1,871 MiB | 70.2 s, 943 to 1,469 MiB |

A count itself did not change, so its readings before and after differ only by the machine's load. The two readings at once are there to show what the queue avoids.

### Where one count spends its time

Timing marks were put into the code for this and taken out again.

| Part | 10,000 rows | 50,000 rows |
| --- | --- | --- |
| Three runs of the review | 5.0 s and 6.7 s | 28.9 s |
| Two reads of the file | 0.4 s and 0.4 s | 2.8 s |
| Digest of what a confirm would do | 0.2 s and 0.3 s | 1.3 s |
| Everything else | under 0.1 s | 0.1 s |

The first run finds the item codes to look up, the second makes the view, the third makes what a confirm would do. The second read of the file includes its look at the stored items. A view that ran the review once would take well under half the time. That was left out here.

## Seen on screen

Two people of one organization, each in a browser of their own, at 375 px. One opened Remove on a 3,500-row file that was not counted yet. The other left out one of its rows. The count then landed on the card behind the dialog, and the dialog kept its words. Pressing Remove was refused: "stock-3500-FQAQ.csv changed since your screen read it, so nothing was removed. Look at it again, then remove it." The card came back and was counted again.

A mixed file of 20,000 rows was read at 375 and at 520 px: "10,000 of 20,000 rows needed a decision, 3,667 could not be imported. Counted again after the upload." It takes three lines at both widths, and the card is as high as with the count alone.

## Limits that stay

- Leaving the first screen by Continue does not stop the count that is out. It runs on the server beside the review's own read. The same holds for a card that is removed while it is counted.
- An import removed in another tab stays on this screen until the list is read again.
- A page opened before this change cannot read the new list. It says that the files loaded earlier could not be listed and are safe, until it is reloaded.
- At 320 px, two five-digit numbers and "Counted again after the upload." take a fourth line, so that card is one line higher until the count lands.
- No row count is too large to be counted here. A 50,000-row file says "Counting the rows left to decide" for half a minute on this machine.
