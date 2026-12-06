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
| 1 | The schemas package: `@beep/table-schema`, made with `bun run beep create-package table-schema --family foundation --kind modeling`; the pruned port from `scratchpad/experiments/data-table/core`, `TableDefinition`, `DefinitionProblem`, `DefinitionNote`, the table's other schemas, `ColumnAnnotation`, `TableAnnotation` and their `effect/Schema` augmentation moved in, written to every law; the experiment's tests of those files moved with them. Asks where a column's label comes from and how it is said in Spanish | CI green on the pull request with the moved tests; the command quoted in the body; no `react` in its `package.json` | — | doing |
| 2 | The day's brand: `CalendarDay` in `@beep/schema` carries it, as a source patch in `vendor.json` with its reason; every place that passes a plain string for a day is fixed; the schemas package imports `CalendarDay` and its own `Day` goes | a type test refusing a plain string; `bun run beep vendor check` and CI green; `rg` finds no `Day` brand in the schemas package | 1 | doing |
| 3 | The table package: `@inventory/data-table`, made with `bun run beep create-package data-table --family ui-system --layer library`; the adapter, the kit, `NamedCell`, the registries, `checkDefinition`, `Table.fromDefinition`, `definitionFromAnnotations`, the interpreter, `TableSource` and `TableWrite`, today's thirteen compositions as primitives, and the editing code (editors, edit log, hold in place) moved in with their tests. Asks whether the table becomes an ARIA grid now that its cells edit, and whether the search box gets a contract free of TanStack | CI green with the moved tests; the command quoted; no TanStack Table or `@tanstack/react-virtual` in its `package.json` | 2 | doing |
| 4 | People on the new table, read only: its default definition an annotation on its row schema, checked; `ListTable` no longer imported there. Asks the day its page links stop opening a page | a `checkDefinition` test with no problem; a test that no column edits; seen on the preview beside `main` at 1440 by 900 and 390 by 844, the column menu, a facet count, the totals row, a grouping and the Format menu each used and written down; Enter, F2 and a double-click open nothing | 3 | doing |
| 5 | Result on the new table, read only, as step 4 for `packages/catalog/web/src/Result` in place of `RecordsTable` | as step 4, and a fresh import of the messy sample whose five outcomes add up to the rows in the file and match `main`, read on screen | 4 | todo |
| 6 | Match on the new table, read only, as step 4 for `packages/catalog/web/src/Match` in place of `RecordsTable` | as step 4 | 5 | todo |
| 7 | The provisional rules and known faults these lists meet: each of the brief's Deferred "Built as provisional" (eleven) and "Known and not yet fixed" (six) is checked against People, Result and Match; each one met is asked of Benjamin and answered in a decision file, or fixed with a test; each one not met is said with the reason (the undo chain's fault, for one, needs a list that edits) | the list below filled, one line each, each line a decision file, a pull request with its test, or "not met" with the reason; CI green | 6 | todo |
| 8 | The experiment ends: `bun run beep scratch graduate data-table --to packages/foundation/ui-system/data-table --learned "<one line>"` once nothing in the folder is still to move; what only the second goal needs (the Items definition, `ItemsWrite`, the Derived, Every type and Today's tabs) is named with the commit whose history holds it, as `docs/scratchpad.md` asks of an ended experiment; `docs/kit.md` names the new table for a list; the closing note lists the old table's users left | `scratchpad/experiments/data-table/` absent; `bun run beep scratch list` shows it graduated; `bun run beep docs check` passes | 7 | todo |

## Open

- Nothing open before step 1. The packages are `@beep/table-schema` and `@inventory/data-table`
  ([decision](../../explorations/data-table/decisions/2026-12-05-the-packages-are-table-schema-and-data-table.md)).

## Step 1: what moved and what stayed

Moved into `@beep/table-schema`, one file a module under its own export key:

- The pruned port, flat: `Aggregation`, `DataType`, `Filter`, `Identifier`, `ObjectType`, `Ordering`, `Page`,
  `Property`, `Value`, `ValueFormat` and `ValueType`, each as its model, behavior, policy and values files, named
  as a library names them, without a kind ending
  ([decision](../../explorations/data-table/decisions/2026-12-05-the-schemas-packages-files-drop-their-kind-endings.md)):
  `X.ts`, `XBehavior.ts`, `XPolicy.ts` and `XValues.ts`. Also `RecursionHint`, public because the recursive
  schemas name it.
- The table's schemas: `TableDefinition` (with `DefinitionProblem`, `DefinitionNote` and the column and opening
  schemas), `TableAnnotations` (`ColumnAnnotation`, `TableAnnotation`, `ColumnName`, `SymbolKeys` and the
  `effect/Schema` augmentation), and the pure modules these read: `Condition`, `Edit`, `Facet`, `FormatChoice`,
  `Group`, `HeldRepresentation`, `Offers`, `QueryRefused`, `RelativeRange`, `TableAddress`, `TableQuery`,
  `TableView`, `Totals` and `UntypedField.schema`.
