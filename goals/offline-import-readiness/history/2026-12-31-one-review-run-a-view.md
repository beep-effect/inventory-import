---
type: History
title: Opening an import reviews its file once
description: Why an import's view ran the review three times, what it reads instead, what that repaired, the readings before and after, and the tests that hold it.
---

# Opening an import reviews its file once

Written on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings). It follows [the list of open imports](2026-12-31-the-list-of-open-imports.md), whose table shows where a view spent its time.

`GET /api/v1/imports/:id` ran the whole review three times: once to find the item codes to look up, once for the view, and once more for what a confirm would do. Two of the three worked from different reads of the store.

## What it does now

- The view, the counts of a confirm and the plan of a confirm all come from one function, [`readReviewed`](../../../packages/catalog/domain/src/Confirm/ConfirmPress.rules.ts): the rows as written, the facts, the file and the stored items, then one review.
- The digest that a press names is made from that same review. If the digest cannot be made, the import opens and names no press. If the read fails, or the store holds no file, the view fails.
- A confirm reviews the file twice before it writes, once for its counts and once for its plan. The view it answers with is a third run.

## What it repaired

A column that a person matched is stored as an act of the import. The view still read an older place that nothing writes any more. It answered with no choices, and its counts ignored the matched column, while the confirm used it. Both now read the same.

## What changed for a reader of the API

`storedItems` of an import's view now holds the items whose code stands in any cell of the file, whichever column it is in. An item stored under a code that only a person typed is no longer among them. The counts still refuse that row. The review screen has its own read and does not use this field.

## Readings

One workstation, the local Workers runtime, made-up files of mixed rows, 158 items stored. One reading each, with none of our other work running. A 3,500-row view was read first each time to warm the Worker.

| Opening the review | Before | After |
| --- | --- | --- |
| 3,500 rows | 2.8 s | 1.0 s |
| 50,000 rows | 45.7 s | 14.3 s |

The answers before and after are the same byte for byte, the digest of the press included. The 50,000 rows count 15,675 ready, 25,000 for a decision and 9,167 that cannot be imported.

## What holds it

- [The view against the picture of its confirm](../../../apps/inventory/test/server/ViewIsPicture.slow.test.ts), on D1: the same counts, choices, decisions and press, for a file as uploaded, decided on, and with another column matched. It also counts the runs of the review.
- A typed code that is stored and stands in no cell is refused, and the stored item stays as it is. Another organization's item takes no code.
- A confirm that is refused because another import stored an item still names that item when a row has such a typed code.
- An item replaced between two reads: the press names the item the review compared with, so the confirm is refused.

## Limits that stay

- Reviewing a 50,000-row file still takes 14 s on this machine, nearly all of it the one run.
- `storedAmong` and `choices` of the import store have no reader left in the running app. Test stand-ins still use them.
