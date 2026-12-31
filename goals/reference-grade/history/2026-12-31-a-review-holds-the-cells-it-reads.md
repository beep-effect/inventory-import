---
type: History
title: "A review holds the cells it reads"
description: "What one review of the largest permitted file kept in memory before and after its unread cells became markers, how that was measured, and what it costs."
---

# A review holds the cells it reads

A review of a stored import decoded the whole file and held it, though it reads the text of only a few columns. A file
of 3,000 rows and 200 columns just under 10 MiB kept 58 to 69 MB in memory, before what decoding needs. Two changes lower
that:

1. `DraftRows` reads the file only for an event that can change its rows.
2. `DraftStore.compared` answers a `ReviewTable`. A cell whose text no review reads is a marker, `Filled` or `Empty`.
   The file is read a range of pieces at a time, and the text of a range is dropped before the next is read.

A cell keeps its text when its column is matched in a stored matching, when its column's heading is a heading word of a
field, when it is a "Total" cell, or when it names the SKU of a stored item. Nothing changes for the person.

## Readings

Each reading ran in one Vitest worker on Node 22.23.4 against the local D1 test database, with synthetic data and no stored
items. Held memory is `heapUsed` after three forced collections, less the same reading before the call, five times for
each build. "Before" is the commit with the first change only. The order was after, before, before, after. Nothing else of
this session ran. Other sessions did: the load average was between 16 and 25 on 48 processors, so the times are rough.

| 3,000 rows, 200 columns, 9,776,343 bytes | Before | After |
| --- | ---: | ---: |
| Held by the answer of `compared` | 57.8 MB | 8.1 MB |
| Held by a whole review (`reviewedImport`) | 68.9 MB | 19.1 MB |
| Most held when a statement of `compared` answered | 57.9 MB | 8.9 MB |
| Statements and batches of `compared` | 6 | 16 |
| Median time of `compared`, first and second run | 868 and 720 ms | 749 and 544 ms |
| Best time of `compared`, first and second run | 709 and 659 ms | 538 and 528 ms |

| `items_messy.csv`, 203 rows, 65,697 bytes | Before | After |
| --- | ---: | ---: |
| Held by the answer of `compared` | 0.6 MB | 0.4 MB |
| Held by a whole review | 1.5 MB | 1.3 MB |
| Statements and batches of `compared` | 6 | 5 |
| Median time of `compared`, first and second run | 29 and 22 ms | 16 and 14 ms |

The times settle nothing. An earlier reading, before the last changes to the code, had the wide file slower by roughly 0.1
to 0.7 s. This one has it faster by roughly 0.1 to 0.2 s. The memory figures were the same in both.

## Not measured

- The most held between two statements, while a range is decoded. The figure above is read when an answer arrives.
- The app in the Workers runtime against its memory limit. These readings are of Node's heap.
- A file with many matched columns, or many stored items its cells name. It keeps more text and saves less.

## What keeps it right

- `compared` is asked after the import's place is read. A review leaves out matchings made after its place, so every
  matching it uses was stored when the file was read. A test stores a matching between the two reads.
- Reading the text of a marker stops the review and names the column and the field. It never reads as an empty cell.
- A staging can move the pieces between two ranges. A range that misses a listed piece makes the read start once more.
  The second look must list the same piece numbers as the first, or the read is refused. The numbers stay the same when
  the pieces move from the upload to the import. An import removed during the read is answered as gone, never as an empty
  file.
- A refused press reviews the same table again beside fewer stored items than it was made for. The table keeps at least
  the text those reviews need, since a review looks a stored item up only by the SKU in a kept column. So a marker cannot
  change the digest: it is the one the whole file gives. A property holds it, and a refused press over a file with markers
  names the item stored since. The test host of the endpoints makes the same markers as the model.
- Completeness is checked against the listed piece numbers and not the stored row count. An older import with a wrong
  count still opens.
- `ReviewTable` is assignable to neither the staged table nor its cells, so it cannot be sent, downloaded or stored as the
  file. The suggestion pass asks for the full file by name (`comparedInFull`).