- Their tests and the Items definition fixture, into the package's `test/`.
- The experiment's `Day` stays in `Value.ts` until step 2 brands `CalendarDay`.

Stayed in the experiment, for step 3:

- `definitionFromAnnotations`, `Metadata`, `Classify`, the `ValueType` registries, `Resolve` (`ColumnProblem`),
  `TableWrite` (`SaveRefused`), the kit, `NamedCell`, the primitives and the source. Each reads React, the kit or a
  registry.
- `ValueFormatBehavior.test`, `TableAnnotations.test` and `Edit.property.test`, because they import that code.
  `DataTable.test`, `Definition.test` and `Edit.definition.test` read the package's fixture by a relative path
  until they move.

Brought to the laws in step 1, as
[decision](../../explorations/data-table/decisions/2026-12-05-the-schemas-package-lands-with-every-law-at-zero.md)
asks:

- `schema-messages`: each filter states what it expects (`expected:`), so `@beep/locale`'s issue words say it.
- `defaults`: each Option is matched where it is read, never given a fallback.
- `tags`: test inputs are built with the cases' constructors and encoded; the wire tests read keys and decode back.
- `dual` and `identity`: `Page` takes only its item schema and its caller names it; `bounded` is dual over a stated
  range; the constraints' `between` takes one range record.
- `schema-types`: each recursive union writes its members in its `suspend`, so its type is `typeof X.Type`.
- `locale-format`: an instant's parts in a zone are read with `DateTime`, and the printer writes numbers, dates in a
  zone and times from now through the reader's `Formatters`, which `@beep/locale` gained for it (`number`, `dateIn`,
  `relative`, with `NumberOptions`, `NumberStyle`, `DateShape` and `RelativeUnit`;
  [decision](../../explorations/data-table/decisions/2026-12-05-beep-locale-formatters-print-the-ports-values.md)).
  `FormatContext` carries `Formatters` in place of a locale and a zone.
- `block-files`: the files drop their kind endings (above).

The label rule ([decision](../../explorations/data-table/decisions/2026-12-05-a-columns-label-is-its-fields-title-and-spanish-comes-from-a-catalogue.md)):
`propertyLabel` gives a `PropertyLabel`, `Titled` with the field's title as written or `Named` with the property's
name, tested in `test/PropertyLabel.test.ts`. The screen writes a name in sentence case (the experiment's
`defaultLabel`). The Spanish words catalogue in `@beep/locale` is wired in step 3, with the screens.

Every law of the package and of `@beep/locale` is at zero.

## Step 2: what changed

Branded: `CalendarDay` in `@beep/schema` decodes to a string branded `CalendarDay`; its encoded side stays a plain
string. Its doc block says so, with an example that decodes a written day to the branded day.

Recorded as source patches: `@beep/schema` is vendored, so the brand is six entries of `sourcePatches` in the vendor
command's `VendorSubset.data.ts`, each with its reason (this decision, and "unnecessary once beep-effect's
`CalendarDay` is branded itself"), applied by `bun run beep vendor sync` at the recorded commit, which wrote them
under `patches` in `vendor.json` and the "Patched on purpose" provenance line:

- `LocalDate.calendarDay.ts`: `S.brand("CalendarDay")`, and the doc block's lead, details and new example.
- `LocalDate.schema.ts`: `LocalDateFromString` writes its day through `CalendarDay.makeEffect`, since its encoded
  side is now the branded day.
