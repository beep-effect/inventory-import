---
type: History
title: "data-table, step 4: People on the new table"
description: What moved into @inventory/data-table for held lists, how People is wired on HeldTable, and what remains to implement and verify.
---

# Step 4: People on the new table

- Page links: a link that names `page` or `perPage` on a table without pages is set aside with a note via `AddressRead.refused` (`test/PageKeys.test.ts`; [decision](../../../explorations/data-table/decisions/2026-12-05-a-people-link-that-names-a-page-is-noted-and-the-rest-read.md)).
- Role select and Remove stay controls in their cells, not cell editors ([decision](../../../explorations/data-table/decisions/2026-12-05-peoples-role-select-and-remove-stay-controls-in-their-cells.md)); Enter, F2 and double-click open nothing.
- Moved the held-list table into `@inventory/data-table`: `HeldTable.rules.ts`, `HeldTable.atoms.ts`, `HeldLine.rules.ts`, `HeldTableMenus.component.tsx`, `HeldTable.component.tsx`, and `Timer.atoms.ts` (replacing `@inventory/ui/components/data-table/data-table-state`'s `oneTimer` in the filter menu, range filter and slider filter).
- People: `PeopleRow` in `@inventory/access-contract` with its table definition annotation, `PeopleCells.atoms.ts`, `PeopleTable.atoms.ts`, `PeopleTable.data.ts`, `PeopleTable.component.tsx`, and `PeoplePage.screen.tsx` drawing `HeldTable` (`ListTable` no longer imported in People).
- Decisions settled for step 4:
  - Redacted text is read as text by the table so email stays a searchable, sortable, filterable column ([decision](../../../explorations/data-table/decisions/2026-12-05-the-table-reads-a-redacted-text-as-text.md)).
  - People's Joined column reads as today ([decision](../../../explorations/data-table/decisions/2026-12-05-peoples-joined-reads-as-today.md)).
  - An empty search offers Show all ([decision](../../../explorations/data-table/decisions/2026-12-05-an-empty-search-offers-show-all.md)).
- Preview proof: to be verified on the pull request's hosted preview beside `main` at 1440x900 and 390x844 once CI builds it.
