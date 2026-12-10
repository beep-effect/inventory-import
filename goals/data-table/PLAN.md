---
type: Plan
title: "data-table, plan"
description: The steps of the data-table goal, from the schemas package and the branded day to People, Result and Match on the new table and the experiment's end, with their status.
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance; the
[brief](../../explorations/data-table/BRIEF.md) gives the sketch and the design as built. One pull request a step,
each from `main` as it then is and naming `goals/data-table`. Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | The schemas package: `@beep/table-schema`, made with `bun run beep create-package table-schema --family foundation --kind modeling`; the pruned port from `scratchpad/experiments/data-table/core`, `TableDefinition`, `DefinitionProblem`, `DefinitionNote`, the table's other schemas, `ColumnAnnotation`, `TableAnnotation` and their `effect/Schema` augmentation moved in, written to every law; the experiment's tests of those files moved with them. Asks where a column's label comes from and how it is said in Spanish | CI green on the pull request with the moved tests; the command quoted in the body; no `react` in its `package.json` | — | done [history](history/2026-12-09-step-1-what-moved.md) |
| 2 | The day's brand: `CalendarDay` in `@beep/schema` carries it, as a source patch in `vendor.json` with its reason; every place that passes a plain string for a day is fixed; the schemas package imports `CalendarDay` and its own `Day` goes | a type test refusing a plain string; `bun run beep vendor check` and CI green; `rg` finds no `Day` brand in the schemas package | 1 | done [history](history/2026-12-09-step-2-what-changed.md) |
| 3 | The table package: `@inventory/data-table`, made with `bun run beep create-package data-table --family ui-system --layer library`; the adapter, the kit, `NamedCell`, the registries, `checkDefinition`, `Table.fromDefinition`, `definitionFromAnnotations`, the interpreter, `TableSource` and `TableWrite`, today's thirteen compositions as primitives, and the editing code (editors, edit log, hold in place) moved in with their tests. Asks whether the table becomes an ARIA grid now that its cells edit, and whether the search box gets a contract free of TanStack | CI green with the moved tests; the command quoted; no TanStack Table or `@tanstack/react-virtual` in its `package.json` | 2 | done [history](history/2026-12-09-step-3-what-moved.md) |
| 4 | People on the new table, read only: its default definition an annotation on its row schema, checked; `ListTable` no longer imported there. Asks the day its page links stop opening a page | a `checkDefinition` test with no problem; a test that no column edits; seen on the preview beside `main` at 1440 by 900 and 390 by 844, the column menu, a facet count, the totals row, a grouping and the Format menu each used and written down; Enter, F2 and a double-click open nothing | 3 | doing [history](history/2026-12-09-step-4-people.md) |
| 5 | Result on the new table, read only, as step 4 for `packages/catalog/web/src/Result` in place of `RecordsTable` | as step 4, and a fresh import of the messy sample whose five outcomes add up to the rows in the file and match `main`, read on screen | 4 | doing [history](history/2026-12-10-step-5-result.md) |
| 6 | Match on the new table, read only, as step 4 for `packages/catalog/web/src/Match` in place of `RecordsTable` | as step 4 | 5 | doing [history](history/2026-12-10-step-6-match.md) |
| 7 | The provisional rules and known faults these lists meet: each of the brief's Deferred "Built as provisional" (eleven) and "Known and not yet fixed" (six) is checked against People, Result and Match; each one met is asked of Benjamin and answered in a decision file, or fixed with a test; each one not met is said with the reason (the undo chain's fault, for one, needs a list that edits) | the list below filled, one line each, each line a decision file, a pull request with its test, or "not met" with the reason; CI green | 6 | doing [history](history/2026-12-10-step-7-provisional.md) |
| 8 | The experiment ends: `bun run beep scratch graduate data-table --to packages/foundation/ui-system/data-table --learned "<one line>"` once nothing in the folder is still to move; what only the second goal needs (the Items definition, `ItemsWrite`, the Derived, Every type and Today's tabs) is named with the commit whose history holds it, as `docs/scratchpad.md` asks of an ended experiment; `docs/kit.md` names the new table for a list; the closing note lists the old table's users left | `scratchpad/experiments/data-table/` absent; `bun run beep scratch list` shows it graduated; `bun run beep docs check` passes | 7 | todo |

## Open

- Nothing open before step 1. The packages are `@beep/table-schema` and `@inventory/data-table`
  ([decision](../../explorations/data-table/decisions/2026-12-05-the-packages-are-table-schema-and-data-table.md)).

## Step 7's list

Filled by step 7, one line for each rule or fault of the brief's Deferred: met by which list, and how it was settled.

- **Provisional 1 (text `<`/`>` uses sort's collator):** met by People, Result, and Match — [decision](../../explorations/data-table/decisions/2026-12-10-text-filter-orderings-use-the-sorts-collator.md).
- **Provisional 2 (facet drops only pure-property conditions):** met by People, Result, and Match — [decision](../../explorations/data-table/decisions/2026-12-10-only-a-pure-property-condition-is-a-facets-own-choice.md).
- **Provisional 3 (nested value drawing):** not met — none of `PeopleRow`, `ResultRow`, or `MatchRow` has a nested or list property.
- **Provisional 4 (definition-pinned column offers no Pin/Unpin/Move):** met by People (`name`, `email`) — [decision](../../explorations/data-table/decisions/2026-12-10-a-definition-pinned-column-stays-fixed.md).
- **Provisional 5 (overscan of 10 rows each side):** met by Result and People (>500 rows) — [decision](../../explorations/data-table/decisions/2026-12-10-windowed-tables-draw-ten-rows-past-the-view-each-side.md).
- **Provisional 6 (heading sort replaces unless column is in sort, R19):** met by People, Result, and Match — [decision](../../explorations/data-table/decisions/2026-12-10-a-headings-sort-replaces-the-sort-unless-the-column-is-in-it.md).
- **Provisional 7 ("is any of" on listed only; "is not set" on blankable only, R20/R21):** met by People, Result, and Match — [decision](../../explorations/data-table/decisions/2026-12-10-is-any-of-only-on-listed-and-is-not-set-only-where-blank.md).
- **Provisional 8 (no text conditions on listed properties, R29):** met by People (`role`), Result (`status`), and Match (`how`) — [decision](../../explorations/data-table/decisions/2026-12-10-text-conditions-are-not-offered-on-listed-properties.md).
- **Provisional 9 (`aria-sort` on first sort key only):** met by People, Result, and Match — [decision](../../explorations/data-table/decisions/2026-12-10-aria-sort-sits-on-the-first-sort-keys-heading-only.md).
- **Provisional 10 (range needs both ends):** met by People (`joined`) and Result (`row`) — [decision](../../explorations/data-table/decisions/2026-12-10-a-range-filter-requires-both-ends.md).
- **Provisional 11 (missing required value reads "Missing, and it is required"):** not met — `PeopleRow`, `ResultRow`, and `MatchRow` are schema-typed with non-optional required fields, so valid rows cannot lack a required value; fallback wording kept unratified.
- **Fault 1 (let-go column resize handle range):** met by People, Result, and Match — fixed in `HeldTable.component.tsx` and `TableView.rules.ts` (`resizeInRoom`) with test in `TableView.test.ts`.
- **Fault 2 (hidden held column named when pins are let go):** met by People (`email` pinned and hideable) — fixed in `TableView.rules.ts` (`heldInRoom` skips hidden columns) with test in `TableView.test.ts`.
- **Fault 3 (room for pins measured 256 px short for absent sidebar):** not met — People, Result, and Match all render inside `AppShell`, which draws that sidebar, so `contentWidth` matches the real room.
- **Fault 4 (money total reads with four decimals):** not met — none of People, Result, or Match has a money column.
- **Fault 5 (move right across hidden columns reorders hidden columns relative to passed shown column):** met by People, Result, and Match — fixed in `TableView.rules.ts` (`moveColumn` splice move) with test in `TableView.test.ts`.
- **Fault 6 (undo chain same-value collision one revision on):** not met — People, Result, and Match are read-only and never enter the edit undo chain.

## Log

- 2026-12-05. Seeded from the brief, which Benjamin confirmed matches, with placement, editing, names and the day
  brand decided the same night.
