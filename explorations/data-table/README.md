---
type: Exploration
title: Data table
description: A data table derived from the model, to replace the one in the UI package; how a table's columns, cell values, faceted filters, sorting, aggregation and grouping are matched from @alchemy.run/domain blocks through a port of OSDK's core, and which React primitives draw them.
status: active
stage: shape
next: the answers on the rules slice 2 built as provisional (how chips join, what "is not" does with a blank, what the search reads, how a code sorts), then slice 3, "Counted" (facet lists with the rows the other filters leave, and the coverage row); the brief stays a draft until the five slices are done.
---

# Data table

Benjamin wants a far more capable data table than the one in
`packages/foundation/ui-system/ui/src/components/data-table`, derived from the model instead of written column by
column. He has ported the core API of Palantir's `osdk-ts` to Effect Schema in the scratchpad experiment
`scratchpad/experiments/data-table/core` (on his local branch `@experiment/data-table`, not pushed). The aim is a typed
matching mechanism: given the blocks of an `@alchemy.run/domain` model, derive a table's columns, cell values,
faceted filters, sorting, aggregation and grouping, drawn by new React primitives. The Signalt table is the
reference for look and feel. His words are in [CAPTURE.md](CAPTURE.md). Each decision is one file in `decisions/`,
and the plan is the draft [brief](BRIEF.md).

## The idea, as understood so far

A sketch to be corrected by the answers, not a decision:

```text
an Alchemy block (a view, a query, a projection: a row schema and its annotations)
      |  derive
      v
table metadata (each column: a property, its data type, its value format)
      |  match, exhaustively, on the data type
      v
primitives (a cell, a filter input, a facet list, a totals cell, a group row)
      |  the person's choices
      v
a table query, as data (where, order by, group by, aggregate, page)
      |  run
      v
rows, facets, groups and totals (in the browser over held rows, or on the server)
```

## Research

