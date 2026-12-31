---
type: History
title: The end of an upload holds one copy of the file
description: Why finishing an upload held three built copies of the whole table, how the decoded rows are kept instead, where each check is made now, the heap readings, and what is not yet shown.
---

# The end of an upload holds one copy of the file

Written on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings). It follows [one review run a view](2026-12-31-one-review-run-a-view.md).

Another session capped the app Worker at 128 MB and uploaded 3,000 rows whose items were stored already. With 53 filled columns the upload finished. With 65 the Worker was killed in `finish`.

## Where the copies were

1. The store read the pieces and decoded every row.
2. `StagedTable.make` built every row and every cell again. It does so with its checks turned off as well.
3. The answer's view read the file back and decoded it, while 1 and 2 were still held.
4. That read called `StagedTable.make` too, for a fourth copy. Its own decoded rows went as soon as the read ended.

## What it does now

[`DecodedTable`](../../../packages/catalog/domain/src/Staging/values/DecodedTable.value.ts) is a `StagedTable` whose rows are taken as they are. The end of an upload, the import's own read and the model's read of a file still being staged all make their table with it.

`finishUpload` names the pieces and the table only inside `stagePieces`, which has ended before the view reads the file.

## Where each check is made

| Check | Made by |
| --- | --- |
| Name, kind, sheet, heading row, columns, notes | `DecodedTable.make`, with the fields of `StagedTable` |
| At most 50,000 rows | `DecodedTable.make`, with the check of `StagedTable` itself, and in words before it by `chunkProblem` and `stagingProblem` |
| Each row's number and count of cells, each cell's text and its length | The decoding of the stored pieces, in each of the three reads |

A `StagedRow` is a branded type. Only its decoding or its own `make` gives one, so the type says that the row was checked.

## Readings

Heap still held in Node after a full collection, over 3,000 rows with every column filled, once the view has its table. The script did the same decoding and the same `make` in the same order as the two ways of finishing. It did not run the handler.

| Filled columns | Before | After |
| --- | --- | --- |
| 53 | 35.3 MB | 14.0 MB |
| 65 | 41.8 MB | 16.6 MB |
| 145 | 95.7 MB | 38.2 MB |
| 200 | 126.4 MB | 51.2 MB |

A made-up CSV of 3,000 rows and 145 filled columns (3.9 MB) was chosen in the local app. The review opened 12.5 s later. It read "3,000 rows read", "Ready 3,000" and "Import 3,000 items".

With the pieces cut by size, one of 3,000 rows and 200 filled columns (5.5 MB) went up in 9 pieces. The review was open within 25 s and read "3,000 rows read" and "Import 3,000 items", all 3,000 ready.

## What holds it

- [The table](../../../packages/catalog/domain/test/DecodedTable.test.ts) keeps the very rows it is given and refuses the same heads and row counts as `StagedTable.make`.
- [The upload](../../../packages/catalog/domain/test/Upload.test.ts) stages the rows the store read, not copies.
- [The stored pieces](../../../packages/catalog/host/test/DraftStore.slow.test.ts), on D1: a row numbered 0, one cell too many, a cell too long and a cell without its text are refused in all three reads.

## Also repaired

An import that a colleague removes between the find and the review of one request is now said to be gone when the request is the confirm, the view, or the view of a few rows. Since the view had one review run, it was said as a failed read to try again. The end of an upload and the reopening of an import still say that the first time, and that it is gone when tried again.

## Limits that stay

- No test holds that the pieces are free when the view reads the file. The readings show it for the script, not for the handler.
- The run in a Worker capped at 128 MB is still to be made on this change.
- A read of the file also holds its stored text while it decodes, 8.3 MB at 145 columns.
