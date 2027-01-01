---
type: History
title: "The staged table is sent as bytes"
description: "What answering the largest permitted file kept in memory before and after its JSON was made one range at a time, how that was measured, and what changed on the wire."
---

# The staged table is sent as bytes

Loading Review again asks for the stored file with `GET /imports/:id/table`. The server decoded the whole file, encoded
it again and turned it into one text, so the largest file was in memory twice. Now it reads a range of pieces, writes the
JSON of its rows as UTF-8 and drops them before it reads the next range. The answer starts when every range is written,
so a file that cannot be read is refused as before.

## Readings

Each way ran in its own Vitest process on Node 22.23.4 against the local D1 test database, with synthetic data: 3,000 rows
of 200 columns, whose JSON is 17,094,180 bytes. Memory is `heapUsed` and `external` together, less the same reading before
the call. Held is read after three forced collections. The most held is read after each large `JSON.parse`,
`JSON.stringify` and `TextEncoder.encode`, once with a collection forced there and once without. Other sessions ran on the
machine, so the times are rough.

| 3,000 rows, 200 columns | The table, then its JSON | Bytes, a range at a time |
| --- | ---: | ---: |
| Held by the decoded table alone | 61.7 MB | none |
| Held by the finished answer | 78.9 MB | 18.7 MB |
| Most held, with a collection forced | 118.3 MB | 25.4 MB |
| Most held, without one | 124.2 MB | 35.9 MB |
| Time | 2.2 s | 2.3 s |

## The answer, before and after

The local app in workerd answered three stored files on the old code and on the new: `items_messy.csv` (106,760 bytes),
a workbook (3,726 bytes) and a file of 3,000 rows and 200 columns (17,115,612 bytes). Each body is the same, byte for byte,
and so is the refusal for an import that is not there.

One header differs. The old answer had `content-length`. The new one is sent with `transfer-encoding: chunked`, because
workerd sends a streamed body so. Nothing in the app reads the length of this answer.

## Not measured

- The app in the Workers runtime against its memory limit. These readings are of Node.
- A deployed Worker.

## What keeps it right

- A test compares the route's body with the JSON `StagedTable` itself writes, for a workbook with notes, a file without
  any, and a file read in several ranges. It passed on the old code too.
- A test reads three ranges and fails when a second one is asked for before the first is finished.
- The rows are counted as they are written. A file with more than 50,000 is refused, as `StagedTable` refused it.
- An import removed during the read is answered as gone, never as an empty or shorter file. The same cases run for
  `table` and for `tableJson`.
- The store keeps `table`, which the download of the file reads.
