---
type: Brief
title: Brief
description: "A data table derived from the model, as the experiment built it: an adapter turns a row's schema into the pruned OSDK port's metadata, a three-level match picks each column's cell, filter, formats, totals and groupings, a query held as data is run over held rows by an interpreter of our own, today's table's components draw it, a table's definition is a checked schema, and a value edits in its cell; next the held-row lists move onto it, then Items with the query compiled to SQL."
---

# Brief

The experiment is done. It built the five slices this brief planned, then the definition as a schema and editing a
value in its cell, in `scratchpad/experiments/data-table` ([NOTE.md](../../scratchpad/experiments/data-table/NOTE.md)
is its record). What it taught is written back here, and the brief is put to Benjamin to confirm that it matches
before a goal is seeded. Every rule below cites its decision, in [decisions/](decisions/) or, for those a person sees
directly, in the root's `decisions/`; what the experiment showed cites the section of NOTE.md that records it.

## Problem

A list in this app is written column by column. The Items page's columns say by hand a label, a type, a filter
variant, its options, a cell and a format, all of which the row's schema already knows
([report 02](research/02-the-tables-we-have.md)). The table underneath is the tablecn data table on TanStack Table:
24 files, 6,439 lines, with 493 of them bridging its state to atoms and the URL. It filters, sorts and pages. It
does not group, total, derive a column from a type, or show how many rows a filter would leave.

The pattern Benjamin is after is in Palantir's OSDK: a table and a filter list derived from an ontology's metadata,
with aggregations for the counts ([report 04](research/04-osdk-table-and-filter-list.md)). OSDK's own components
stop short of it in three places: a cell's value is `unknown`, nothing proves every type is handled, and a
property's value format never reaches the cell. Its table has no grouping and no totals. The Signalt table is the
reference for its interactions, and it too has no grouping and no facet counts
([report 03](research/03-the-signalt-table.md), [report 06](research/06-the-signalt-table-seen.md)).

Benjamin has ported OSDK's core API to Effect Schema: 67,756 lines in 31 concepts
([report 01](research/01-the-osdk-port.md)). It describes and checks filters, orderings, aggregations and groupings
against a property's type. It runs none of them, and 39% of it is media, geo, time series, agents and actions a
table never reads. `@alchemy.run/domain`, which the model is written in, gives a paged query a row schema and a view
a state schema, and no common way to sort, group, total or count
([report 05](research/05-alchemys-read-side.md)).

## Appetite