| Report | Headline |
| --- | --- |
| [01 The OSDK port](research/01-the-osdk-port.md) | 31 concepts, 96 files, 67,756 lines. It describes and checks filters, orderings, metrics, groupings and pages against a property's type and runs none of them: no code evaluates a filter, sorts or aggregates held rows. Nine concepts a table never reads are 26,342 lines. `bun run beep scratch check` fails on it. |
| [02 The tables we have](research/02-the-tables-we-have.md) | Items filters, sorts and pages in D1, with organization-wide facet counts. People, Result and Match hold their rows in the page. The review region drives the shared table with its own facets and groups. Row selection is off on every list. Labels, filter variants and cells are written by hand. |
| [03 The Signalt table](research/03-the-signalt-table.md) | A 14-file grid of 3,609 lines: nine column types drive the cell, the editor, the filter operators and the calculations; filters join by and, with no counts; no grouping and no column resize. Its state is React hooks; its `logic.ts` is 167 pure lines. |
| [04 OSDK's table and filter list](research/04-osdk-table-and-filter-list.md) | `ObjectTable` derives TanStack columns from ontology metadata and `FilterList` builds a typed where clause, with facet counts from aggregations that leave out the facet's own filter. A cell's value is `unknown`, no dispatch is exhaustive, and value formats never reach a cell. No grouping, no totals. |
| [05 Alchemy's read side](research/05-alchemys-read-side.md) | A paged query carries a row schema and a view a state schema; a projection carries neither. `Filter<T>` is matched in memory on keyed reads only, and nothing sorts, groups or totals across keys. The Items page reads `StoredItem` through a hand-written SQL port, not a block. |
| [06 The live Signalt table, as seen](research/06-the-signalt-table-seen.md) | A column's menu sorts, filters, moves and hides; a filter is one column, one operator, one value; a totals row calculates count, filled, sum, average, min and max; it has no grouping and no facet counts. |
| [07 Parity with today's table](research/07-parity-with-todays-table.md) | Today's table is 13 tablecn compositions in dt/ over shadcn parts that never touch TanStack. Each composition can be carried over with a narrow prop contract fed by tableQuery, the resolved columns and a view atom, smallest first: faceted filter, column header, frame, view options, toolbar, number and day filters, sort menu, filter menu, cards. The page footer and the engine files are dropped. |
| [08 What each data type drives](research/08-what-each-data-type-drives.md) | The port's policy gives each of the 13 types its operators, order, metrics, groupings and decoded value, but has no table of which value formats a type admits. The experiment computes no metric, has no grouping, draws no ValueFormat rule (its formatters are fixed to en-US), and offers fewer filter conditions than the policy allows on every type but Boolean. |
| [09 The parity checklist](research/09-parity-checklist.md) | After step C, of the plan's 70 rows and the critique's 12: 68 the same or the same with an addition, 8 missing (a Yes/No Boolean facet, the unit line, number and text quick boxes, date presets, a visible-columns search, keyboard movement, the held lists' cells), 2 removed by decision, 4 the Items goal's. |

## What is decided

Twenty-nine answers on 2026-12-04, in eight rounds, each a file in `decisions/` (six, which a person sees directly,
in the root's `decisions/`):

- A table is derived from the port's metadata, which an adapter builds from a row's schema.
- The experiment carries the table's core of the port only; Foundry's wire is no longer a constraint.
- The match has three levels: a property, its named value type, its data type.
- The adapter refuses a field it cannot type, naming it.
- A table's columns are only the fields it names; the rest of a column is derived.
- The query is the port's tagged tree, ordering and aggregation, run by an interpreter of our own.
- The rows and state are held by a core of our own, in atoms; TanStack Table is not under it.
- A facet's count is the rows the other filters leave.
- Exact groups, nested, with subtotals; the totals row covers every filtered row.
- A long list is one scrolling list, with no numbered pages.
- The house style, with Signalt's interactions; the reading set of them, and nothing that writes.
- The experiment ends with a served screen, the query run in the browser, derived from a scratch paged query over
  `StoredItem`.
- The new table replaces the list tables first: People, Result and Match after the experiment, Items second with
  the query compiled to SQL. The review region moves later and the data grid stays.
- The draft brief matches, and the experiment starts at its first slice; the port reaches a branch by copying the
  experiment's folder whole, and the additions to `@beep/schema` stay his.
- Integer is a safe integer held as a number; a row's primary key and title property are said in the adapter's
  options; the calendar day's brand stays local to the experiment; a value type's identity is checked at run time,
  with a test that a kit has no problems.
- Only a property override's cell reads the rest of its row; a value nested in a list or a group keeps its value
  type's identity and its column is reported, not drawn.
- A calendar day reads as written, year-month-day; a fixed set of codes reads in its owner's words, and as stored
  where the owner gives none.
- A row with a blank value sorts last, whichever way the sort runs; text sorts in the person's language, case and
  accents ignored and digits as numbers, in the lists held in the browser.
- A derived object type's API name is the row schema's whole identifier, and its display name the last part.

## Open questions

None blocks the experiment's first slice. The brief is a draft: it is revised with what the experiment teaches
and put to Benjamin again before a goal is seeded.

Deferred, each asked when its step is reached (the brief's "Deferred" gives the step):

- How the Items page's SQL reaches the order of text in the person's language (its own goal).
- Which calculation each column shows before a person chooses one.
- Which packages and family the experiment graduates into, whether the port's concept names are kept, and whether
  the calendar day's brand moves into `@beep/schema`.
- Where a column's label comes from and how it is said in Spanish.
- The day a list's page links stop opening a page, and the day Items' facet counts change.

## Trail

- 2026-12-04: captured. The experiment's port, the current table and its consumers, the Signalt reference and
  Alchemy's read side skimmed; the live Signalt table opened and four of its popups read (report 06). Five research
  lanes started on GPT-6.2 Sol.
- 2026-12-04: a first round answered: the port's metadata in the middle, list tables first, a served screen run in
  the browser, the house style with Signalt's interactions. Reports 01, 02, 03 and 05 returned: the port runs
  nothing, and the Items page is not served by an Alchemy block.
- 2026-12-04: a second round answered: the table's core of the port only, the port's tree with our own
  interpreter, a core of our own in atoms, a scratch Items query over `StoredItem`. Benjamin added that the port
  may be cut and pruned, and that the idea he is after is in OSDK's `react` and `react-components` packages. Report
  04 returned.
- 2026-12-04: a third and a fourth round answered: three levels of match, a facet counts the rows the other
  filters leave, exact nested groups with subtotals, the reading set; one scrolling list, the held-row lists first
  and Items second, a field that cannot be typed is refused, only the fields a table names. The draft brief
  written.
- 2026-12-04: a fifth round answered: the draft brief matches and slice 1 starts; the experiment's folder is
  copied whole onto the slice's branch.
- 2026-12-04: slice 1 started. The port pruned from 67,756 lines to 10,865; a scratch paged query serves the Ready
  rows of both sample files (155 and 25). Three designs of the typed layer were written, judged by three lenses
  and made one; four questions it raised were answered in a sixth round.
- 2026-12-04: slice 1, "Derived", built: the adapter derives the port's object type from a row's schema or a paged
  query and refuses by name what it cannot type; a kit, a resolution at three levels and a table of named columns;
  primitives in the house style. The real `StoredItem` derives with stocking left out by name, and both samples
  draw on the scratch screen (155 and 25 rows). Three reviewers' findings fixed; a seventh round answered.
- 2026-12-04: slice 1 published as pull request 1047, migrated to the redesigned identity composer after the
  rebase. An eighth round answered for slice 2: blanks sort last, text in the person's language.
- 2026-12-04: slice 2, "Asked", built: the port gained three text leaves and an ordering policy; a table query
  (the port's tree, its orderings and a search text) is run over held rows by an interpreter of our own, held to
  the port's policy and refused with every reason. A toolbar, a column's menu, a filter popup, chips and a sort
  menu drive it. A hand-computed oracle of 22 queries on the messy sample agrees on screen. A table view is left
  to slices 4 and 5, where each of its fields is first used. Thirteen rules are built as provisional and wait for
  his answers.
