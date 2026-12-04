---
type: Brief
title: Brief
description: "A data table derived from the model: an adapter turns a row's schema into the pruned OSDK port's metadata, a three-level match picks each property's cell, filter, totals and groupings, a query held as data is run over held rows first and by SQL later, and new React primitives draw it in the house style; proved in a scratchpad experiment, then moved under the held-row lists, then Items."
---

# Brief

A draft. It is not signed: the experiment comes first, and what it teaches is written back here before Benjamin is
asked whether the brief matches. Every rule below is a decision of 2026-12-04, in [decisions/](decisions/) or, for
the two a person sees directly, in the root's `decisions/`.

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
reference for look and feel, and it too has no grouping and no facet counts
([report 03](research/03-the-signalt-table.md), [report 06](research/06-the-signalt-table-seen.md)).

Benjamin has ported OSDK's core API to Effect Schema: 67,756 lines in 31 concepts
([report 01](research/01-the-osdk-port.md)). It describes and checks filters, orderings, aggregations and groupings
against a property's type. It runs none of them, and 39% of it is media, geo, time series, agents and actions a
table never reads. `@alchemy.run/domain`, which the model is written in, gives a paged query a row schema and a view
a state schema, and no common way to sort, group, total or count
([report 05](research/05-alchemys-read-side.md)).

## Appetite

One experiment of five pull requests, each a slice a person can see, each about a day; a slice that runs past two
days is reported and the rest waits. Then two goals, the first able to stop without the second. The first slice is
worth having alone: it shows whether a table can be derived from a real row with nothing written by hand but the
names of its columns.

## Sketch

```text
a row's Effect Schema  (an Alchemy paged query's row, a view's state, or a list that holds its rows)
      |  the adapter: the only code that reads a schema or knows Alchemy.
      |  It refuses a field it cannot type, naming it.
      v
metadata  (ObjectType: each property with its DataType, its named value type, its ValueFormat)
      |  the match, three levels, the most specific winning:
      |    a property (one screen)  >  a named value type (its owner, once)  >  a DataType (the kit, exhaustive)
      v
primitives  (a cell, a filter input, a facet list, a totals cell, a group row), in the house style
      |  what the person chooses
      v
a table query, as data  (where: the tagged filter tree; order by; group by; aggregate; search; a cursor)
      |  a data source runs it: over held rows in the browser now, compiled to SQL later
      v
rows, groups with subtotals, totals, facet counts, coverage
```

The rules:

- **The port's metadata is in the middle.** The table reads `ObjectType` and never a schema or an Alchemy block
  ([decision](decisions/2026-12-04-port-metadata-in-the-middle.md)). A typed layer keeps a known row's field names
  literal; a table whose columns are known only at run time is made from a metadata value.
- **The table's core of the port only.** Property, DataType, Value, ValueType, ValueFormat, Filter, Aggregation,
  ordering, page, ObjectType and Identifier stay; Foundry's wire, transport and the nine concepts a table never
  reads go ([decision](decisions/2026-12-04-the-tables-core-only.md)).
- **The match has three levels.** One exhaustive match over `DataType` in the kit, a refinement for a named value
  type said once by its owner, an override for one property on one screen. A kit is a value passed in, never a
  global registry ([decision](decisions/2026-12-04-three-levels-of-match.md)).
- **A field the adapter cannot type is refused by name**, never shown as a guess
  ([decision](decisions/2026-12-04-refuse-naming-the-field.md)).
- **A table's columns are the fields it names**, in one typed line; label, type, format, filter, sort, totals and
  grouping are derived ([decision](decisions/2026-12-04-only-the-fields-a-table-names.md)).
- **The query is the port's tagged tree, run by our interpreter.** Text "contains", "starts with" and "ends with"
  are added as leaves ([decision](decisions/2026-12-04-the-ports-tree-with-our-own-interpreter.md)).
- **A core of our own, in atoms.** The query and the view are schemas held in atoms, the URL codec is derived from
  them, and `@tanstack/react-virtual` draws the rows. TanStack Table is not underneath
  ([decision](decisions/2026-12-04-a-core-of-our-own-in-atoms.md)).