- `test/LocalDate.calendarDay.test.ts`: the two expected days are made with `CalendarDay.make`.

The type test is `test/LocalDate.calendarDay.types.ts`, a compile-only file listed under `local` in `vendor.json`
(the vendored tests are hash-checked): a plain string where a `CalendarDay` is asked stays a type error under
`@ts-expect-error`, and a day decoded or made through the schema compiles.

Each caller fixed, each through the schema, no cast:

- `@beep/locale` `Entry.schema.ts`: the authoring day and its arbitrary write the day through
  `CalendarDay.makeEffect`.
- The repository CLI's `internal/time.ts`: `CivilDay` writes its day the same way.
- `@beep/table-schema`: its own `Day` goes; `DateValue`, `DayInput`'s value, `TotalScalar` and the day printer use
  `CalendarDay`. `Day` was exported, so the experiment's uses (fifteen files) now import `CalendarDay` from
  `@beep/schema/LocalDate`; the adapter's day identifiers are `CalendarDay`'s and `DateValue`'s, and the mapping test
  drops its `Day` row.
- No change needed: `catalog-contract`'s `IsoDate`, the CLI's `FrontmatterValue` and schema idioms, `kernel`'s
  `Text.schema.ts` and the UI's `calendar.tsx` (the last two do not import the day).

Finding: none changes behaviour. Every value that is written passed its own check first (a `LocalDate` is a day from
year 1 to 9999; the locale and CLI days are midnight UTC on a calendar day), so making it through `CalendarDay` writes
the same string. `TotalScalar`'s day member is now identified as `CalendarDay`, not `Day`.

## Step 3: what moved and what stayed

Made with `bun run beep create-package data-table --family ui-system --layer library`. Moved into
`@inventory/data-table`, flat under `src/` as a library names its files, with value files under `src/values/`:

- The adapter and the kit: `Metadata`, `Classify`, `Resolve` (`ColumnProblem`; `Level` in its value file), `Kit`,
  the floor kit (`FloorKit.data.ts`, split from the experiment's `ExperimentKit.data.ts`), `NamedCell` (`CellProblem`),
  the `ValueType` registries (`ValueTypeProblem`), the cells (`Cell<Part>` in `Cell.component.tsx`), `CellValue`,
  `CellFormat`, `Formatted`, `Label`, `Derived` and `TableAnnotations` (`definitionFromAnnotations`).
- The definition and the interpreter: `checkDefinition` (`Definition.rules.ts`), `Table` (`Table.fromDefinition`),
  `Interpret`, `Evaluate`, `Order`, `Group`, `Calculate`, `Summary`, `Facet`, `Search`, `QueryEdit`, `TableAddress`,
  `TableView`, `FormatChoice`, `RelativeRange`, `DayOnInstant` and the rest of the experiment's `table/` rules.
- The source and the write: `TableSource` and `SaveRefused` (`values/SaveRefused.value.ts`, the experiment's
  `TableWrite`).
- The thirteen primitives and the editing code: `DataTable`, the column header, the menus (sort, filter, group, view,
  faceted, slider, range, date), the totals row, the group row, the grid's focus and keys (`GridMove`, `GridRegion`,
  `GridFocus`), the row window, column resizing, the editors (`EditableCell`, `EditLineBar`, the cell edit machine
  split into `CellEdit.rules.ts`, `CellEdit.data.ts` and its value files), the edit log, the edit policy and hold in
  place.
- Their tests, 31 files in `test/`, among them the step-1 leftovers that read only this code (`Edit.property.test`)
  and two fixtures (`Table.fixture.ts`, `TablePreview.fixture.ts`).

The two decisions: the table element takes `role="grid"` only when its definition marks a column to edit
(`marksAnEdit`, passed as the `grid` prop), arrow keys move either way, both cases tested; the TanStack-shaped search
stand-in gave way to `DataTableSearch`, which takes only the search's text and its change as one writable atom
(`searchTextOf` makes it from a query) and draws from `@inventory/ui`'s input group. No TanStack Table or
`@tanstack/react-virtual` in the package; `@inventory/ui`'s `TableSearch` is unchanged.