The experiment was planned as five pull requests of about a day each. It ran longer: after slice 2 Benjamin rejected
its own controls as a loss against today's table, and the table was rebuilt on today's components
([decision](decisions/2026-12-04-todays-components-our-engine.md)); then he asked for editing in a cell and for a
table's definition to be data, which added two slices. All of it was built and checked between 2026-12-04 and
2026-12-05 (the packet's Trail).

Two goals follow, the first able to stop without the second. The first moves the held-row lists onto the new table;
the second moves Items, with the query compiled to SQL, once alchemy-domain's move 4 opens
([decision](decisions/2026-12-04-held-row-lists-first-items-second.md)).

## Sketch

```text
a row's Effect Schema  (an Alchemy paged query's row, a view's state, or a list that holds its rows)
      |  the adapter: the only code that reads a schema or knows Alchemy.
      |  It refuses a field it cannot type, naming it.
      v
metadata  (ObjectType: each property with its DataType, its named value type, its ValueFormat)
      |  a TableDefinition, checked against it: the columns, how each is drawn, its format parameters,
      |  what it removes, whether it edits, and how the table opens
      |  the match, three levels, the most specific winning:
      |    a property (one table)  >  a named value type (its owner, once)  >  a DataType (the kit, exhaustive)
      v
today's table's components  (toolbar, faceted and range filters, headings, cells, totals, group rows, cards, editors)
      |  what the person chooses
      v
a table query, as data  (where: the tagged filter tree; order by; group by; aggregate; search)
      |  a source runs it: over held rows in the browser now, compiled to SQL in the second goal
      v
rows, groups with subtotals, totals, facet counts, coverage
      |  an edit in a cell, sent at the revision its editor opened on
      v
the source's write side  (one store, written only by the write service)
```

The rules:

- **The port's metadata is in the middle.** The table reads `ObjectType` and never a schema or an Alchemy block
  ([decision](decisions/2026-12-04-port-metadata-in-the-middle.md)).
- **The table's core of the port only.** Foundry's wire, transport and the concepts a table never reads are gone
  ([decision](decisions/2026-12-04-the-tables-core-only.md)); the port was pruned from 67,756 lines to 10,865 (the
  packet's Trail).
- **The match has three levels**, a kit is a value passed in, never a global registry
  ([decision](decisions/2026-12-04-three-levels-of-match.md)).
- **A field the adapter cannot type is refused by name**, never shown as a guess
  ([decision](decisions/2026-12-04-refuse-naming-the-field.md)); a nested value keeps its identity and its column is
  reported, not drawn ([decision](decisions/2026-12-04-a-nested-value-keeps-its-identity-and-is-reported.md)).
- **A table's columns are the fields it names**; the rest of a column is derived
  ([decision](decisions/2026-12-04-only-the-fields-a-table-names.md)). A table may add a derived property, by a
  registered name, or take it from the view's row
  ([decision](decisions/2026-12-04-a-derived-property-is-named-or-comes-from-the-views-row.md)).
- **A table's definition is a schema, with the builder on top.** One `TableDefinition` value holds the columns and
  how the table opens; one check holds it against a row's metadata and returns every problem by column; a reader
  makes one from annotations on a row schema. Nothing is stored
  ([decision](decisions/2026-12-04-a-tables-definition-is-a-schema-with-the-builder-on-top.md),
  [opening](decisions/2026-12-04-how-a-table-opens-is-part-of-its-definition.md),
  [named cells](decisions/2026-12-04-a-named-cell-declares-the-fields-it-reads.md)).
- **Each of the thirteen data types drives its filters, its cell, every format that applies and its metrics**
  ([decision](decisions/2026-12-04-thirteen-types-every-format-and-metric.md),
  [formats](decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md)); a column
  inherits the operations its value type offers
  ([decision](decisions/2026-12-05-a-column-inherits-its-types-offers.md)).
- **The query is the port's tagged tree, run by our interpreter**
  ([decision](decisions/2026-12-04-the-ports-tree-with-our-own-interpreter.md)).
- **A core of our own, in atoms**, with no TanStack Table under it
  ([decision](decisions/2026-12-04-a-core-of-our-own-in-atoms.md)); a long list is windowed by a pure rule of our
  own, not `@tanstack/react-virtual`, which that decision had named
  ([decision](decisions/2026-12-04-a-long-list-is-windowed-by-a-rule-of-our-own.md)).
- **Today's components, our engine.** The table looks as today's does and loses nothing; where Signalt's
  interactions differ from a control today's table has, today's is kept; the page footer is the one part that goes
  ([decision](decisions/2026-12-04-todays-components-our-engine.md),
  [footer](../../decisions/2026-12-04-the-page-footer-is-the-one-part-that-goes.md)).
- **A facet's count is the rows the other filters leave**
  ([decision](../../decisions/2026-12-04-a-facet-counts-the-rows-the-other-filters-leave.md)).
- **Exact groups, nested, with subtotals; the totals row covers every filtered row**
  ([decision](decisions/2026-12-04-exact-groups-nested-with-subtotals.md)).
- **One scrolling list, no numbered pages**
  ([decision](../../decisions/2026-12-04-a-long-list-is-one-scrolling-list.md)).
- **A value edits in its cell**, which replaces "nothing that writes" as far as editing goes
  ([decision](decisions/2026-12-04-the-table-edits-a-value-in-its-cell.md)). A column edits only when its table says
  so; five data types have an editor
  ([decision](../../decisions/2026-12-04-five-data-types-edit-in-the-first-editing-slice.md)); a person with the
  editor role edits ([decision](../../decisions/2026-12-04-the-editor-role-edits-a-cell.md)); the editors are the
  DataGrid's, carried over ([decision](decisions/2026-12-04-the-editors-are-the-datagrids-carried-over.md)).

### The design, as built

Schemas first, then the service contracts, then the implementation.

**Schemas.** Kept from the port, pruned: `DataType`, `Value`, `ValueType`, `ValueFormat`, `Property`, `ObjectType`,
`Identifier`, `Filter`, `Aggregation` (metrics, the median among them, and the exact grouping), the ordering and the
page. New, each read in NOTE.md:

| Schema | What it holds |
| --- | --- |
| The table query | the filter tree, the orderings and a search text |
| `TableView`, `ColumnView`, `ColumnLayout` | the columns' order, widths, hidden and pinned columns, the calculation under each column, coverage and type icons |
| `Facet` | a property's values with the rows the other filters leave, and a "Not set" count |
| The totals (`table/Totals.ts`) | a calculation per column and what comes back: a value held exactly, Not set, Mixed units, Out of range |
| `UntypedField`, `ColumnProblem` | a field the adapter refused, with its reason; a column it cannot draw |
| `TableDefinition` | the row it is for, where its state is kept, its derived properties by name, its columns (label, drawing, format parameters, removals, access, opening) and the table's opening |
| `DefinitionProblem` | every problem a check finds, each naming its column |
| `CellEdit`, `SavedEdit`, `EditLog`, `SaveRefused` | an edit, a saved one, this visit's log, and the five ways a save is refused |

**Service contracts.** The adapter (`Metadata.fromSchema`, `Metadata.fromQuery`); the source's read side
(`TableSource`: `rows`, `facets` and `summary`); the definition (`checkDefinition`,
`Table.fromDefinition`, which answers a `Result`, and `definitionFromAnnotations`); the write side, a `TableWrite`
contract, which the experiment's `ItemsWrite` answers over one held store
([decision](decisions/2026-12-04-one-store-written-only-by-the-write-service.md)).

**The interpreter**, pure functions over held rows: evaluate a filter, compare for an ordering, group, calculate
exactly per data type, count a facet, measure coverage, window a long list, hold an edited row in place.

**The primitives** are today's thirteen compositions carried over with narrow contracts in place of TanStack's
([report 07](research/07-parity-with-todays-table.md)), with what the experiment adds: the totals row, group rows,
the Format menu, type icons, the cell editors and the line under the toolbar.

### What each slice proved

1. **Derived.** The real `StoredItem` derives; the adapter refuses one field, stocking, by name, and every cell of
   both samples draws, 155 rows and 25, with no mismatch
   ([NOTE.md, What was found](../../scratchpad/experiments/data-table/NOTE.md#what-was-found)).
2. **Asked.** The query is run over held rows by our interpreter and agrees on screen with a hand-computed oracle of
   22 queries on the messy sample (the packet's Trail). Its own controls were then replaced by today's components;
   with nothing chosen, the derived Items table reads as today's in all 155 rows and 15 columns
   ([report 09](research/09-parity-checklist.md)).
3. **Counted.** Faceted filters with the rows the other filters leave, and the coverage line under the headings
   ([NOTE.md, Rework step A](../../scratchpad/experiments/data-table/NOTE.md#rework-step-a-the-first-look)).
4. **Totalled.** A totals row with exact arithmetic per data type and the median; nested exact groups with
   subtotals; relative date ranges (NOTE.md, Build 2 steps B and C).
5. **Handled.** Moving, pinning and resizing a column, all kept in the address; one Tab stop and arrow keys through
   the cells; 15,035 rows drawn by the window; cards on a phone (NOTE.md, Build 3 steps A to C and "Decided, the
   fourth round").
6. **The definition as a schema.** Items and Every type both open from a checked definition; a definition made from
   annotations reads the same cells, labels, filters and opening as the builder's, over all 155 and 25 sample rows
   ([NOTE.md](../../scratchpad/experiments/data-table/NOTE.md#the-definition-as-a-schema)).
7. **Editing a value in its cell.** On the Derived tab an editor edits Items' eight columns: a save, a refusal in
   Items' words, a conflict with both values, a gone item, undo along this visit's own writes, and an edited row held
   in place under a filter, a sort and a grouping were each seen on screen; a viewer sees nothing new, and a phone's
   card does not edit
   ([NOTE.md](../../scratchpad/experiments/data-table/NOTE.md#editing-a-value-in-its-cell),
   [report 09, rows E1 to E9](research/09-parity-checklist.md#rows-editing-in-a-cell-adds-or-changes)).

## Rabbit holes

Each the draft named, met or still standing, and those the experiment found:

- **Pruning is deleting, not rewriting.** Met: the port was cut to the table's core and changed in place only where
  the table needed it ([NOTE.md, What was tried](../../scratchpad/experiments/data-table/NOTE.md#what-was-tried));
  the folder reaches a branch copied whole, and additions to `@beep/schema` stay Benjamin's
  ([decision](decisions/2026-12-04-the-experiment-folder-is-copied-whole.md)). Bringing it to the package laws waits
  for graduation.
- **The decoded side.** Met. The adapter types what the browser holds: an integer is a safe integer
  ([decision](decisions/2026-12-04-integer-is-a-safe-integer.md)), a value type is known by its identity, checked at
  run time ([decision](decisions/2026-12-04-a-value-types-identity-is-checked-at-run-time.md)), and the catalog's day,
  which `main` changed to an instant at midnight UTC, is read by its schema's identity as the day written (NOTE.md,
  "main's day as an instant") and shown year-month-day
  ([decision](../../decisions/2026-12-04-a-day-in-a-table-reads-as-written.md)). Money is read exactly from its
  digits: "1.005" in Unit cost reads 1.005 (NOTE.md, "Editing a value in its cell").
- **Sums.** Met. Decimals are summed exactly by their stated precision and whole numbers as safe integers; a
  calculation skips blanks ([decision](../../decisions/2026-12-04-a-calculation-skips-blank-values.md)); an average of
  money is rounded half to even to the column's own decimals, four for a unit cost
  ([decision](../../decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md)); an average of whole
  numbers shows two decimals ([decision](../../decisions/2026-12-04-an-average-of-whole-numbers-shows-two-decimals.md));
  a Float or Double total shows the digits its type keeps
  ([decision](../../decisions/2026-12-04-a-float-total-shows-the-digits-its-type-keeps.md)); a column in mixed units
  totals "Mixed units" ([decision](../../decisions/2026-12-04-a-total-adds-only-like-with-like.md)). Still standing:
  a sum of money reads every digit ("Sum $20,580.0011"), and whether a total takes its column's format's decimals was
  not checked (NOTE.md, "Known and not yet fixed").
- **Sorting.** Met: a blank sorts last both ways
  ([decision](../../decisions/2026-12-04-a-blank-sorts-last-both-ways.md)); text sorts in the person's language in the
  held lists ([decision](../../decisions/2026-12-04-text-sorts-in-the-persons-language.md)); a code sorts by the words
  shown ([decision](../../decisions/2026-12-04-a-code-sorts-by-the-words-shown.md)); a list column does not sort
  ([decision](../../decisions/2026-12-04-a-list-column-does-not-sort.md)). Still standing: the Items page's SQL keeps
  NOCASE until its own goal.
- **A grid from nothing.** Met: a plain table with arrow keys, not an ARIA grid
  ([decision](decisions/2026-12-04-a-plain-table-with-arrow-keys-not-a-grid.md)); headings with a menu move and pin,
  and every column resizes
  ([decision](../../decisions/2026-12-04-headings-with-a-menu-move-and-pin-and-every-column-resizes.md)); a list of
  more than 500 rows draws only the rows near the view
  ([decision](../../decisions/2026-12-04-a-list-over-500-rows-draws-only-the-rows-near-the-view.md)); a phone's cards
  are not windowed, and the cost is recorded: 15,035 cards on the long sample, the first after 6.2 s
  ([decision](../../decisions/2026-12-04-a-phones-cards-are-not-windowed-and-the-cost-is-recorded.md)). Still standing:
  five faults NOTE.md lists as known and not yet fixed (Deferred, below).
- **Words.** Partly met: a field's title is shown as written
  ([decision](decisions/2026-12-04-a-fields-title-is-shown-as-written.md)), and a code reads in its owner's words
  ([decision](../../decisions/2026-12-04-a-code-reads-in-its-owners-words.md)). Still standing: a default label is
  built as the field's name in sentence case, and labels do not yet go through the locale catalogs.
- **The filter tree in the URL.** Met: the query and the view are kept in the address, written only where they differ
  from the opened view; a part it cannot read is refused with a note and the rest still reads (NOTE.md, Build 2 step B
  and Build 3 step A); a key a link says twice reads the first
  ([decision](../../decisions/2026-12-04-a-key-a-link-says-twice-reads-the-first.md)).
- **`ui-grammar` steps on the Items editor and the Activity imports list.** Met: that goal is done
  ([goals/ui-grammar](../../goals/ui-grammar/SPEC.md)).
- **Found: a save through the query.** A save on the long sample takes about a second, because every save collects
  the selected sample's pages again through the query; Benjamin chose to leave it
  ([decision](../../decisions/2026-12-05-a-save-on-the-long-sample-takes-about-a-second-through-the-query.md)).
- **Found: the undo chain cannot tell its own write from someone else's same value.** If someone else stores the very
  value typed exactly one revision on, the log takes it as this visit's; telling them apart needs a source that says
  whether it wrote (NOTE.md, "Differences from the report").

## No-gos

- No SQL in the first goal, and the Items page is not touched before the second goal.
- No selection, drag select or context menu
  ([decision](decisions/2026-12-04-the-table-edits-a-value-in-its-cell.md)); the `DataGrid` stays
  ([decision](decisions/2026-12-04-list-tables-first.md)).
- Nothing edits in place on a phone's card
  ([decision](../../decisions/2026-12-04-nothing-edits-in-place-on-a-phones-card.md)).
- The review region does not move in either goal.
- No grouping by a date period, a numeric range or a list column
  ([decision](../../decisions/2026-12-04-no-grouping-by-a-list-column.md)); no histograms
  ([decision](decisions/2026-12-04-median-and-relative-dates-come-back.md)); no pivot, no saved views, no stored
  definitions, no live updates.
- No Foundry wire, transport or ontology explorer.
- No TanStack Table and no `@tanstack/react-virtual` under the new table, no global registry, none of Signalt's
  stylesheet.

## Map

| Part | Where | Stands on |
| --- | --- | --- |
| The experiment (done) | `scratchpad/experiments/data-table` | The pruned port, the adapter, the kit, the interpreter, the definition and its check, the write side and the editors, today's compositions carried over; Items on the Derived tab, a column of each data type on the Every type tab, today's table on the "Today's" tab. Its record is NOTE.md, its parity [report 09](research/09-parity-checklist.md) |
| Goal `data-table` | The packages the experiment graduates into: the schemas, `DefinitionProblem`, the annotations and their augmentation in a package of schemas only, with no React, so a contract package can annotate its rows; the kit, the registries, `checkDefinition` and the primitives on the web side ([report 10, section 8](research/10-the-definition-as-a-schema.md#8-what-moves-at-graduation); [decision](decisions/2026-12-05-the-table-graduates-into-a-schemas-package-and-a-table-package.md)). The port's concept names are kept ([decision](decisions/2026-12-05-the-ports-concept-names-are-kept.md)); `CalendarDay` in `@beep/schema` carries the day's brand, in a step of its own ([decision](decisions/2026-12-05-the-day-brand-moves-into-beep-schema.md)) | The experiment's code, made with `bun run beep create-package`. First slice: the People list, `packages/access/web/src/People`, a `ListTable` over held rows today. Then the Result and Match steps, `packages/catalog/web/src/Result` and `Match`, each a `RecordsTable` today. A held list has no block, so its default table is an annotation on its row ([report 10, section 8](research/10-the-definition-as-a-schema.md#8-what-moves-at-graduation)). The goal carries editing with the table: the editing decision rejected waiting for Items partly because the first goal would then ship a table that cannot edit ([decision](decisions/2026-12-04-the-table-edits-a-value-in-its-cell.md)); People, Result and Match read only until a later decision marks a column of theirs ([decision](decisions/2026-12-05-the-first-goal-carries-editing-and-its-lists-read-only.md)) |
| Goal `data-table-items`, later, when `data-table` is done and move 4 of alchemy-domain opens | `packages/catalog` | `TableSource.remote` and the query compiled to SQL: NET-NEW, replacing the filter and facet SQL of `packages/catalog/host/src/ItemStore.adapter.ts`. The `ItemsPage` query: NET-NEW (alchemy-domain move 4); its row carries Active and Discontinued, so the Items definition's derived properties go ([report 10, section 8](research/10-the-definition-as-a-schema.md#8-what-moves-at-graduation)). The real save path, an `ItemsWrite` over the catalog API's item edit; Items' own field codecs in place of the experiment's copies; who may edit from the session; Items keeps its edit icon and form on every width ([decision](../../decisions/2026-12-04-items-keeps-its-edit-icon-and-form-when-cells-edit.md)); the activity record of an edit, the server's ([report 11, section 9](research/11-editing-in-a-cell.md#9-what-waits-for-the-items-goal)). The Items page and its assistant: existing |
| Later, when a list needs it | | The review region on the new table; selection and bulk actions; bucketed groups; saved views and a store of definitions, with the stored reader's three questions ([report 10, section 6](research/10-the-definition-as-a-schema.md#6-what-it-does-not-do)); windowed cards; the old data table removed once nothing uses it |

## Deferred

Answered since the draft and dropped: which calculation a column shows before a person chooses one (none: the row
count only, [decision](../../decisions/2026-12-04-the-totals-row-starts-with-nothing-chosen.md)), where blanks sort
and how text is ordered in a held list, and whether a number box reads "1,000"
([decision](../../decisions/2026-12-04-a-number-box-reads-plain-digits-only.md)).

Still open, each asked when its step is reached:

- Where a column's label comes from when neither a title nor the table gives one (built: the field's name in sentence
  case), and how it is said in Spanish (the first goal's first step).
- Whether the table becomes an ARIA grid now that its cells edit: the plain-table decision names editing as the time
  to decide again ([decision](decisions/2026-12-04-a-plain-table-with-arrow-keys-not-a-grid.md)).
- Which column of People, Result or Match edits, if any: they read only until a decision marks one ([decision](decisions/2026-12-05-the-first-goal-carries-editing-and-its-lists-read-only.md)).
- Whether the search box gets a contract free of TanStack (asked in slice 2; NOTE.md, "After review").
- How the Items page's SQL reaches the order of text in the person's language (the second goal).
- Whether an item's first edit in a cell says that it can then no longer be taken back with its import (the second
  goal; [report 11, section 9](research/11-editing-in-a-cell.md#9-what-waits-for-the-items-goal)).
- The day a list's page links stop opening a page, and the day Items' facet counts change (each list's own step).

Built as provisional, settled by no decision (NOTE.md, "Still provisional"):

- A filter's "less than" and "greater than" on text use the sort's collator.
- Under a facet, only a condition every leaf of which names the property is the facet's own choice.
- How a nested value is drawn: as a count or as "not shown", until the cells' step.
- A column the definition pins offers no Pin, Unpin or Move, and no column moves past it.
- Rows are drawn ten lines past the view each side (a tuning value).
- A heading's sort replaces the sort unless the column is in it (R19).
- "Is any of" only where a property lists its values, "is not set" only where a blank can occur (R20, R21).
- The text conditions are not offered on a property that lists its values (R29).
- `aria-sort` sits on the first sort key's heading only.
- A range needs both ends.
- A missing required value reads "Missing, and it is required".

Known and not yet fixed (NOTE.md, "Known and not yet fixed"):

- A let-go column's resize handle says a width outside its range, and its first key press jumps to the range's end.
- A hidden held column can be named in the note when pins are let go.
- The room for pins is measured about 256 px short, for a sidebar the experiment's page does not draw.
- A total of money reads with four decimals; whether a total takes its column's format's decimals is unchecked.
- Move right from a heading's menu passes hidden columns and reorders them in the whole order.
- The undo chain takes someone else's write of the very value, one revision on, as this visit's own.
