---
type: History
title: What step 4 built, and what it leaves to steps 5 to 7
description: Where the reserve and the rescue live, what the worker now tells the page, and the cases that later steps have to handle or measure.
---

# What step 4 built, and what it leaves to steps 5 to 7

Written on 2026-12-30 for the sessions that build [step 5](../PLAN.md#step-5-the-page), [step 6](../PLAN.md#step-6-screens) and [step 7](../PLAN.md#step-7-the-full-readings). The packages' own pages describe the behavior: the [driver](../../../packages/drivers/pglite/README.md#a-save-the-browser-refused) and the [local package](../../../packages/catalog/local/README.md#when-something-could-not-be-opened-or-saved).

## Where it differs from the plan

- **The reserve is in the driver**, not in a module of the local package. The driver already holds the lock and the engine, and it alone may touch the browser's storage under the database.
- **A reserve that does not fit does not refuse preparing a browser.** The storage is proved first, and the reserve is tried after it. Each start that can write tries again. Until one fits, a full disk refuses a save as it did before, with its reason.
- The feed and the sender stop together. The plan named the feed only, but the sender writes to the same engine.
- **The log is kept short.** The [experiment](2026-12-30-full-disk.md) behind the reserve of 8 MB used a browser that had been closed and opened again since its copy was made. In a browser that had just copied 20,000 items, PostgreSQL's log was 10.6 MB long. The opening after a refused save repeats that log, and with the reserve given up it was itself refused as full. The driver now writes the tables to their files when the log passes 1 MB.

## For step 5

- The page still ignores `Unopened`, `Failed.because` and `Owner.access`. It goes on hearing `Unavailable` and a refused request as before.
- `SavedWork.browser.ts` in the app saves a file already read, a workbook too, and hears why the worker refused. Only the measuring command uses it so far.
- `Unopened` is posted just before `Unavailable`, on the worker's own port and not on the channel.
- Sign-out and turning offline access off must also delete the database that `Enrollment.reserve(scope)` names. Until then 8 MB of random bytes stay behind. They hold nothing of the person's. The journey's `privateCounts` leaves the reserve out of its count until then. Count it once the cleanup deletes it.
- `Owner.access` says how things stood after the last request. It changes to `Writing` after the first change that is saved, not when room appears.
- Do not hold a change back because `access` is `Reading`. Each change is tried, and that is how the worker finds out that there is room again.
- Two waits can follow each other in one save: the refused try, the opening and the second try. The [readings](2026-12-30-full-disk.md#not-tried) put the first save of 50,000 rows near the 30 seconds after which the page gives up.

## For step 6

- `Newer`: trying again does not help. A newer build opens the work, so the words should say to reload or update the app.
- `NotUpgraded` also covers a list of versions with a hole or one that cannot be read.
- `Full` means that nothing of the change was stored and that the last save can be read.
- An `AbortError` from the browser without its quota reason is called `Refused`, not `Full`.

## Known limits

- When a write of the feed or of the sender is the first to meet the full disk, both do nothing more until the person's next saved change or a reload. That change is rescued like any other. A comparison meanwhile is answered from the last save, with the time of its last check.
- There is one reserve for each start. A second full disk in the same session is not rescued. The change is refused as `Full`, and the last save stays readable.
- A disk that is full before the log could be shortened leaves the long log. A rescue may then find too little room to open the last save for writing. The change is refused as `Full`, and the last save stays readable.
- When the second try fails for a reason other than room, the feed and the sender also wait for the next saved change.

## What a real browser did

Read on 2026-12-29 at commit `67c1c6a48b`, with nothing changed beside it, one run of each. Chromium 159.0.8154.112, headless, on Linux, with the origin's limit lowered to 0.5 MB above what was stored. Four walks ran side by side on a shared machine, and programs waited for memory 4 to 5% of the time, so the times are rough. The page is the measuring command's own, not the app's.

| Tried on a full disk | Alone | Beside 20,000 copied items and a feed |
| --- | --- | --- |
| An edit, with the reserve | Saved in 0.9 s. 21.3 MB stored before, 10.6 after | Saved in 0.8 s. 26.4 MB before, 17.4 after |
| A changed inventory after it, with room again | | Copied, so the feed had started again |
| An edit, the reserve gone | Refused, and the worker said `Full` | The same |
| Reading the last save, also after a reload | The last saved revision | The same |
| The refused edit again, with room | Saved once, as the next revision | The same |
| A new browser | Reads that revision | The same |

| First save of a CSV on a full disk | Ended | Took |
| --- | --- | --- |
| 5,000 rows | Saved, and read after a reload and in a new browser | 1.8 s |
| 50,000 rows | The same | 8.3 s |

- The browser named every refusal `QuotaExceededError`.
- A throwaway build noted where each refusal arrived. With 50,000 rows it came as a defect and no failure, which is how a disk that fills at a statement before `COMMIT` looks to the driver. Without the driver's handling of that, this save would have had no rescue. With the feed, the feed's own write met the full disk first, and the person's edit made the room.
- A workbook of 5,000 rows was saved in 1.2 s, edited ten times and read in a new browser at revision 10 with its ten edits. It went to the worker directly, because the app's own path does not take a workbook yet. Undo after that restart was not tried.
- The driver's full-disk tests use a stand-in for the browser's locks, because the pinned Node has none.
- No run here was refused after a rescue of a first save, so nothing is known about a file too large for the reserve.

## For step 7

`bun run beep app offline-measure space` now walks through the rescue: an edit on a full disk with the reserve, a changed inventory after it, an edit with the reserve gone, reading the last save, the same after a reload, the refused edit again with room, and a new browser. `--items 0` does it without a feed, and `--rows 5000` saves a first file of 5,000 rows on a full disk. The earlier attempts at [dropping the copied inventory](2026-12-29-first-readings.md#what-a-full-disk-does-to-a-save) are gone from the command, because the decision for a reserve answered them.