Stayed in the experiment, because only the second goal needs it or because it reads the catalog, the client or the
Items code: the Items definition and data (`DataTable.data.tsx`, `ItemsDerived.data.ts`, `source/`), `ItemsWrite`,
the Derived, Every type and Today's tabs (`DerivedTable.binding.ts`, `DerivedTables.bindings.tsx`, `EveryType.*`,
`DataTableView.atoms.ts`, `DataTable.atoms.ts`, `reference/`), `Derivation` (the derivation registry, read only by the
Derived tab), the catalog's kit (`kit/`), `ReaderLocale.atoms.ts` (reads the client), `DataTableMenus.component.tsx`
(the frame's glue), the screen harness (`DataTable.screen.tsx`, `web.main.tsx`, `index.html`, `screen.css`),
`table/Table.types.ts` and `table/EditLog.fixture.ts` (they read the catalog and the Items code) and
`internal/identity`.

The experiment's tests not moved, each with its reason:

- Read the Items definition or its data (`DataTable.data.tsx`, `ItemsDerived.data.ts`): `DataTable.test`,
  `DataTable.cells`, `DataTable.groups`, `DataTable.oracle`, `DataTable.relative`, `DataTable.totals`,
  `primitives/DataTableGroupRow.component.test`, `primitives/EditKeys.test`, `primitives/EditLine.test`,
  `table/FilterMenu.test`, `table/TableAddress.test`, `table/TotalChoice.rules.test`, `table/Facet.test`,
  `table/TableSource.test` (also the Items source).
- Read the Every type tab's data (`EveryType.data.tsx`), most with the Items data too: `EveryType.test`,
  `table/DayOnInstant.test`, `table/Edit.definition.test`, `table/Edit.matrix.test`, `table/EditReading.test`,
  `table/FilterMenu.matrix.test`, `table/FloatOperand.test`, `table/FormatChoice.matrix.test`,
  `table/Group.matrix.test`, `table/QueryEdit.test`, `table/TableAddress.moves.test`, `table/TableView.moves.test`,
  `table/Totals.matrix.test`, `table/ViewGestures.property.test`, `table/Definition.test`,
  `table/TableAnnotations.test`.
- Read the catalog's values (`UnitCost`, `StoredItem`, `IsoDate`) or its kit: `primitives/CellFormat.test`,
  `table/ValueFormatBehavior.test`, `table/Metadata.test`, `table/Table.test`, `kit/CatalogValueTypes.test`.
- Read the Items edit log fixture: `table/EditLog.test`, `table/EditLog.property.test`.
- Read the Items source: `source/HeldItems.write.test`, `source/ItemNotices.test`, `source/LongSample.test`,
  `source/ScratchItems.test`; Today's tab: `reference/TodaysColumns.test`; the experiment's identity:
  `internal/identity.test`.

The experiment's suite ran 72 files and 973 tests before the move, and 43 files and 687 tests after it; the moved
tests run in the package's own suite, in CI.

Brought to the laws in step 3 (as step 1, every law at zero; the four places that were not are below): atoms keyed with
`perKey` in atoms files; one block a file of its kind; LiteralKits for word sets; opaque structs, tagged unions told
apart by their guards; every Option matched where it is read (tagged unions where a value has two sources: `Said`,
`BoxText`, `RecordTitle`, `Spoken`, `OffersLevel`, `TitlePlace`); every helper of two values dual, with a block and an
example for each calling form; reader-facing numbers and counts through `@beep/locale`.

### Step 3: after the four answers

Benjamin answered the four places that were not at zero; each is now at zero.

- The one cast ([decision](../../explorations/data-table/decisions/2026-12-05-metadatas-one-cast-is-a-named-exception.md)): `Metadata.rules.ts` casts through
  `unsafeAssert` from `@beep/unsafe-assert` with its reason, and `ledgers/unsafe-asserts.json` lists it against the
  decision. `assertions` 0.
- The clock ([decision](../../explorations/data-table/decisions/2026-12-05-the-table-reads-the-time-from-a-clock-atom.md)): `Clock.atoms.ts` holds `DateTime.now`,
  refreshed each minute and kept alive; every rule that draws a cell takes `now` (`ResolvedColumn.draw` is dual,
  `(now) => (row)` and `(row, now)`). The edited table shows its skeleton until the clock first answers, and the edit
  log's sentence falls back to its in-box wording while the clock is unknown. `waits` 0.
- The sort order ([decision](../../explorations/data-table/decisions/2026-12-05-beep-locale-gains-the-tables-sort-order.md)): `@beep/locale`'s `Formatters` gains
  `sortOrder` (base sensitivity, numeric), with its test; the table sorts text through it. The table's `locale`
  options are now a `LocaleTag`. `locale-format` 0 in both packages.
- The design findings ([decision](../../explorations/data-table/decisions/2026-12-05-the-table-packages-design-findings-are-fixed-and-seen-on-screen.md)): all 158
  fixed, none disabled or allowed: named variants in `@inventory/ui`'s `table`, `button`, `badge`, `popover`,
  `dropdown-menu`, `select`, `command` and `input-group`; tokens and the utilities `held-edge`, `held-seam` and
  `overflow-anchor-none` in its `theme.css`; widths, offsets and the group indent as CSS custom properties. The
  package's lint passes.

Found on the way: since the move, the experiment's `screen.css` did not list the package's `src` as a Tailwind source,
so none of the package's own classes were generated (column widths, the toolbar's minimum width, held edges, the row
hover). It does now.

