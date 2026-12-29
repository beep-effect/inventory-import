---
type: History
title: What the change log costs
description: "Rows written and time for 2,000 item writes on a local D1 with and without the change log's triggers, how the outbox grows, and what was not timed."
---

# What the change log costs

Step 3 of the [plan](../PLAN.md#step-3-capture-in-d1) asks for the cost of recording every change to an item. These
measurements were taken on 2026-12-29 on the branch of
[#2539](https://github.com/beep-effect/inventory-import/pull/2539), before it landed.

## Result

Each time is the median of 12 runs for 2,000 items.

| Write | Rows written per item, without → with | Whole time, without → with | D1's own time, without → with |
| --- | ---: | ---: | ---: |
| Create | 8 → 12 | 439 → 521 ms | 58 → 95 ms |
| Edit | 5 → 9 | 408 → 455 ms | 62 → 77 ms |
| Remove | 5 → 9 | 366 → 432 ms | 54 → 99 ms |

The rows written were the same in every run. The times varied. The whole time of a create ran from 395 to 537 ms
without the triggers and from 456 to 721 ms with them.

## Method

- A temporary test wrote 2,000 items through the real
  [`ItemRowStoreD1`](../../../packages/catalog/host/src/ItemRowStore.adapter.ts), in batches of 100. It created them,
  edited the unit cost of each and removed them all. The test was not committed.
- The database was a local D1 with every migration applied. Without the triggers means the same database after the
  three triggers were dropped.
- Four processes ran one after another, alternately with and without the triggers. Each did six runs, so each side has
  12.
- Rows written and D1's own time are the sums of `rows_written` and `duration`, which D1 returns with each batch. The
  whole time is the clock around the store's calls.
- The machine was the shared workstation, a Threadripper 9970X with 48 processors visible. Other agents were working on
  it.

## The outbox

A second temporary test followed the size of `changeLogEntry` for one organization. The relay ran with `take: 100`.

| After | Entries | Characters of records | Database size |
| --- | ---: | ---: | ---: |
| The migrations | 0 | 0 | 942,080 bytes |
| 2,000 creates | 2,000 | 526,000 | 3,416,064 bytes |
| One `relayAll` pass | 1,900 | 499,700 | 3,387,392 bytes |
| 2,000 edits | 3,900 | 1,025,700 | 4,612,096 bytes |
| Another pass | 3,800 | 999,400 | 4,575,232 bytes |

## Known limits

- **A pass prunes at most `take` entries of each organization**, however many it relayed. The outbox grows while more
  changes than that arrive between passes. The call is in
  [`Relay.rules.ts`](../../../packages/catalog/domain/src/Comparison/Relay.rules.ts).
- **`cut` loads all items of an organization in memory.**

## Not timed

- A whole import through the app. The times above cover only the item store's writes.
- A hosted D1.
