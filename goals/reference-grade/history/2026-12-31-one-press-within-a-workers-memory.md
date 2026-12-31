---
type: History
title: "A press on Import within a Worker's memory"
description: "What the app and model Workers hold for the widest files the app takes, before and after a confirm lets its first review go, and the two places that still run out."
---

# A press on Import within a Worker's memory

A Cloudflare Worker has 128 MB. The app takes a file of 3,000 rows and 10 MiB. On December 31 a press on Import of a
wide file inside those limits ended the app Worker, because the press held one whole review while it made the next.
Three commits let the first review go:

- a confirm keeps only the counts of its first review, and reads the import again if it has to say why it refused
- the file's table and the review are let go before the plan is written
- the plan names who decided each row. It looked the name up by the row but was handed the names by member, so it found
  none, and the result said "Not recorded" of a row a member had left out

## How it was measured

- The built app on local workerd, on one machine with five processors, with `--max-old-space-size=112`. The figure is
  the heap plus the buffers after a full collection, the highest seen. A death is the Worker's process ending.
- The person's page uploads the file and opens the Review. The press is then sent with no page open, except where this
  page says otherwise.
- The figures for the new code are of the three commits with extra log lines: the start and end of each whole review,
  each comparison and each table read. No web change was in that build.
- From 11:47 a run started only after 30 seconds in which nothing else used the processor. Other work that began during
  a run was written down.
- Local development does not report that a caller has gone away. Whether a deployed Worker stops an abandoned read
  sooner was not measured. Nothing here was deployed.

## The press, one row to decide

Three runs of each file on the new code. All twelve were answered with 200. The MB are the highest of the whole run.

| File, 3,000 rows | Before | Press answered after | App Worker | Model Worker |
| --- | --- | --- | --- | --- |
| 145 columns, 3.96 MB | died at 127 MB | 13.5, 13.5 and 13.1 s | 107, 105, 105 | 103, 102, 100 |
| 65 columns, 10.46 MB | died at 126 MB | 12.0, 12.1 and 12.3 s | 111, 110, 108 | 104, 100, 100 |
| 200 columns, 5.56 MB | not run | 16.3, 16.6 and 15.9 s | 115, 114, 115 | 113, 112, 110 |
| 200 columns, 10.40 MB | not run | 18.6, 18.3 and 18.3 s | 125, 121, 123 | 123, 123, 123 |

The two deaths before are one run each. The one of 65 columns had full collections forced at each step.

T3's own server was busy for about 30 seconds of the third 65-column run. The other eleven had the machine to
themselves.

The last file passes with 3 to 7 MB to spare in the app Worker. It reached its highest with one review open, so a
second review beside it has no room.

## The press, every row set to replace a stored item

| File | Run | Result | App Worker, press | Model Worker, press |
| --- | --- | --- | --- | --- |
| 65 columns, 10.46 MB | first | 200 after 66 s. The app Worker had died once before, on opening the Review again | 98 or less | 96 |
| 65 columns, 10.46 MB | second | 200 after 28.1 s | 100 | 106 |
| 65 columns, 10.46 MB | third | 200 after 28.2 s | 98 | 109 |
| 200 columns, 5.56 MB | reloaded after the save | 200 after 34.2 s | 103 | 117 |

On the old code the press of the 65-column file died both times it was tried, after 8.6 and 7.3 seconds.

The first run used an earlier form of the first two commits and shared the machine with tests of ours and another
checkout's check. The cause of its death is not established. The second shared the machine for much of its length, the
third for about its first minute, the fourth not at all.

## A refused press

The 65-column file was staged while none of its items were stored, another import then stored 20 of them, and Import was
pressed. The answer was 409 after 15.9 s, "something stored changed", with the app Worker at 112 MB. It named no item: the
search stops after ten items stored since, and each try reviews the whole file. That rule is older than these commits.

## What is stored did not change

The first two files were confirmed on the old and the new code with a 400 MB heap, so that neither died. With ids and
times masked, the import, its outcomes, changes, activity, items and every piece of the plan are the same. Only the
plan's random `generation` differs. In these files one person decided one row, so they do not show the third commit.
Its tests do.

A plan staged before this change keeps the author it was given, and an import confirmed earlier still reads
"Not recorded" where it did.

## What a person reads when a press dies

Read on the old code with the 65-column file, every row set to replace, the page left open. The app Worker died 6.4
seconds after the press. "Import 3,000 items" stayed enabled all the time.

- At once: "This import could not be read again. It may not have gone through. Reload the page to see what is stored
  before trying again. What you see is how it was when it was last read. It is read again by itself every half minute,
  and at once when the connection comes back." Beside it a message: "Something went wrong on our side. It may not have
  gone through. Reload the page to see what is stored before trying again."
- The page read the import again after about 30 seconds and the first text went. The message was still there at 90
  seconds, the last look.
- After a reload: "Your press on Import arrived. This page shows what came of it as soon as it is known." It stood at 30
  seconds. By 39 seconds it read: "Your press on Import arrived, but this import is still open and the app cannot tell
  yet what came of the press. Once its rows are shown, you can check them and press Import again: two presses never
  import the file twice."

## What still runs out

**Reloading the page soon after a save.** The 200-column file, 5.56 MB, with every row set to replace, was reloaded
about four seconds after the save, three times:

| Run | Result |
| --- | --- |
| 11:40, shared machine, earlier form of the commits | both Workers died |
| 12:15, another checkout's tests began during it | both Workers died |
| 12:28, nothing else running | neither died: app Worker 114 MB, model Worker 117 MB |

At 12:15 the model Worker held two whole reviews, 122 MB, both asked for by the page that had been left. The app Worker
held the new page's review and a second review that the left page's view began 5.8 seconds after that page had gone,
127 MB. The page said "This import could not be opened" and read the import again by itself. About 92 seconds after the
reload it showed all 3,000 rows ready, Import enabled and the saved choices kept.

Without the reload the same file passed, at 111 MB and 106 MB. After that save the model Worker made one review, and the
app Worker two for one view, one after the other, because the import had changed meanwhile.

The repairs for this are separate: one read for each save on the page, `DraftRows` not reading the file when it cannot
matter, and blank cells for the columns no review reads.
