---
type: History
title: The offline page measured, and what was mended first
description: One run of each kind of file through the real page before and after four mends, the file that is still refused, and what has to change before the longest files are pleasant to work with.
---

# The offline page measured, and what was mended first

Read on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings). The measuring command now drives the offline page as a person does, where the [first readings](2026-12-29-first-readings.md) used a page of their own.

- **One file within every limit cannot be saved.** A CSV of 50,000 rows and 145 mostly empty columns, 10,059,327 bytes, is refused after more than two minutes. The number of cells decides, and no limit counts them.
- **Every other file can be chosen, saved, edited, reopened and used from a second tab.** With 50,000 rows an edit takes 12 to 26 seconds until the page rests again. The 26 is an average of nine edits beside 20,000 copied items. With 10,000 rows it takes 5, with 5,000 rows 2.5.
- **No save that succeeded came near the 30 seconds** after which a tab gave up. The longest wait for one answer was 5.9 seconds. For the longest CSV it was 5.5, and 16.9 before the mends. The wait of the refused file was not read here.

[A second page](2026-12-31-the-limits-of-a-draft.md) has what was read and mended after this one: the refused file, the time limit that was wrong, memory, and quiet readings beside 20,000 items.

These are single runs. The three runs a size that the step asks for are not taken: the row limit goes to Benjamin for the online and the offline import together, and the final table is taken at the limit he chooses.

## Conditions

- Chromium 161.0.8219.4, headless, with a new profile on disk for each run.
- Linux 7.0.0-56-generic x64, a virtual machine with 10 processors and 50.5 GB of memory.
- The mends are the four commits before `b85eaf8b5a`, which adds the command. They were read on top of `84c7811db7`, before the last tidying of the command, so the records name another commit and say `changed`. The readings before the mends are of `84c7811db7` with an earlier state of the command.
- Runs marked * shared the machine with tests or the repository's checks. Their times may be too long.
- Any other browser, system or machine is not measured. WebKit is not installed here.

```sh
bun run beep app offline-measure sample
bun run beep app offline-measure sample --rows 5000
bun run beep app offline-measure sample --rows 10000
bun run beep app offline-measure sample --items 20000
bun run beep app offline-measure file --rows 5000
bun run beep app offline-measure file --rows 50000
bun run beep app offline-measure file --rows 50000 --full --upgrade
bun run beep app offline-measure file --rows 50000 --items 20000
bun run beep app offline-measure file --rows 5000 --full --workbook
bun run beep app offline-measure file --rows 50000 --workbook
bun run beep app offline-measure file --rows 50000 --columns 145
bun run beep app offline-measure space
```

## After the mends

Seconds from the press until the page says that it saved and shows the table. The rows of the sample are repeated, each with a SKU of its own, and keep its 15 columns. The other files have 8 or 9.

| File | Bytes | Choose | First edit | Nine more edits | Reopen | Second tab opens | Edit in the second tab | Seen in the first tab |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The sample, 25 rows * | 8,778 | 0.5 | 0.3 | 2.3 | 2.3 | 0.6 | 0.3 | 0.5 |
| The sample's rows, 5,000 | 1,724,755 | 4.7 | 2.5 | 22.5 | 4.5 | 2.9 | 2.8 | 5.1 |
| The sample's rows, 10,000 | 3,449,355 | 8.0 | 4.8 | 43.7 | 7.2 | 5.5 | 4.9 | 9.0 |
| CSV, 5,000 rows | 315,775 | 2.5 | 1.4 | 11.4 | 3.8 | 1.7 | 1.5 | 2.6 |
| CSV, 50,000 rows | 3,208,065 | 17.9 | 11.8 | 101.8 | 13.0 | 11.3 | 11.5 | 22.0 |
| CSV, 50,000 long rows * | 10,458,077 | 23.7 | 14.1 | 114.9 | 14.0 | 12.2 | 12.8 | 23.2 |
| Workbook, 5,000 long rows * | 3,125,403 | 4.7 | 2.4 | 16.3 | 4.3 | 2.5 | 2.0 | 3.5 |
| Workbook, 50,000 rows | 1,949,338 | 22.1 | 11.8 | 104.1 | 13.1 | 11.4 | 11.6 | 22.5 |
| The sample beside 20,000 items * | 8,778 | 3.0 | 0.3 | 2.5 | 3.0 | 0.7 | 0.4 | 0.6 |
| CSV, 50,000 rows beside 20,000 items * | 3,208,065 | 25.2 | 19.1 | 232.2 | 20.7 | 19.7 | 24.4 | 43.0 |
| CSV, 50,000 rows of 145 columns | 10,059,327 | Refused after 134.8 | | | | | | |