Seen on screen: the experiment served as a user unit on port 5273 and read in one headless browser, at the commit
before the lint fixes and at the fixes, both with the source line. 30 states (17 at 1440x900, 10 at 390x844 where the
table draws as cards, and Every type at 1440 still, hovered and after a script scrolled it 200 px sideways): every
element's computed style is the same, and every screenshot pair is byte for byte the same. Read on screen: Every type
after the scroll shows String first with Boolean, Byte, Short and the other number columns, 40 rows, negative numbers
right-aligned, "Not set" in muted text; its Decimal values run under the Blanks heading, the same before and after,
so not from this step. At 390 the Filter popover reads "Where Name contains", "Add filter" filled, "Reset filters"
outlined.

Behaviour checked against the decisions: the counted words were English only before the move and are still; money
shows 2 to 4 decimals as before ("$26.99"); the en-GB case was one expectation in the range filter's test, not a
test, and en-GB is not a language the app offers. Number edge cases differ through `@beep/locale` (-0 reads "0";
a float of more than 20 decimals shows them). The slider filter's bounds were written in the browser's language
and are now in the reader's chosen language, through the reader's `Formatters`, two decimals at most
([decision](../../explorations/data-table/decisions/2026-12-05-the-sliders-bounds-are-written-in-the-readers-language.md)):
`boundText` in `RangeFilter.rules.ts`, tested in English and Spanish, and the slider takes a `locale`.

The cells follow too
([decision](../../explorations/data-table/decisions/2026-12-05-the-tables-cells-are-written-in-the-readers-language.md)):
cells, totals and the slider write numbers, money and dates through the reader's `Formatters`. A rule that draws now
takes the reader's settings (`ReaderSettings`: the reader's formatters and the clock's moment) where it took the
moment; `readerSettings(now, locale)` builds them, each language's formatters made once. A kit's cell receives the
reader's `formatters` beside its value, and the floor's cells (`CellNumber`, `CellFloat`, `CellDecimal`, `CellMoney`,
`CellMoneyTotal`, `CellTimestamp`, `CellFields`) write through them; `CellFormat.rules.ts`'s writers take them. The cell
edit kit takes the reader's language as an atom for an edit's line. Left in English on purpose: the words around
numbers (the count sentence of the search, the facet counts), the edit box's text (it is typed in English) and the
Format menu's figure check. Tested in the package (`ReaderLanguage.test.tsx`: a number, money, a moment and a total, in
Spanish and English); the experiment's 687 tests pass unchanged in English. Seen on screen at 1440x900: in English the
Items and Every type tabs are byte for byte the screenshots taken before; with the reader set to Spanish, Items reads
"26,99 US$" and "2455 BX" (Spanish groups from five digits), Every type reads "-32.768", "1.000.000.007", "0,005",
"31 dic 2023, 18:30" and "Width: 3,5", and the Unit cost sum reads "20.580,0011 US$".

The tests: the experiment's 973 became 687; per file, every moved test file declares as many tests in the package as
it did in the experiment (213 declarations in 30 files: 207 moved, 6 added for the grid role, the search and the
identity), and no file that stayed lost one. The package suite is not run here; it runs in CI.

