---
status: open
started: 2026-12-04
template: screen
libraries:
---

# Data table

Can a data table derive its columns and behavior from a real inventory row model? See the
[exploration packet](../../../explorations/data-table/BRIEF.md).

## What was tried

`ScratchItems` is a paged Alchemy query whose row schema is the catalog's `StoredItem`. It runs on Alchemy's in-memory
host. Both public inventory samples go through the app's spreadsheet reader and pure import review, with the app's
configured rule-fix mode. The experiment keeps the Ready rows and adds deterministic sample IDs and creation metadata before decoding them as `StoredItem`.

The screen starts on `items_messy.csv`. Switch files with the sample buttons. It counts the query results and lists
the first ten SKU and name pairs in file order.

## What was found

The review gives 155 Ready rows from `items_messy.csv` and 25 from `items_clean.csv`.

Run `bun run beep scratch test data-table` for the sample and query tests. Run `bun run beep scratch serve` and open
`/experiments/data-table/` at the local address Vite prints.
