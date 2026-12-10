---
type: History
title: "Step 8: data-table experiment graduated and goal closed"
description: "Closing note for goals/data-table: scratchpad experiment graduated into @beep/table-schema and @inventory/data-table, Items-only experiment artifacts cited in git history at 901422e2ad, docs/kit.md updated, and remaining old-table users listed."
date: 2026-12-10
---

# Step 8: data-table experiment graduated and goal closed

## Experiment graduation

Ran:

```sh
bun run beep scratch graduate data-table \
  --to packages/foundation/ui-system/data-table \
  --learned "Schema-derived tables over pruned OSDK metadata graduated into @beep/table-schema and @inventory/data-table (People, Result, Match read-only); Items-only experiment code (Items definition, ItemsWrite, Derived/Every type/Today's tabs) stays in history at 901422e2ad."
```

`scratchpad/experiments/data-table/` (88 files) is deleted and recorded in `scratchpad/LOG.md`.

### Preserved in git history for `data-table-items` (commit `901422e2ad`)

The experiment files that only the second goal (`data-table-items`) needs — not moved into `@beep/table-schema` or
`@inventory/data-table` — remain recoverable from commit `901422e2ad`:

- The Items table definition and derived-property setup (`scratchpad/experiments/data-table/DataTable.data.tsx` and
  `scratchpad/experiments/data-table/DataTable.atoms.ts`)
- `ItemsWrite` and the experiment's in-memory write store (`scratchpad/experiments/data-table/ItemsWrite.*`)
- The experiment's three comparison tabs — Derived, Every type, and Today's — and their screen/test harness
  (`scratchpad/experiments/data-table/DataTable.screen.tsx`, `EveryType.*`, `NOTE.md`)

## Documentation updated

- `docs/kit.md` now names `HeldTable` (`@inventory/data-table`) with row annotations from `@beep/table-schema` for a
  list the page already holds (People, Result, Match).
- Updated broken links to the deleted `scratchpad/experiments/data-table/NOTE.md` in `goals/data-table/SPEC.md`,
  `explorations/data-table/BRIEF.md`, and `explorations/data-table/README.md` to cite commit `901422e2ad`.
- Marked Steps 1–8 `done` in `goals/data-table/PLAN.md` and checked off all acceptance criteria with `status: done` in
  `goals/data-table/SPEC.md`.

## Remaining users of the old table

Confirmed `packages/access/web/src/People`, `packages/catalog/web/src/Result`, and `packages/catalog/web/src/Match`
import nothing from `@inventory/ui/components/data-table/*`, `@inventory/ui/hooks/use-data-table`,
`@inventory/ui/ListTable.component`, or `@inventory/ui/TableSearch.component`. The remaining source users of the old
table are:

| User | What it imports | Disposition |
| --- | --- | --- |
| Items (`packages/catalog/web/src/Items`) | `DataTable`, `DataTableCards`, `DataTablePagination`, `DataTableToolbar`, `DataTableFacetedFilter`, `DataTableColumnHeader`, `DataTableFeatures`, `createDataTableConfig`, `useDataTable`, `TableSearch` | Stays for `data-table-items` |
| Activity (`packages/catalog/web/src/Activity`: `PastImports`, `ImportDecisions`) | `ListTable`, `ListColumn` | Stays until a decision names it |
| Audit events (`packages/access/web/src/AuditEvents`) | `ListTable`, `ListColumn` | Stays until a decision names it |
| Review region (`packages/review/src/Region` and `Grid`) | `useDataTable`, `DataTableFacetedFilter`, `DataTableViewOptions`, `DataTableColumnHeader`, `DataTableFeatures` | Stays (does not move in either goal) |
| Gallery jobs (`apps/inventory/src/web/Gallery`: `JobsReview`, `JobsTable`) | `RecordsTable`, `RecordColumn` | Stays until a decision names it |