## Step 4: People

What changed so far:

- The address: `QueryAddressOptions` gains `pageKeys`, the keys with which a link of a list's paged days names a page.
  Each one a link holds is refused with `page: "3" names a page, and the list no longer has pages`, the rest of the
  link is still read, and the key is the table's own, so the next write of the query drops it
  ([decision](../../explorations/data-table/decisions/2026-12-05-a-people-link-that-names-a-page-is-noted-and-the-rest-read.md)).
  It reuses the table's way of noting an address part it cannot read (`AddressRead.refused`, which `keptQuery`
  exposes as `refused`). A table that names no page keys leaves them alone, as before. Tested in
  `test/PageKeys.test.ts`. People will pass `page` and `perPage`, today's two keys.

Searched again for the old table's users: the list in the specification holds, and three users are new since it was
written. `@inventory/data-table` itself imports `oneTimer` from `@inventory/ui/components/data-table/data-table-state`
(the filter menu, the range filter, the slider filter); the experiment's `reference/` keeps today's table to compare
with; the repository CLI names `use-data-table` in two comments only.

C10 answered ([decision](../../explorations/data-table/decisions/2026-12-05-peoples-role-select-and-remove-stay-controls-in-their-cells.md)):
the role select is drawn by a People cell, Remove is a column only an admin's table has, and neither is the table's
cell editor. The table's grid leaves a control it did not mark alone (`markStop` resets only the tab stops it marked,
and its keys return early on an unmarked control), so Tab reaches the select and Remove, and Enter, F2 and a
double-click open nothing: People's columns all read.

What moved:

- The held list's table is the package's now: `HeldTable.rules.ts` (the binding: `HeldTableBinding`, `DisplayColumn`,
  `HeldTableWords`, `openingOf`), `HeldTable.atoms.ts` (`heldTableOf`, a binding from a checked table and the atom of
  its rows: query and view kept where the definition says, opened at the page's width, rows, facets and totals from a
  held source), `HeldLine.rules.ts` (a shown column and a body line as tagged unions), `HeldTableMenus.component.tsx` and
  `HeldTable.component.tsx` (the frame, the toolbar, the menus, the
  totals row, the cards, the address note). The locale, the search's working state and the empty row's words come from
  the binding, not from the experiment's Items. The experiment draws its two tables with it.
- The package no longer imports the old table: its filter menu, range filter and slider keep their own timer
  (`Timer.atoms.ts`).

People:

- The row: `PeopleRow` in `@inventory/access-contract` (which gains `@beep/table-schema`), built from `Person`'s
  fields, never sent; the HTTP schema and its OpenAPI document are unchanged. Its annotation is the definition: the
  name (cell `PersonName`, 280 wide, held at the start), the role (cell `PersonRole`, 260, its values listed) and when
  they joined (`joined`, 190, drawn by the floor's Timestamp cell); the role a quick filter, the name always shown, no
  order of its own. `checkDefinition` finds no problem (`test/People/PeopleTable.test.ts`).
- The email is not a field of the row: an email field is redacted (SF-2, the schema-types law refuses a clear one),
  and the table cannot read a redacted value. The screen draws it as a column of its own beside the name. Asked of
  Benjamin, below.
- The kit: the floor with `PersonName` (the name, "(you)" on the signed-in person's row) and `PersonRole` (a select for
  an admin, of anyone with an email, its word otherwise, read in `roleWords` wherever a value is said). Each reads the
  row's `memberId` and finds the rest in `PeopleCells.atoms.ts`.
- The bindings: `peopleBinding` and `adminPeopleBinding` (with Remove), kept in the address under no prefix, `page` and
  `perPage` passed as the page keys. `PeoplePage` draws `HeldTable`; `ListTable` is no longer imported in People.

Asked of Benjamin: how People's email is a column the table can search, sort and filter, as it was, while an email
field is redacted.

Not yet seen on screen: no app server or browser was run for People; it is seen on the pull request's preview.

## Step 7's list

Filled by step 7, one line for each rule or fault of the brief's Deferred: met by which list, and how it was settled.

## Log

- 2026-12-05. Seeded from the brief, which Benjamin confirmed matches, with placement, editing, names and the day
  brand decided the same night.
