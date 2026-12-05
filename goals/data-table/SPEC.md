---
type: Goal
title: "data-table"
description: "The data-table experiment graduates into two packages made with create-package, a schemas package with no React and a design-system library with the kit, the registries, checkDefinition, the primitives and the editing code; CalendarDay in @beep/schema carries the day's brand; and People, then Result and Match, move onto the new table, read only, looking as today's and doing more."
status: active
from: explorations/data-table
---

# `data-table`

Seeded on 2026-12-05 from the [data-table brief](../../explorations/data-table/BRIEF.md), which Benjamin confirmed
matches ([decision](../../explorations/data-table/decisions/2026-12-05-the-revised-brief-matches-and-the-goals-are-seeded-from-it.md)).
The brief holds the sketch, the design as built and the rabbit holes; the experiment's record is
[NOTE.md](../../scratchpad/experiments/data-table/NOTE.md), and its parity with today's table is
[report 09](../../explorations/data-table/research/09-parity-checklist.md). This goal is the brief's Map row for Goal
`data-table`; the Map's second goal, `data-table-items`, opens later, when this one is done and move 4 of
alchemy-domain opens. [PLAN.md](PLAN.md) has the steps.

## Objective

1. The experiment's code lives in two packages, each made with `bun run beep create-package`
   ([decision](../../explorations/data-table/decisions/2026-12-05-the-table-graduates-into-a-schemas-package-and-a-table-package.md)):
   - **the schemas package**, schemas only and no React: the pruned port (`DataType`, `Value`, `ValueType`,
     `ValueFormat`, `Property`, `ObjectType`, `Identifier`, `Filter`, `Aggregation`, the ordering and the page), the
     table's own schemas (the table query, `TableView`, `ColumnView`, `ColumnLayout`, `Facet`, the totals,
     `UntypedField`, `ColumnProblem`, `TableDefinition`, `DefinitionProblem`, `DefinitionNote`, `CellEdit`,
     `SavedEdit`, `EditLog`, `SaveRefused`), `ColumnAnnotation`, `TableAnnotation` and their
     `declare module "effect/Schema"` augmentation, so that a contract package can annotate its row schemas without
     importing React ([report 10, section 8](../../explorations/data-table/research/10-the-definition-as-a-schema.md#8-what-moves-at-graduation));
   - **the table package**, a design-system library: the adapter, the kit, `NamedCell`, the registries,
     `checkDefinition`, `Table.fromDefinition`, `definitionFromAnnotations`, the interpreter, the source's read and
     write contracts, today's thirteen compositions carried over as the primitives, and the editing code (the cell
     editors, the edit log, holding an edited row in place).
2. The port's concept names are kept: nothing is renamed by the move
   ([decision](../../explorations/data-table/decisions/2026-12-05-the-ports-concept-names-are-kept.md)).
3. `CalendarDay` in `@beep/schema` carries the day's brand; the schemas package imports it and defines no `Day` of
   its own; every place that passed a plain string for a day is fixed
   ([decision](../../explorations/data-table/decisions/2026-12-05-the-day-brand-moves-into-beep-schema.md)).
4. People (`packages/access/web/src/People`, a `ListTable` today), then Result and Match
   (`packages/catalog/web/src/Result` and `Match`, each a `RecordsTable` today) are drawn by the new table from a
   default definition annotated on their row schemas. Each looks as it does today and does more: the column menu,
   faceted filters with the rows the other filters leave, sorting, the totals row, groups with subtotals, the Format
   menu and the coverage line, as the Items table showed them in the experiment.
5. The three lists edit nothing: the editing code moves with the table, and no column of People, Result or Match
   edits until a later decision marks one
   ([decision](../../explorations/data-table/decisions/2026-12-05-the-first-goal-carries-editing-and-its-lists-read-only.md)).

## Non-goals

From the brief's No-gos, with what this goal leaves to the next:

- No SQL, and the Items page is not touched: `packages/catalog/web/src/Items` and
  `packages/catalog/host/src/ItemStore.adapter.ts` belong to `data-table-items`, with `TableSource.remote`, the
  `ItemsPage` query, the real save path and Items' editing cells.
- No column of People, Result or Match edits, and nothing edits on a phone's card
  ([decision](../../decisions/2026-12-04-nothing-edits-in-place-on-a-phones-card.md)).
- No selection, drag select or context menu; the `DataGrid` stays
  ([decision](../../explorations/data-table/decisions/2026-12-04-list-tables-first.md)).
- The review region does not move, and the old data table is not removed: it stays while anything uses it.
- No grouping by a date period, a numeric range or a list column; no histograms, pivot, saved views, stored
  definitions or live updates.
- No Foundry wire, transport or ontology explorer; no TanStack Table and no `@tanstack/react-virtual` under the new
  table, no global registry, none of Signalt's stylesheet.
- The Activity lists (`PastImports`, `ImportDecisions`), the audit events list and the gallery's jobs table stay on
  the old table; each moves when a decision names it.

## Constraints

- **Made, never copied.** Each package starts from `bun run beep create-package` with its family's flags
  ([new packages](../../docs/standards/new-packages.md)); the schemas package is a foundation library, the table
  package a design-system library (`--family ui-system --layer library`). The experiment's files then move in.
- **Schema first**, then the service contracts, then the implementation
  ([schema-first](../../docs/standards/schema-first.md)): the schemas package lands before the table package reads
  it.
- **Written to every law** when it lands in a package: identity, imports, no `throw`, duals, no `as`, the module
  shapes. Pruning is deleting, not rewriting; a change of behaviour on the way is a finding, said in the pull
  request, not a quiet edit.
- **The experiment's tests move with their code** and pass in hosted CI. No step runs tests on the workstation
  (Benjamin's rule while it stands); a step is checked by the pull request's CI run and a look on its preview.
- **`@beep/schema` is vendored**: the brand is a source patch recorded in its `vendor.json` with its reason, and
  `bun run beep vendor check` passes.
- **The import's rules hold on Result**: the five outcomes add up to the rows in the file, each number read back
  from what is stored, and every left-out row keeps its reason (`docs/standards/after-confirm.md`).
- **Look at it.** A list that moves is done when it was seen on screen beside today's, at 1440 by 900 and 390 by 844,
  and the pull request says what was typed and what was read.
- **Anything run is a command** ([commands-only](../../docs/standards/commands-only.md)).
- **One pull request a step**, each naming `goals/data-table`.

## Who uses the old table today

Found by searching for imports of `@inventory/ui/components/data-table/*`, `@inventory/ui/hooks/use-data-table`,
`@inventory/ui/ListTable.component` and `@inventory/ui/TableSearch.component` outside the UI package's own source on
2026-12-05. Step 4 searches again before it starts, and the closing note lists what is left.

| User | What it imports | This goal |
| --- | --- | --- |
| People, `packages/access/web/src/People` | `ListTable`, `ListColumn` | moves (step 4) |
| Result, `packages/catalog/web/src/Result` | `RecordsTable`, `RecordColumn` | moves (step 5) |
| Match, `packages/catalog/web/src/Match` | `RecordsTable`, `RecordColumn` | moves (step 6) |
| Items, `packages/catalog/web/src/Items` | `DataTable`, its toolbar, cards, pagination, faceted filter, column header, features and config, `useDataTable`, `TableSearch` | stays, for `data-table-items` |
| Activity, `packages/catalog/web/src/Activity` (`PastImports`, `ImportDecisions`) | `ListTable`, `ListColumn` | stays |
| Audit events, `packages/access/web/src/AuditEvents` | `ListTable`, `ListColumn` | stays |
| The review region, `packages/review/src/Region` and `Grid` | `useDataTable`, the faceted filter, view options, column header, `DataTableFeatures` | stays (it does not move in either goal) |
| The gallery's jobs, `apps/inventory/src/web/Gallery` | `RecordsTable`, `RecordColumn` | stays |

## Acceptance

- [ ] Both packages were made with `bun run beep create-package`: each step's pull request quotes the command it ran,
      and the command's parity test holds each package's files to its family.
- [ ] The schemas package depends on no React and imports nothing from the table package: its `package.json` names
      no `react`, and `rg 'from "react' <its src>` prints nothing.
- [ ] A contract package can annotate a row by importing the schemas package alone: People's, Result's and Match's
      default definitions are annotations on their row schemas, and the type-check passes.
- [ ] The port's concept names are unchanged: `rg` finds `ObjectType`, `Property`, `DataType` and `ValueType`
      exported by the schemas package under those names.
- [ ] The experiment's tests run in the two packages and pass in the step's CI run; each step's pull request lists
      any test of the experiment it did not move, with the reason.
- [ ] `CalendarDay` decodes to a branded day: a type test refuses a plain string where a `CalendarDay` is asked,
      `bun run beep vendor check` passes with the patch and its reason, and the schemas package declares no `Day`.
- [ ] `checkDefinition` returns no problem for People's, Result's and Match's definitions: a test for each.
- [ ] People, Result and Match each look as today's on screen and do more: seen at 1440 by 900 and 390 by 844, beside
      a screenshot of today's from `main`, with the same columns, rows, words and order on opening, and the column
      menu, facet counts, the totals row, a grouping and the Format menu each used once and written down.
- [ ] Result still tells the whole truth after Confirm: on a fresh import of the messy sample its five outcomes add up
      to the rows in the file and match what `main` shows, read on screen.
- [ ] No cell of People, Result or Match opens an editor: a test that their definitions mark no column to edit, and on
      screen Enter, F2 and a double-click on a cell open nothing.
- [ ] People, Result and Match import nothing from the old table: a search of their folders for the imports listed
      under "Who uses the old table today" prints nothing, and the plan's closing note lists the users left.
- [ ] The Items page is untouched: no pull request of the goal changes `packages/catalog/web/src/Items` or
      `packages/catalog/host/src/ItemStore.adapter.ts`.
- [ ] Every provisional rule and known fault of the brief's Deferred that People, Result or Match meets is settled:
      each has a decision file answered by Benjamin or a fix with its test, listed in the plan.
- [ ] The experiment has ended: `scratchpad/experiments/data-table/` does not exist and `bun run beep scratch list`
      shows `data-table` in the log, with where it went.
- [ ] `docs/kit.md` names the new table for a list, and `bun run beep docs check` passes.

## Benjamin's

- The names of the two packages (see "Open" in the plan), before step 1.
- Each question the brief's Deferred holds for a step is asked by dialog when that step is reached, and its answer is
  a decision file in the exploration's `decisions/`: where a column's label comes from and how it is said in Spanish
  (step 1); whether the table becomes an ARIA grid now that its cells edit, and whether the search box gets a
  contract free of TanStack (step 3); the day each list's page links stop opening a page (steps 4 to 6).
- Each provisional rule step 7 finds a list meets.

## Decisions

The decisions this goal carries, answered by Benjamin on 2026-12-05:

- [The revised brief matches, and the goals are seeded from it](../../explorations/data-table/decisions/2026-12-05-the-revised-brief-matches-and-the-goals-are-seeded-from-it.md)
- [The table graduates into a schemas package and a table package](../../explorations/data-table/decisions/2026-12-05-the-table-graduates-into-a-schemas-package-and-a-table-package.md)
- [The first goal carries the editing code, and its lists read only](../../explorations/data-table/decisions/2026-12-05-the-first-goal-carries-editing-and-its-lists-read-only.md)
- [The port's concept names are kept](../../explorations/data-table/decisions/2026-12-05-the-ports-concept-names-are-kept.md)
- [The calendar day's brand moves into @beep/schema](../../explorations/data-table/decisions/2026-12-05-the-day-brand-moves-into-beep-schema.md)
- [Range filters in toolbar order](../../explorations/data-table/decisions/2026-12-05-range-filters-in-toolbar-order.md)
- [A column inherits its type's offers](../../explorations/data-table/decisions/2026-12-05-a-column-inherits-its-types-offers.md)

The design it builds rests on the packet's earlier answers, each cited where the brief states its rule; the ones
that set this goal's shape:

- [List tables first](../../explorations/data-table/decisions/2026-12-04-list-tables-first.md) and
  [held-row lists first, Items second](../../explorations/data-table/decisions/2026-12-04-held-row-lists-first-items-second.md)
- [Today's components, our engine](../../explorations/data-table/decisions/2026-12-04-todays-components-our-engine.md)
- [The port's metadata in the middle](../../explorations/data-table/decisions/2026-12-04-port-metadata-in-the-middle.md)
- [A table's definition is a schema, with the builder on top](../../explorations/data-table/decisions/2026-12-04-a-tables-definition-is-a-schema-with-the-builder-on-top.md)
- [The table edits a value in its cell](../../explorations/data-table/decisions/2026-12-04-the-table-edits-a-value-in-its-cell.md)

`bun run beep docs packet explorations/data-table` lists every decision of the packet, the 54 in the root's
`decisions/` included.
