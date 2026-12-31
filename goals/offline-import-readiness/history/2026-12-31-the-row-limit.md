---
type: History
title: An import takes 3,000 rows, and what was stored with more still opens
description: The two constants behind the row limit, where each one is read, what a refused file and an older draft say on screen, the known limits, and what the change leaves to do.
---

# An import takes 3,000 rows, and what was stored with more still opens

Written on 2026-12-31 for the sessions that finish [step 7](../PLAN.md#step-7-the-full-readings). It carries out [the decision on the limit](../../../decisions/2026-12-31-an-import-takes-3000-rows.md).

## The rule

[Staged.read.ts](../../../packages/catalog/contract/src/Staging/Staged.read.ts) holds two numbers, and a test keeps them apart.

| Constant | Value | What reads it |
| --- | --- | --- |
| `maxStagedRows` | 3,000 | What a new import may bring: the reader in the browser, online and offline, and the server when an upload begins and when it finishes |
| `maxStoredRows` | 50,000 | What was stored before: staged rows, saved decisions, results and offline drafts |

A data row is any row under the heading that holds something. A total row counts. The heading and blank rows do not. One function says the sentence of the limit, so the browser and the server cannot differ.

Items have no second limit. A row makes one item at most, so 3,000 rows make 3,000 items at most.

The server checks the finish of an upload as well. An upload begun under the old limit and finished under the new one is refused with the same sentence.

## Seen on screen

Headless Chromium with made-up files and accounts. The rows of the first table were read on the local development stack.

| Done online | Read |
| --- | --- |
| Chose a CSV of 3,001 rows | "This file is too large", ""stock-3001.csv" has 3,001 rows. Up to 3,000 can be imported at a time.", "Split it into files of up to 3,000 rows and import them one after another." Nothing was sent |
| Chose a workbook of 3,001 rows | The same, with its own name. Nothing was sent |
| Chose a CSV of 3,000 rows and pressed "Import 3,000 items" | Imported 3000, Not imported 0, Already there 0, "Imported 3000 = 3000 rows in stock-3000.csv", after 35 seconds |

The import of 3,000 rows needs a disk that keeps up. With the local database on a busy disk it had not reached its Result after 4 minutes, and the log held about 1,200 missed directory deadlines. The 35 seconds are with the database in memory. [Four items on screen](../../alchemy-domain-uptake/history/2026-12-25-four-items-on-screen.md) describes the same fault.

The rest was read on the ordinary production build with `OFFLINE_IMPORT` on. For the older draft the site was first built with the limit at 50,000, then started again on the same database with the build of this change.

| Done offline | Read |
| --- | --- |
| Under the old limit, disconnected, chose a CSV of 3,001 rows and typed 8 over 10 in Quantity on hand of row 2 | "Saved on this device · Pending actions 1" |
| Connected to the site with the new limit, reloaded and pressed "Check access online" | "Not shared. "stock-3001.csv" has 3,001 rows. Up to 3,000 can be imported at a time. Split it into files of up to 3,000 rows and import them one after another. To use another file, turn off offline access, which deletes this copy and its changes. Then import online or prepare this browser again." The table was open, with 8 in row 2 |
| Typed 9 over 8 | 9, saved on this device |
| Prepared the browser again, which stored the new offline page, and opened it. Then disconnected and reloaded | The same message, all 3,001 rows, and 9 in row 2, both times |
| Pressed "Turn off offline access" and "Remove offline work" | "This browser is not prepared for offline import." |
| Prepared again, disconnected and chose the CSV of 3,001 rows, then the workbook | ""stock-3001.csv" has 3,001 rows. Up to 3,000 can be imported at a time. Split it into files of up to 3,000 rows and import them one after another. Then choose the file again." The workbook reads the same with its name |
| Chose the CSV of 3,000 rows, still disconnected | Ready 3000, the other four 0, $75,000.00 |
| Connected | "Shared with colleagues who can see imports." and "Every choice has its answer" |

The 3,001-row files hold SKUs of five digits, so their rows read Cannot import. That does not touch the limit, which is checked first.

## Known limits

- **Online, a workbook whose fullest visible sheet has more than 3,000 rows is refused as a whole.** Its other sheets are not offered, so a smaller sheet beside it cannot be reached. The offline page offers them. The next pull request repairs this.
- **A draft of more than 3,000 rows whose upload had finished before the change, with the answer lost**, is told "Not shared" although the import exists. The server checks the file before it looks the key up. No build with offline import was offered while the limit was 50,000, and nothing is deployed, so nobody holds such a draft. To settle before deployments resume or before the limit is lowered again.
- **A refusal is final.** The browser does not send the draft again if the limit rises later.
- **The choices of a refused draft still read "Waiting to send"** under the message that says the file is not shared. They will not be sent. The words were on the page before this change, which does not touch them.
- **The page has no download of a refused draft.** The person still has the original file, sees each change they typed in "Your choices and the shared import", and has to make those changes again online.
- **`offline-measure` past 3,000 rows records the refusal.** To measure a larger file, raise `maxStagedRows` in a local build.

## The test of 50,000 rows stays

[The decision that gives the confirm test 240 seconds](../../../decisions/2026-12-01-the-50000-row-confirm-test-gets-240-s-and-a-turn-before-a-late-statement.md) is not superseded. A stored import may still hold 50,000 rows, so the test still guards what the app can meet.

## Where the packet is out of date

[SPEC.md](../SPEC.md) says "No change to the online limits" and names 50,000 rows, and so does [PLAN.md](../PLAN.md). Both can change only on a branch that changes documents alone. Until then this page and the decision hold.
