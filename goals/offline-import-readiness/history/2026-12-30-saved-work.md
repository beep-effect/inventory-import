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
- `Unopened` is posted just before `Unavailable`, on the worker's own port and not on the channel.
- Sign-out and turning offline access off must also delete the database that `Enrollment.reserve(scope)` names. Until then 8 MB of random bytes stay behind. They hold nothing of the person's.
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

## For step 7

`bun run beep app offline-measure space` now walks through the rescue: an edit on a full disk with the reserve, a changed inventory after it, an edit with the reserve gone, reading the last save, the same after a reload, the refused edit again with room, and a new browser. `--items 0` does it without a feed, and `--rows 5000` saves a first file of 5,000 rows on a full disk. The earlier attempts at [dropping the copied inventory](2026-12-29-first-readings.md#what-a-full-disk-does-to-a-save) are gone from the command, because the decision for a reserve answered them.
