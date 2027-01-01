---
type: History
title: "The widest files measured again"
description: "What the app and model Workers hold after three repairs: every press passes, and one reload soon after a save still ends the app Worker. Also why a small import is slow on a local machine."
---

# The widest files measured again

**Every press on Import passed, 15 of 15**, with the four files nearest to what the app takes (3,000 rows, 10 MiB).

**One reload still fails.** Reloading the page soon after a save, with the file of 200 columns and 10.40 MB, ended the
app Worker in 3 of 3 runs. The person read "This import could not be opened" for at least 30 seconds. By the look at 60
seconds the page had recovered by itself: all 3,000 rows ready, Import enabled and the saved choices kept. **This is
still open.** No repair for it is in the measured code.

The code is `968191e852`. It holds the three repairs made since the first deaths:

- a confirm lets its first review go before its plan is made (#2637, [its readings](2026-12-31-one-press-within-a-workers-memory.md))
- a review keeps the text only of the cells it reads (#2638, [its readings](2026-12-31-a-review-holds-the-cells-it-reads.md))
- the page reads the import once for each save (#2639)

## How it was measured

- The built app on local workerd, on one machine with five processors, with `--max-old-space-size=112`. A Worker's limit
  is 128 MB. The figure is the heap plus the buffers after a full collection, the highest of the whole run. A death is
  the Worker's process ending.
- The person's page uploads the file and opens the Review. The press is then sent with no page open. For "every row on
  Replace" the script presses the button that leaves all 3,000 rows out and changes that one request to Replace.
- The commit was untouched, except in the two runs with log lines named below.
- A run started only after 30 seconds without other use of the processor. What other work began during a run was written
  down, and a run it disturbed was dropped and made again.
- The local preview does not report a caller that has gone. A deployed Worker was not measured.

## The press

Three runs of each. The MB are of the first, second and third run.

| File, 3,000 rows | Rows | Answered | App Worker | Model Worker |
| --- | --- | --- | --- | --- |
| 145 columns, 3.96 MB | one to decide | 200 after 9.9 to 10.1 s | 76, 78, 78 | 77, 78, 77 |
| 65 columns, 10.46 MB | one to decide | 200 after 9.7 to 10.3 s | 102, 102, 103 | 95, 98, 98 |
| 200 columns, 5.56 MB | one to decide | 200 after 10.9 to 11.1 s | 79, 78, 79 | 78, 78, 78 |
| 200 columns, 10.40 MB | one to decide | 200 after 11.3 to 12.1 s | 90, 96, 90 | 83, 83, 84 |
| 65 columns, 10.46 MB | every row on Replace, the Review opened again first | 200 after 7.3 to 8.1 s | 102, 112, 105 | 91, 97, 92 |

The least room left under 128 MB was 16 MB, in the last row. With the first repair alone, the 200-column file of 10.40 MB
left 3 to 7 MB.

## The reload soon after a save

Every row was set to Replace and the page reloaded about four seconds after the save was answered.

| File, 3,000 rows | Result | App Worker | Model Worker |
| --- | --- | --- | --- |
| 200 columns, 5.56 MB | all 3,000 rows ready at the look after 15 s, three times | 117, 115, 112 | 76, 77, 77 |
| 200 columns, 10.40 MB | the app Worker ended, three times | 127, 129, 127 | 81, 83, 83 |

The smaller file left 11 MB at the least. With the larger one, the import's view and its table both answered 502 about
4.5 to 5 seconds after the reload. The model Worker never ended.

At 5, 15 and 30 seconds the page said: "This import could not be opened. It may not have gone through. Reload the page to
see what is stored before trying again. It is read again by itself every half minute, and at once when the connection
comes back." At 60 seconds it said "All 3000 ready", with "Import 3,000 items" enabled. A reload after that opened the
same review.

### What was in memory

**Seen:** the larger file was reloaded twice more with log lines at the start and end of each review and table read.
Neither run died, and the app Worker reached 126 MB in both. For about three seconds it had three reads out at once:

1. a whole review for the import's view, asked by the page being left 0.3 to 0.4 seconds before the new page's requests.
   The browser had dropped that request
2. the new page's read of the file's table
3. a second whole review, for the new page's view

The model Worker never had two reviews out at once.

**Inferred:** the same overlap ended the Worker in the three runs that died. Their
browser logs show the same three requests, the first of them dropped as the page left. They had no log lines in the
Worker, so what it held was not seen. Whether a deployed Worker stops the review of a page that has gone
is not known.

## Runs left out

Twelve runs, all presses with one row to decide, all answered with 200. None died.

| File | Runs left out | App Worker, at most | What ran beside them |
| --- | --- | --- | --- |
| 145 columns | 4 | 78 | other checkouts' tests and checks, a search of the whole disk, and a trial of the code analysis |
| 65 columns | 6 | 103 | other checkouts' checks and the checks before their pushes |
| 200 columns, 10.40 MB | 2 | 90 | T3's own server, busy |

## Why a small import is slow on a local machine

`items_messy.csv` with 155 items ready took about half a minute from the press to the Result. The cause is the local
machine's disk. Measured on main at `5c340f6691`:

| Run | Press to Result |
| --- | --- |
| 155 items, traced, three runs | 34.8, 35.4 and 35.8 s |
| 155 items, not traced | 28.9 s |
| first 100 rows of the file, 81 items, traced | 19.8 s |
| 155 items, traced, the local database in memory | 9.7 s |

That is about 0.2 seconds for each item and 3 seconds besides. One import makes 652 small Durable Object databases, about
four for each item. Locally one thread of the model Worker's process serves them all and flushes each write to the same
disk. It waited on the disk about 51% of the time, worked 43% and was idle 5%. D1 runs in a process of its own, which was
idle 96% of the time.

Between 370 and 427 writes of a run to the directory of records missed their limit of two seconds and were sent again. In
memory none did. That adds to the wait and is not its main cause: with a limit of 60 seconds the import took 28.5 s, and
with no such write 30.8 s, one traced run each. Both trials were taken back, and nothing was changed.

These times are local only. Deployed was not measured. From reading the platform's documentation the delay is not expected
there, since the objects do not share one process and one disk.

A local database in memory is for measuring runs whose data can be thrown away: everything in it is lost at a restart.
