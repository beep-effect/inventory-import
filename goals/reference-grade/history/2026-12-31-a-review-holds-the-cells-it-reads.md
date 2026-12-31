---
type: History
title: "A review holds the cells it reads"
description: "What one review of the largest permitted file kept in memory before and after its unread cells became markers, how that was measured, and what it costs."
---

# A review holds the cells it reads

A review of a stored import decoded the whole file and held it, though it reads the text of only a few columns. A file
of 3,000 rows and 200 columns just under 10 MiB came close to a Worker's 128 MB. Two changes lower that:

1. `DraftRows` reads the file only for an event that can change its rows.
2. `DraftStore.compared` answers a `ReviewTable`. A cell whose text no review reads is a marker, `Filled` or `Empty`.
   The file is read a range of pieces at a time, and the text of a range is dropped before the next is read.

A cell keeps its text when its column is matched in a stored matching, when its column's heading is a heading word of a
field, when it is a "Total" cell, or when it names the SKU of a stored item. Nothing changes for the person.

## Readings

Each reading ran in one Vitest worker on Node 22.23.4 against the local D1 test database, with synthetic data and no stored
items. Held memory is `heapUsed` after three forced collections, less the same reading before the call, five times for
each build. "Before" is the commit with the first change only. Nothing else of this session ran. Other sessions did: the
load average was between 9 and 20 on 48 processors, so the times are rough.

| 3,000 rows, 200 columns, 9,776,343 bytes | Before | After |
| --- | ---: | ---: |
| Held by the answer of `compared` | 57.8 MB | 8 MB |
| Held by a whole review (`reviewedImport`) | 68.8 MB | 19 MB |
| Most held when a statement of `compared` answered | 57.8 MB | 8.8 MB |
| Statements and batches of `compared` | 6 | 16 |
| Median time of `compared`, before run first | 671 ms | 795 ms |
| Median time of `compared`, after run first | 573 ms | 1,252 ms |

| `items_messy.csv`, 203 rows, 65,697 bytes | Before | After |
| --- | ---: | ---: |
| Held by the answer of `compared` | 0.6 MB | 0.4 MB |
| Held by a whole review | 1.5 MB | 1.3 MB |
| Statements and batches of `compared` | 6 | 5 |
| Median time of `compared` | 18.0 ms | 18.2 ms |

The best times of the wide file were 635 and 721 ms in the first order, 544 and 748 ms in the second. A processor profile
shows no single cause: telling the 600,000 cells apart takes about 100 to 150 ms, and the rest is spread over decoding,
collection and waiting for the database.

## Not measured

- The most held between two statements, while a range is decoded. The figure above is read when an answer arrives.
- The app in the Workers runtime against its memory limit. These readings are of Node's heap.
- A file with many matched columns, or many stored items its cells name. It keeps more text and saves less.

## What keeps it right

- `compared` is asked after the import's place is read. A review leaves out matchings made after its place, so every
  matching it uses was stored when the file was read. A test stores a matching between the two reads.
- Reading the text of a marker stops the review and names the column and the field. It never reads as an empty cell.
- A staging can move the pieces between two ranges. A range that misses a listed piece makes the read start once more.
- Completeness is checked against the listed piece numbers and not the stored row count. An older import with a wrong
  count still opens.
- `ReviewTable` is assignable to neither the staged table nor its cells, so it cannot be sent, downloaded or stored as the
  file. The suggestion pass asks for the full file by name (`comparedInFull`).