| File | Longest wait for one answer, of the 30 s allowed | Longest drawing after an answer | Largest peak of memory | Most stored |
| --- | --- | --- | --- | --- |
| The sample, 25 rows * | 0.3 s | 0.2 s | 753 MB | 69.0 MB |
| The sample's rows, 5,000 | 0.9 s | 2.2 s | 1,083 MB | 71.2 MB |
| The sample's rows, 10,000 | 1.7 s | 4.4 s | 1,406 MB | 72.4 MB |
| CSV, 5,000 rows | 0.6 s | 1.3 s | 954 MB | 70.5 MB |
| CSV, 50,000 rows | 4.3 s | 9.1 s | 2,386 MB | 74.8 MB |
| CSV, 50,000 long rows * | 5.5 s | 11.5 s | 2,587 MB | 104.9 MB |
| Workbook, 5,000 long rows * | 1.0 s | 1.7 s | 1,113 MB | 89.5 MB |
| Workbook, 50,000 rows | 4.0 s | 9.3 s | 2,130 MB | 73.5 MB |
| The sample beside 20,000 items * | 1.6 s | 0.2 s | 1,032 MB | 73.6 MB |
| CSV, 50,000 rows beside 20,000 items * | 5.9 s | 29.7 s | 2,679 MB | 74.8 MB |
| CSV, 50,000 rows of 145 columns | Not read | Not read | 4,067 MB | 81.0 MB |

- **Drawing** is the time from the worker's answer to the table on screen. Most of it is the review of the whole file, on the page's own thread, so the page does not answer meanwhile.
- **Stored** includes the files of the app itself, which the first readings did not have. The sample alone comes to about 69 MB.
- **A file from another tab.** Choosing in the second tab took no longer than in the first (8.0 seconds for 10,000 rows, 20.6 for the longest CSV). The first tab showed the draft after 12.6 and 31.5 seconds.
- **The copied inventory.** Its first answer arrived 10.8 seconds after the sample was on screen and 15.7 after the 50,000 rows.
- **After an upgrade** from the version before, the longest CSV opened in 14.2 seconds. An ordinary opening took 14.0.
- **The tabs were measured without a network.** With one, a second tab checks access again and takes over, by design, and the first is closed to the person.

## What was mended

| Mend | Why it cost time |
| --- | --- |
| [The database copies its files once a transaction](../../../packages/drivers/pglite/src/internal/savedFiles.ts), at its commit | It copied after every statement. The save still answers only when that copy is stored |
| [A change keeps the file it has just read or stored](../../../packages/catalog/local/src/internal/privateRows.ts) | It read every row back a second time, though a file's rows never change |
| [One review for a revision and an answer of the copy](../../../packages/catalog/web/src/Review/OfflineComparison.rules.ts) | Each drawing worked the whole review out again, and so did the question to the copied inventory. The review is kept for the draft as it was read: a draft read again, after a reconnect, a takeover or a press about sharing, is reviewed again |
| [A tab reads each reply of the worker once](../../../apps/inventory/src/web/Offline/Owner.browser.ts) | Each listener of the channel decoded the whole draft for itself |

One run before and one after, all four together, in seconds:

| Phase | The sample | CSV, 50,000 long rows |
| --- | --- | --- |
| Choose | 1.1 to 0.5 | 33.9 to 23.7 |
| Longest wait for an answer while choosing | 0.6 to 0.2 | 16.9 to 5.5 |
| First edit | 0.9 to 0.3 | 22.5 to 14.1 |
| Nine more edits | 7.5 to 2.3 | 255.5 to 114.9 |
| Reopen | 2.7 to 2.3 | 15.4 to 14.0 |
| Edit in the second tab | 0.9 to 0.3 | Not at rest within 3 minutes, to 12.8 |
| Seen in the first tab | 1.3 to 0.5 | Not reached, to 23.2 |

Peak memory did not fall: 2,286 MB before and 2,587 MB after, for the longest CSV.

`offline-measure space`, with 20,000 copied items, ended as it should with the first mend in place. The full disk was met once, the reserve was given up and the edit was saved. With the reserve gone the next edit was refused, the draft could still be read, also after a reload, and the edit was saved once there was room.

## The file that is refused

The page says "Your saved work could not be opened. It was not changed. Retry." That is misleading for a first save. Whether anything was stored was not read.

The file holds 7.25 million cells, most of them empty. Each check of the draft against its schema takes 4 to 7 seconds at that size, the draft is 92 MB as JSON, and one save makes about 15 such passes, in the worker and in each tab. The same file was refused before the mends, after 154 seconds.

## What is left to change

Each of these is larger than a mend of this step.

1. **Leave the file out of the replies.** A tab needs the rows once. After that a reply only has to carry the presses and the revision. This changes [the messages](../../../packages/catalog/local/src/Draft.schema.ts), so a tab of the build before must be told apart.
2. **Send the rows as the text they are stored as**, in pieces, and check each piece once, where it enters.
3. **Review only the rows that a press touches**, or review in a worker. This is most of what an edit still costs.

The first two shorten a save and may let the wide file through. That is a guess until it is measured. Only the third makes an edit of 50,000 rows quick.

## Not explained

- Why one of the two tabs of the longest CSV did not come to rest before the mends. Which of the two was not recorded. It may only have been slow, or it missed a notice while the other tab was busy.
- One run of the workbook of 50,000 rows ended after its ten edits with "The browser could not be driven", while the repository's checks ran beside it. The same run on a quiet machine finished. The command now prints what the browser said.
- Why stored bytes grow when the longest CSV is reopened, as the first readings found. In this run they fell, from 104.9 to 99.3 MB.
- The 1.5 to 2 seconds that PGlite takes to create a database were not worked on.
- A copied inventory of 1,000 items, and a workbook of 5,000 short rows, are left for the final table.
