---
type: History
title: Data table step 3, what moved and what stayed
description: What step 3 moved into @inventory/data-table, what stayed in the experiment, the four answers and what was seen on screen.
---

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

## Step 3: after the four answers

Benjamin answered the four places that were not at zero; each is now at zero.

- The one cast ([decision](../../../explorations/data-table/decisions/2026-12-05-metadatas-one-cast-is-a-named-exception.md)): `Metadata.rules.ts` casts through
  `unsafeAssert` from `@beep/unsafe-assert` with its reason, and `ledgers/unsafe-asserts.json` lists it against the
  decision. `assertions` 0.
- The clock ([decision](../../../explorations/data-table/decisions/2026-12-05-the-table-reads-the-time-from-a-clock-atom.md)): `Clock.atoms.ts` holds `DateTime.now`,
  refreshed each minute and kept alive; every rule that draws a cell takes `now` (`ResolvedColumn.draw` is dual,
  `(now) => (row)` and `(row, now)`). The edited table shows its skeleton until the clock first answers, and the edit
  log's sentence falls back to its in-box wording while the clock is unknown. `waits` 0.
- The sort order ([decision](../../../explorations/data-table/decisions/2026-12-05-beep-locale-gains-the-tables-sort-order.md)): `@beep/locale`'s `Formatters` gains
  `sortOrder` (base sensitivity, numeric), with its test; the table sorts text through it. The table's `locale`
  options are now a `LocaleTag`. `locale-format` 0 in both packages.
- The design findings ([decision](../../../explorations/data-table/decisions/2026-12-05-the-table-packages-design-findings-are-fixed-and-seen-on-screen.md)): all 158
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
([decision](../../../explorations/data-table/decisions/2026-12-05-the-sliders-bounds-are-written-in-the-readers-language.md)):
`boundText` in `RangeFilter.rules.ts`, tested in English and Spanish, and the slider takes a `locale`.

The cells follow too
([decision](../../../explorations/data-table/decisions/2026-12-05-the-tables-cells-are-written-in-the-readers-language.md)):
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
