---
type: History
title: A file with many filled columns goes up
description: Why a file of 200 filled columns was refused for long cells it did not have, how its rows are cut now, who reads the pieces, what was seen on screen and what is left.
---

# A file with many filled columns goes up

Written on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings). A CSV of 3,000 rows and 200 columns, four digits in each cell, was refused with "has cells too long to store. Shorten the longest descriptions and choose it again." No cell was long. The rows were cut into pieces of 500, whatever their size, and a piece that passed 1,500,000 characters refused the file.

## The rule now

A piece ends at 500 rows, or before the row that would take it past 1,500,000 characters or 2,000,000 bytes of UTF-8, the most D1 holds in one value. A file is refused for its cells only when one row alone does not fit. Short rows are cut as before: 1,200 of them are 500, 500 and 200.

The server's own long lists were already cut by bytes. Both now use one function, `cutPieces` in `packages/catalog/domain/src/Staging/Pieces.rules.ts`. The limit in bytes is written once, `maxChunkBytes`, and the reader and the server ask one question of it, `fitsStored`.

## Who reads the pieces

| Reader | Finding |
| --- | --- |
| The page's progress, its retry of one piece and the count of saved rows | Hold. They take the rows of each piece from the reader's list of sizes |
| The server: begin, put, finish, discard, and the read of stored pieces | Hold. They go by the piece's place. Finishing takes the same number of statements for any number of pieces |
| The store in memory for tests | Holds. It sorts by place |
| The offline store | Changed. It held a piece and the place written around it to the limit of the rows alone, so a full piece was refused |
| The server in memory for the hand-over tests | Changed. It checked the pieces in the order of a hash map, which is not theirs with 100 pieces |

Nothing takes a piece from a row's number.

## The reader's time

Nine reads each in Node, median, in milliseconds, on a machine that other work shared.

| File | Before | After |
| --- | --- | --- |
| The messy sample | 28 | 21 |
| 50,000 rows, 11 columns | 2,196, in 100 pieces | 2,020, in 100 pieces |
| 3,000 rows, 200 filled columns | 1,542, then refused | 1,667, in 7 pieces |

## Seen on screen

The local site, the preview browser at 1358 × 850, files made up for this.

| Done | Read |
| --- | --- |
| Chose the 3,000 × 200 file, whose headings lack four required fields | "Saving 926 of 3,000 rows", then 1,852, 2,315 and 2,778. Then Match columns: "3 of 15 fields matched", "Review 3000 rows" |
| Chose a file of the sample's 15 columns and 185 filled ones, 3,000 rows | Review: "3,000 rows read", Needs a decision 0, Ready 3,000, All 3,000, "Import 3,000 items" |

The import was not confirmed.

## Left

- **The Review of a file with many unmatched columns cannot be used.** It says one sentence for each column that is not imported. 185 of them are 1,240 pixels high, the table below gets no height, and the Import button lies under the edge of a page that does not scroll. A file of 25 rows and the same columns, which was never refused, shows the same.
- An offline draft saved before this change can hold a piece of more than 2,000,000 bytes. The server would refuse it at the hand-over. The offline import is not offered yet.
- Not checked: a hosted Worker, and the rate limits with more pieces.
