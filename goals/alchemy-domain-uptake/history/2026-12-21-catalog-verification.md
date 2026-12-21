---
type: History
title: "Catalog verification and a fresh import on December 21"
description: "The committed catalog lock passed verification. The Result screen, Items and both D1 tables agreed on 155 items."
---

# Catalog verification on main

At `1bbbcffe89`, `bun run --cwd packages/catalog/domain verify` passed in 336.93 seconds.
The package moved from `model` to `domain` in `f9b945f64f`. The
[verification test](../../../packages/catalog/domain/test/Catalog.verify.test.ts) checks that no rule was
relocked. The [committed lock](../../../packages/catalog/domain/test/Catalog.lock.json) stayed at Git blob
`386949cacc9f84556275c09ca19d18c3f5a7276d` and the checkout stayed clean.

## Fresh import after the move 5 changes

On the same commit, `bun run beep app journey import-series` started a disposable local site.
Chromium 159 opened Items in a separate browser before and after the first import. The run was
`run-IwYCDM` and the original sample record was `original/run-iaGnua/record.json`.

| Observation | Count |
| --- | --- |
| Before import | Items, item and itemRow all zero |
| Review of items_messy.csv | 200 rows, 155 ready, 24 needing a decision and 21 impossible to import |
| Confirm | Import 155 items |
| Result | 155 imported, 45 skipped, zero already there |
| Separate Items browser | 155 items with no reload |
| D1 after Confirm | 155 items and 155 projected rows, with 155 distinct SKUs matching the source positions |

The [move 4 query](2026-12-20-move-4-live.md#one-fresh-import) ran read-only against this checkout's D1,
alongside counts of both tables and distinct matching SKUs. During the write, the projection had 64 rows
before the item table filled, then 128 when the item table had 155. All four counts reached 155 before
the second upload. The Result record had no page problems or count differences.

This checks the current combined implementation. The [move 5 audit](2026-12-15-move-5-close.md)
tracks the separate requirements for individual inventory items.

The rest of the journey passed. Two more uploads took Items to 310 and 465. A fourth took it to 620.
Taking back that last import removed 155 items, left 465 and preserved the original identity of TJF-4602.

The packet update passed `bun run beep docs check` across 3,783 documents.