- **A facet's count is the rows the other filters leave**
  ([decision](../../decisions/2026-12-04-a-facet-counts-the-rows-the-other-filters-leave.md)).
- **Exact groups, nested, with subtotals; the totals row covers every filtered row**
  ([decision](decisions/2026-12-04-exact-groups-nested-with-subtotals.md)).
- **One scrolling list, no numbered pages**
  ([decision](../../decisions/2026-12-04-a-long-list-is-one-scrolling-list.md)).
- **The house style, with Signalt's interactions**, and the reading set of them: nothing that writes
  ([look](decisions/2026-12-04-house-style-signalts-interactions.md),
  [interactions](decisions/2026-12-04-the-reading-set.md)).

### The design, in the order it is built

Schemas first, then the service contracts, then the implementation.

**Schemas.** Kept from the port, pruned: `DataType`, `Value`, `ValueType`, `ValueFormat`, `Property`, `ObjectType`,
`Identifier`, `Filter`, `Aggregation` (metrics and the exact grouping), the ordering and the page. New:

| Schema | What it holds |
| --- | --- |
| `TableQuery` | `where` (the filter tree), `orderBy`, `groupBy`, `aggregate`, `search`, a cursor |
| `TableView` | the named columns in order, widths, hidden and pinned columns, the opened groups, the calculation chosen under each column |
| `TableResult` | a page of rows, the tree of groups with their counts and subtotals, the totals, the count of matching rows |
| `Facet` | a property, and each of its values with the rows the other filters leave |
| `Coverage` | for each column, the share of matching rows that have a value |
| `UntypedField` | a field the adapter refused, with its reason |

**Service contracts.**

```text
Metadata.fromSchema(row, valueTypes)  ->  Result<ObjectType, NonEmptyArray<UntypedField>>
Metadata.fromQuery(block)             ->  the same, from an Alchemy paged query or view

TableSource<Row>   a Context.Service; one contract, two implementations
  rows(query)             ->  Effect<Page<Row>>
  summary(query)          ->  Effect<{ count, totals, groups }>
  facet(query, property)  ->  Effect<Facet>
  coverage(query)         ->  Effect<Coverage>
TableSource.held(rows, objectType)    the interpreter, in the experiment
TableSource.remote(...)               compiled to SQL, in the second goal

Kit.byDataType({...})                 exhaustive: a missing tag is a compile error
Kit.byValueType(kit, {...})           a named value type, by its schema's identity
Table.of(source, kit).columns(...names).column(name, override)
```

**The interpreter**, pure functions over held rows: evaluate a filter, compare for an ordering, group, aggregate,
count a facet, measure coverage. Each is tested against the port's policy, so that what the policy allows the
interpreter runs.

**The primitives**, each a `.component.tsx` over atoms, drawn with `@inventory/ui` components and the theme's
tokens, and one assembled `DataTable` made of them:

```text
Table.Root (source, kit, query, view)
  Table.Toolbar      Search, FilterBar (FilterChip, and/or), GroupBy, SortMenu, ViewMenu
  Table.Grid
    Table.Header     HeaderCell: TypeIcon, the label, ColumnMenu (sort, filter, move, hide, pin), resize, Coverage
    Table.Body       Row, GroupRow (opens and closes; a count and subtotals), a slot for row actions
    Table.Totals     TotalsCell (the calculation, chosen from those the type allows)
  Table.Cards        the same rows as cards on a phone
matched by the kit:  Cell.Text, Number, Date, Boolean, Tag ...; FilterInput.Facet, Text, Range, DateRange, Boolean
```

### The experiment's five slices

Each ends on the served scratch screen and says what was typed and what was read.

1. **Derived.** The port is committed as it stands, then pruned to the table's core; the experiment gets its
   `NOTE.md` and passes `bun run beep scratch check`. The adapter derives metadata from a scratch paged query whose
   rows are `StoredItem`, filled from the sample file, and a plain table of the named columns is on screen, each
   cell chosen by the match.
2. **Asked.** `TableQuery`, `TableView` and the interpreter's filter and ordering: sorting on several columns, a
   filter from a column's menu, chips joined by and/or, the search box.
3. **Counted.** Facet lists with the rows the other filters leave, and the coverage row.
4. **Totalled.** The totals row with a calculation per column, and nested exact groups with subtotals.
5. **Handled.** The rest of the reading set: move, hide, pin and resize a column, keyboard movement, virtualised
   rows, cards on a phone, the query and the view in the URL.

## Rabbit holes

- **Pruning is deleting, not rewriting.** The port's kept concepts are trimmed of what the dropped ones pulled in;
  bringing them to every schema rule waits for graduation. The whole port is in history from the first commit.
- **The decoded side.** The adapter types what the browser holds after decoding, not the wire: a `DateTime.Utc` is
  a timestamp, a literal union is a string with its options, a branded or identified schema is a named value type,
  and money stays whole cents. What it cannot prove it refuses.
- **Sums.** Money and counts are integers and are summed as integers; an average is shown to the format's
  precision. No float is carried through a total.
- **Sorting.** Blanks, text collation and a stable tie-break are a rule, asked of Benjamin at slice 2, before it
  is built.
- **A grid from nothing.** Column sizing, pinning and keyboard movement are ours without TanStack Table. Slice 5
  is time-boxed; what does not fit is listed, not hidden.
- **Words.** A column's label and a filter's words go through the locale catalogs of `locale-foundations` when
  the table graduates; the experiment reads labels from the schema's annotations.
- **The filter tree in the URL** needs a compact, stable codec derived from the schema, as today's sort and filter
  parameters have.
- **`ui-grammar` still has steps open on the Items editor and the Activity imports list**; the first goal checks
  its plan before touching a list they touch.

## No-gos

- No SQL in the experiment, and the Items page is not touched before the second goal.
- No selection, drag select, context menu or inline editing; the `DataGrid` stays as it is.
- The review region does not move in either goal.
- No grouping by a date period or a numeric range, no pivot, no saved views, no live updates.
- No Foundry wire, transport or ontology explorer.
- No TanStack Table under the new table, no global registry, none of Signalt's stylesheet.

## Map

| Part | Where | Stands on |
| --- | --- | --- |
| The experiment (now, in this packet) | `scratchpad/experiments/data-table` | The port: existing, cut. The adapter, the interpreter, the kit, `TableQuery`, `TableView`, `TableSource`, the primitives: NET-NEW. `StoredItem` (`packages/catalog/contract/src/Item/values/StoredItem.value.ts`), the samples (`apps/inventory/public/samples`), the `@inventory/ui` components: existing |
| Goal `data-table` | The packages the experiment graduates into (placement asked when it ends) | The experiment's code. First slice: the People list on the new table, `packages/access/web/src/People`, a `ListTable` over held rows today. Then the Result and Match steps, `packages/catalog/web/src/Result` and `Match`, each a `RecordsTable` today |
| Goal `data-table-items`, later, when `data-table` is done and move 4 of alchemy-domain opens | `packages/catalog` | `TableSource.remote` and the query compiled to SQL: NET-NEW, replacing the filter and facet SQL of `packages/catalog/host/src/ItemStore.adapter.ts`. The `ItemsPage` query: NET-NEW (alchemy-domain move 4). The Items page and its assistant: existing |
| Later, when a list needs it | | The review region on the new table; selection and bulk actions; bucketed groups; saved views; the old data table removed once nothing uses it |

## Deferred

Each is asked when its step is reached:

- How the Items page's SQL reaches the order of text in the person's language (the second goal). Where blanks sort
  and how text is ordered in a held list were answered at slice 2.
- Which calculation each column shows before a person chooses one (slice 4).
- Which packages and family the experiment graduates into, and whether the port's concept names are kept now that
  Foundry's are no constraint (when the experiment ends).
- Where a column's label comes from and how it is said in Spanish (the first goal's first step).
- The day a list's page links stop opening a page, and the day Items' facet counts change (each list's own step).
