---
status: open
started: 2026-12-04
template: screen
libraries:
---

# Data table

Can a data table derive its columns and behavior from a real inventory row model? See the
[exploration packet](../../../explorations/data-table/BRIEF.md). This note covers slice 1, "Derived", slice 2,
"Asked", the rework, builds 2 and 3, and the answers that settled build 3 ("Decided, the fourth round", near the
end), and the three answers built after it with the marks they settled ("Decided, the fifth round", at the end).
Slice 2's own controls named below were deleted in step A; its pure rules stay.

## How to run it

- `bun run beep scratch test data-table`: the port's core, the adapter, the kit and resolution, the formatting, and
  every sample row drawn through the derived table.
- `bun run beep scratch check`: the type-checker with the Effect diagnostics. `test/table/Table.types.ts` holds the
  type-level attacks (`@ts-expect-error` lines); only this check reads it.
- `bun run beep scratch serve`, then open `/experiments/data-table/` at the address Vite prints (5273, or the next
  free port).

## What was tried

The source: `ScratchItems` (`source/`) is a paged Alchemy query whose row is the catalog's `StoredItem`, on Alchemy's
in-memory host. Both public samples go through the app's spreadsheet reader and pure import review; the Ready rows
are kept, with deterministic ids and creation metadata.

The layers, bottom up:

- `core/`: the port of OSDK's core, pruned to the table's core and changed in place where the table needed it
  (presence and options on a property, the `Day` brand, safe integers, policy tables `as const`).
- `table/`: the adapter (`Metadata.fromSchema`, `Metadata.fromQuery`, `Classify.rules.ts`) derives the port's object
  type from the row's schema, or refuses each field it cannot type with a reason (`UntypedField.schema.ts`). The kit
  (`Kit.ts`) holds a cell and its offers for each data type and, above it, value types' own entries. `Resolve.ts`
  resolves a column at three levels (the screen's override of the property, the value type, the data type), and
  `Table.ts` names the columns a screen shows.
- `primitives/`: the house-style cells (`Cell.component.tsx`), the grid over `@inventory/ui`'s table
  (`Table.component.tsx`) and the "Could not type" note.
- `kit/ExperimentKit.data.ts`: `floorKit` (a cell for each of the 13 data types) refined by the catalog's unit cost
  (its own money cell) and its day (made known, drawn by the floor's day cell).
- `DataTable.data.ts`: the items table, nine named columns: name (the title, semibold), SKU (a property override:
  `Code`, monospaced, label "SKU"), category (an override: the catalog's `categoryWords`), unit (an override of the
  label only), quantity on hand (an override that reads the row's unit: "3,911 BX"), unit cost (the value type's
  money cell), lot tracked, tags (the floor's list cell, badges), first received on. Created at is not named: every
  sample row carries the same placeholder time. Stocking is left out by name; `leftOut` is what the adapter says of
  it, shown under the table as "Not shown".

## What was found

- The real `StoredItem` derives. With nothing left out the adapter refuses one field: stocking, a union of three
  shapes. With stocking left out, all nine named columns resolve with no column problem, and the experiment kit has
  no problems.
- Every cell of every sample row draws: 155 rows of `items_messy.csv` give 1,373 cells shown and 22 blank, 25 rows of
  `items_clean.csv` give 222 shown and 3 blank, none missing and no mismatch in either. Every blank is in First
  received on (`test/DataTable.test.ts`). Every value, an override's too, is held to its column's data type all the way
  down (`isValueOf`) before a cell receives it, so this covers every named column.
- Where each column's cell comes from (`from.cell`): SKU, category and quantity on hand from property overrides,
  unit cost from its value type, every other column from its data type. First received on is from the data type too: its value type is only made
  known (no entry of its own), so the floor's day cell draws it, through the value type's guard.
- Seen on screen, 2026-12-04: "items_messy.csv · 155 rows" under the h1; the headings Name, SKU, Category, Unit,
  Quantity on hand, Unit cost, Lot tracked, Tags, First received on, Created at; the first row "Fiberglass Crate" in
  semibold, XRR-0266 in JetBrains Mono, Packaging, BX, 3,911, $4.58, No, a "fragile" badge, 2024-01-03, and the
  creation time in the browser's zone; quantity and unit cost right-aligned; "Not set" in grey for an empty first
  received on (Copper Void Fill) and for an empty tag list; no red cell; the note "Could not type / Stocking: one of
  3 different shapes, and a column shows one kind of value. Leave it out of the table by name." Clicking
  items_clean.csv gives "items_clean.csv · 25 rows" and 25 rows.
- Against the file: XRR-0266's line says 3911, 4.58 and "packaging"; the screen says 3,911, $4.58 and Packaging (the
  review's spelling). RTN-7687's quantity cell is empty in the file and the screen shows 0, which is what the review
  stored.
- After the review of slice 1: the category is drawn in the catalog's words, as the Items page draws it
  ("raw-materials"), by a property override, since `Category` carried no identifier a value type could match (main
  has since named it `@inventory/catalog-contract/Category`; the override stays). The
  quantity carried its unit through an override that receives the row (that only an override's cell reads the row is
  since decided: `explorations/data-table/decisions/2026-12-04-only-an-override-reads-the-row.md`; the quantity has
  since moved to a format that reads UoM:
  `explorations/data-table/decisions/2026-12-04-a-format-may-read-the-sibling-it-names.md`). A list of groups
  (vendors) or a value type below the top level is said as a column problem, `NestedNotDrawn` (since decided:
  `explorations/data-table/decisions/2026-12-04-a-nested-value-keeps-its-identity-and-is-reported.md`; how it is drawn
  is not, see "Still provisional"); vendors is not on the screen.
- Seen on screen after the review, at 1440x900 and 390x844: row 1 "Fiberglass Crate | XRR-0266 | packaging | BX |
  3,911 BX | $4.58 | No | fragile | 2024-01-03"; the note "Not shown / Stocking is not shown: it holds one of 3
  different shapes."; the sample switch two ghost buttons, the chosen one pressed and muted; the title, the switch
  and the table start at 36 px (16 px at 390); no red cell; no console error.

## Choices of slice 1

Each sits in one named place, so a different answer is a small change. Those a decision has since settled name it;
the ones still open are listed once, under "Still provisional" at the end.

- P1, the calendar day's brand: a local `Day` in `core/Value/Value.model.ts`, and `DateValue` is `Day`. The bridge
  from the catalog's `IsoDate` is `receivedDayType` in `kit/CatalogValueTypes.data.ts`. Since main's IsoDate decodes
  to midnight UTC on the written day (a `DateTime.Utc`), the bridge is a reading: see "main's day as an instant".
  Decided: `explorations/data-table/decisions/2026-12-04-the-day-brand-stays-local-until-graduation.md`.
- P2, Integer: a safe integer held as a JavaScript number, the constant `IntegerRange` in
  `core/Value/Value.model.ts`. Decided: `explorations/data-table/decisions/2026-12-04-integer-is-a-safe-integer.md`.
- P3, the object type's primary key and title: required in the adapter's options and typed by the row's names,
  `DeriveOptions` in `table/Metadata.ts`. Decided:
  `explorations/data-table/decisions/2026-12-04-key-and-title-in-the-derive-options.md`.
- P4, two value types of one identity: the first wins and the second is a problem (`ValueTypes.add` in
  `table/ValueType.ts`, used by `Kit.byValueType` in `table/Kit.ts`); the experiment kit is tested to have none.
  Decided: `explorations/data-table/decisions/2026-12-04-a-value-types-identity-is-checked-at-run-time.md`.
- The object type's display name is the last part of the row's identifier (`<package>/<Name>`) in sentence case,
  "Stored item", while its API name keeps the whole identifier (`Metadata.fromSchema` in `table/Metadata.ts`).
  Decided: `explorations/data-table/decisions/2026-12-04-the-object-types-name-is-the-whole-identifier.md`.
- A column's default label is the field's name in sentence case (`defaultLabel` in `table/Label.rules.ts`); an
  override relabels it ("SKU", "Unit"). Still open.
- A day is shown as written, year-month-day (`DateCell` in `primitives/Cell.component.tsx`). Decided:
  `decisions/2026-12-04-a-day-in-a-table-reads-as-written.md`.
- An override's cell receives the row (`OverrideCellProps` in `table/Resolve.ts`); a value type's and the floor's
  cells do not. Decided: `explorations/data-table/decisions/2026-12-04-only-an-override-reads-the-row.md` (its answer
  restated by `explorations/data-table/decisions/2026-12-04-a-format-may-read-the-sibling-it-names.md`, which
  superseded only its rejection of a sibling unit).
- A nested value the floor cannot draw as its own is a column problem, `NestedNotDrawn` (`table/Resolve.ts`). Decided:
  `explorations/data-table/decisions/2026-12-04-a-nested-value-keeps-its-identity-and-is-reported.md`; how such a
  value is drawn is still open.
- A missing required value reads "Missing, and it is required" (`cellWords.missing`). Settled by no decision; its
  code carries no marker.

## Slice 2, "Asked"

### What was tried

- The query is data: `table/TableQuery.ts` holds the port's tagged filter tree (`where`), the port's orderings
  (`orderBy`) and a search text. The port gained three text leaves (`ContainsText`, `StartsWith`, `EndsWith`, String
  only) and an ordering policy (`core/Ordering/Ordering.policy.ts`: lists and groups of fields cannot be sorted).
- An interpreter of our own, pure (`table/Interpret.rules.ts` over `Evaluate`, `Order` and `Search`): it holds the
  query to `checkFilter` and `checkOrdering`, reads every operand once with the port's `operandCodec`, and refuses
  with every reason (`QueryRefused`). `TableSource.held` wraps it behind the `ItemsSource` tag; `shownRows` reads the
  rows through the tag only.
- The toolbar's edits are pure rules (`table/QueryEdit.rules.ts`); the screen sets the one atom `tableQuery` with them.
  Chips, sort marks and the count are read from it.
- The primitives (`primitives/`): `HeaderMenu` (a heading's menu and its filter popup), `FilterPopup` (its draft in a
  `ScopedAtom`, `FilterPopup.atoms.ts`), `FilterBar` (chips, the all/any switch, Clear filters), `SortMenu`, `Search`,
  `NoMatch`, `Toolbar`, `CountLine`, `RefusalNote`; every word in `QueryWords.data.ts`, every sentence in
  `QueryWords.rules.ts`.

### What was found

- All 22 oracle queries (computed by hand over the 155 messy rows, outside the interpreter) agree on count, first three
  and last SKU (`test/DataTable.oracle.test.ts`).
- The sample cannot prove the collator: its names sort the same by the locale collator and by code units. The
  interpreter's fixtures prove it (`test/table/Interpret.test.ts`).
- The design system's `TableSearch` component takes a TanStack table, which this is not. Its atoms (`BoxScope` from
  `@inventory/ui/TableSearch.atoms`) take a narrower shape, a `get`/`subscribe`/`setGlobalFilter` view of a search;
  `Search.runtime.ts` gives the query's search that shape through the registry, and `Search.component.tsx` draws the
  same field (about 40 lines) over the design system's box. The behaviour (300 ms pause, Enter, Escape, "/") is the
  design system's; "Clear filters and search" empties the box too, which the box hears as a change from elsewhere.
- A Radix dropdown item that opens a popover closes it at once: the menu gives the focus back to the heading, outside
  the popover. The heading's popup is asked for ("Opening") and opened when the menu has closed (its
  `onCloseAutoFocus`), in `HeaderMenu.component.tsx`.
- With a header menu in every heading the nine columns are wider than 1440 px less the page's padding: First received
  on sits partly under the right edge until the table is scrolled. The chevron beside each label was dropped for that.

### Seen on screen, 2026-12-04

Served with `bun run beep scratch serve` (5273), looked at in the headless browser at 1440x900, then 390x844.
Screenshots in `.scratch/shots/slice2-*.png`.

- Start: "155 rows" under the toolbar (search box, outline "Sort"), headings as buttons, no filled button on the page.
- Quantity on hand, heading menu, Sort ascending: RTN-7687, YYE-9806, PVU-3982 (all 0), last XPT-5900 (4,869);
  "Sort · 1"; the heading reads "sorted ascending, first" to a screen reader and carries `aria-sort="ascending"`.
  Sort descending: XPT-5900 (4,869), GWV-6853 (4,808), KZW-7683 (4,779), last YVH-6686 (0 BX), as Q1.
- Category, heading menu, Sort ascending: it replaced the quantity sort. Sort menu: "1 Category A to Z Remove";
  "Then sort by" listed every column but Category and Tags; chose Unit cost, then clicked its "Smallest first",
  which turned to "Largest first". Headings show ↑1 on Category and ↓2 on Unit cost; rows GQE-1239 ($38.03),
  TLE-8163 ($36.24), PHG-5450 ($34.44), last VBM-0657 (supplies, $1.34), as Q2.
- First received on, Sort ascending: TAP-3952 (2019-01-02), YFK-3237, EBV-7767; row 133 KUX-3681 (2025-12-06); rows
  134 to 155 the 22 "Not set", AME-7813 first, CVZ-8180 last. Sort descending: KUX-3681, CCS-4847, ZCV-7984; row 133
  TAP-3952; the same 22 "Not set" at the end, AME-7813 to CVZ-8180, as Q3 and Q4. Then Remove sort.
- Category, Filter…: the popup "Category", Condition "contains" (the kit's order: text first). Chose "is any of":
  five checkboxes raw-materials, components, finished-goods, packaging, supplies. Apply with none ticked: "Choose at
  least one value." under them, the popup stayed. Ticked supplies, Apply: "37 of 155 rows", RTN-7687, YTY-5462,
  ZWF-1191, last HUC-4272, chip "Category is any of supplies", as Q6.
- Quantity on hand, Filter…, "is at most", typed 21.5, Apply: the field marked invalid, "Type a whole number.", the
  popup stayed. Typed 499, Apply: "13 of 155 rows", RTN-7687, YTY-5462, KVV-6957, last TZX-2522, as Q7; the switch
  "Show rows that match all / any" appeared. Clicked any: "66 of 155 rows", RTN-7687, YTY-5462, YYE-9806, last
  HUC-4272, as Q8.
- Edited the chip "Quantity on hand is at most 499": the popup opened with "is at most" and 499; chose "is between",
  From 10, To 500, Apply: the chip reads "Quantity on hand is between 10 and 500" in place, the join stayed any,
  "45 of 155 rows" (37 supplies and 8 others from 13 to 492; no oracle for this one). Removed the Category chip
  (its x is named "Remove filter Category is any of supplies"): "12 of 155 rows", the switch gone. Clear filters.
- Typed "steel" in Search: after the pause "11 of 155 rows", NNW-7155, LSU-7088, VBM-0657, last CJL-7383, as Q9.
- With "steel" still searched, Name, Filter…, contains "zzz": "0 of 155 rows"; the header kept, one row across the 9
  columns: "No rows match these filters. Clear filters and search" (first drawn as "No rows match “steel”.", which
  hid the filter; changed to name the filters whenever one is on). Clear filters and search: "155 rows", the search
  box empty, no chip. A search alone ("zzzq", Enter) reads "No rows match “zzzq”."; Escape brought back 155.
- 390x844: the search box, Sort, then the chip and Clear filters wrap onto their own rows; the page does not scroll
  sideways (scroll width 390); the table scrolls inside its frame. The popup fits the width.
- Console: no error and no warning in the whole session (Vite's connect lines and React's DevTools note only).
- Not seen on screen: a refused query's note (the popup reads every value first, so the screen cannot send one; the
  sentences are tested), the clean sample under a query, the dark theme, Lighthouse.

### Choices of slice 2

Each sits in one named place. Those a decision has since settled name it; the ones still open are listed once,
under "Still provisional" at the end.

- R5 a blank is also an empty text or an empty list: `isBlank` in `table/Order.rules.ts`. Still open.
- R6 "is not" and "is none of" keep blank rows (two-valued Not): `table/Evaluate.rules.ts`. Decided:
  `decisions/2026-12-04-is-not-keeps-a-row-with-a-blank.md`.
- R12 lists and groups of fields cannot be sorted: `orderable` in `core/Ordering/Ordering.policy.ts`. Still open.
- R13 the text leaves fold case and accents; equality on text is exact: `fold` in `table/Search.rules.ts`. Still open.
- R15 the search reads the named text and list-of-text columns in the owner's words: `searchColumnsOf` in
  `table/Search.rules.ts`. Decided: `decisions/2026-12-04-search-reads-the-text-columns-as-shown.md`.
- R16 one join for the whole bar: `withChips` in `table/QueryEdit.rules.ts`. Decided:
  `decisions/2026-12-04-chips-join-by-one-switch.md`.
- R18 replaced: a code sorts by the words shown (decision `2026-12-04-a-code-sorts-by-the-words-shown`), `orderFor`
  and `codeWordsOf` in `table/Order.rules.ts`.
- R19 a heading's sort replaces the sort unless the column is in it: `sortOnly` in `table/QueryEdit.rules.ts`.
- R20, R21 "is any of" only where the property lists its values, "is not set" only where a blank can occur:
  `offered` in `table/QueryEdit.rules.ts`.
- R29 the text conditions are not offered on a property that lists its values (Category and Unit open on "is any
  of"): `offersText` in `table/QueryEdit.rules.ts`.
- R30 a value that is not its column's own is blank to the whole interpreter (comparisons, the sort and "is not
  set"): `isBlankFor` in `table/Order.rules.ts`. Still open.
- `aria-sort` sits on the first sort key's heading only (one per table, as ARIA asks); the others say their place in
  words: `MenuHead` in `primitives/HeaderMenu.component.tsx`.
- A range needs both ends ("Type both ends of the range."): `conditionOfDraft` in `table/QueryEdit.rules.ts`.

R19, R20, R21, R29, the `aria-sort` rule and the range's two ends are settled by no decision, and their code carries
no marker.

### After review

Three reviewers read slice 2; what they showed was fixed at its cause, each with a test:

- A condition is a tagged union by how many values its operator takes (`table/Condition.ts`): "is between" with one
  end cannot be made. A range whose start is after its end is refused ("From must not be after To.").
- A code's words are given only for one of its codes: a chip on Category never reads "undefined".
- The text conditions are no longer offered on Category or Unit (R29): their leaves compared the stored code while
  everything else says the owner's words, so "contains raw-materials" found 0 rows where the search found 35.
- One blank (R30), and an empty text to a text leaf is refused.
- The unions branch by their own `match`; the popup's state and the operator cases are LiteralKits; both services
  are keyed through `$I.id` (the census now refuses a key written by hand); every new schema has a property test.
- The search adapter (`primitives/Search.runtime.ts`) still shapes the query's search like a TanStack table's for the
  design system's box, as recorded above; its cast is gone. Whether the box gets a contract free of TanStack is
  asked of Benjamin.

Seen on screen after the fixes (1440x900, then 390x844), keyboard only where it says so:

- Category heading, Filter…: a dialog named "Filter Category" offering only "is any of" and "is none of", the five
  categories in the owner's words. Apply with none ticked: "Choose at least one value." (role alert). Ticked
  supplies, Enter on Apply filter: "37 of 155 rows", the focus on the chip "Category is any of supplies".
- Name heading, Filter…: "contains", "starts with", "ends with"; Escape: the focus back on the Name heading.
- Quantity on hand, Filter…, "is at most" 499: "13 of 155 rows", RTN-7687, YTY-5462, KVV-6957, last TZX-2522 (Q7),
  the focus on the new chip. The heading's Filter… again opened that chip ("is at most", 499), not an empty popup.
  "is between" From 500 To 10: "From must not be after To.", From marked invalid, the popup open. From 10 To 500: the
  chip "Quantity on hand is between 10 and 500" in place, "4 of 155 rows" under all, "45 of 155 rows" under any.
- Enter on the second chip's x: "37 of 155 rows", the focus on "Remove filter Category is any of supplies"; Enter
  again: "155 rows", the focus in the search box.
- Sorted Category, Unit cost, Name: the Unit cost heading's name reads "Unit cost (sorted ascending, 2 of 3)". The
  Sort popover is a dialog named "Sort"; Enter on the second key's Remove left the focus on "Remove Name", then on
  "Remove Category"; Escape gave it to "Sort · 1".
- 390x844: no "/" hint in the search box, the page scroll width 390, the Sort popover from x 32 and the Unit cost
  filter popup from x 16 (both measured while opening).
- Console: no error and no warning.
- Not seen on screen: the Sort popover closed once after two "Then sort by" choices in a row in the scripted browser;
  not looked into.

## Rework step A, "The first look"

### What was built

- Schemas and contract: `table/Facet.ts` (FacetRequest, FacetValue, Facet with a "Not set" count),
  `table/TableView.ts` (ColumnView, TableView, ColumnLayout), the widened `ConditionOperator` and `ConditionKind`,
  the kit's filter lists widened (Exact on numbers, text, booleans and days). `TableSource.facets(query, requests)`,
  answered by the held source with `withoutProperty`, `facetValues` and `facetBounds` (`table/Facet.rules.ts`).
- Today's words for every comparison, per kind of column, in today's order (`QueryWords.data.ts`, `operatorsFor`);
  today's heading sort (`sortFirst`); quick facets (`setFacet`, `facetChosen`); Reset (`clearAll`).
- Today's frame, heading, toolbar, quick filter, View list and search box carried into `primitives/` over the query
  and view atoms (`tableQuery`, `tableView` in `DataTableView.atoms.ts`, `facetsShown`).
- Today's Items columns the row can name: 13 of 15, with today's headings, widths and step-aside queue imported from
  `@inventory/catalog-web/Items/ItemColumnLayout.data`. Active and Discontinued cannot be named: both read `stocking`,
  the three-shape union the adapter refuses.
- A "Today's" tab (`reference/`, deletable): the design system's `ListTable` over the same rows.

### Seen on screen, 2026-12-04 (1440x900, `.scratch/shots/parity-A-*`)

- Toolbar, quick filter trigger, heading triggers, body cells, the frame and the View list: the same class strings
  on both tabs. The frame's region and a number's cell differ only as explained below.
- Category popover: Not set 0, components 29, finished-goods 26, packaging 28, raw-materials 35, supplies 37 (the
  facet oracle's counts). Ticking supplies: "37 of 155 items", a supplies badge, Reset. Ticking Not set alone: "0 of
  155 items", "No items match these filters."
- Qty on hand, Desc: the first rows read 4,869 EA, 4,808 EA, 4,779 EA; aria-sort descending; the chevron down.
- Search "zzzq": "No items match “zzzq”. Clear the search".
- View: the stepped-aside columns unticked; ticking Tags shows it after Qty on hand.

### Differences left, each explained

- The derived table opens with today's Items step-aside (7 of 13 shown at 1184 px of content); `ListTable` steps
  none aside and scrolls sideways.
- A number's cell is today's Items cell (`div.text-end`); `ListTable`'s is a held list's span.
- The empty row says the Items page's words; `ListTable` says "Nothing matches … Show all".
- `ListTable` pins its first column and shows the pager (the page footer is the ruled removal; pins come in step C).
- Not set is always listed, first (where today's held list lists an empty text), with its count.
- Added draws the full time and who added it; today's says a relative day (`formatDate` is not imported, ruling 8).
- The assistant is not in the toolbar (the Sort and Filter menus came in step B).


## Rework step B, "The menus"

### What was built

- Today's sort menu, filter menu, slider, calendar and range boxes carried into `primitives/` over the query: the
  rows of the filter menu are `FilterMenuRow` (`table/FilterMenu.ts`: a condition of the query, or one still being
  written), held per menu in `FilterMenuScope` (`primitives/FilterMenu.atoms.ts`) and read and written through
  `table/FilterMenu.rules.ts` and `table/QueryEdit.rules.ts` (`setOrderBy`, `setRange`, `setDays`, `withConditions`).
  Pure helpers of the slider and calendar: `primitives/RangeFilter.rules.ts`; the keys: `primitives/MenuKeys.rules.ts`.
- The Items wiring (`DataTableMenus.component.tsx`): Sort and Filter after the quick filters, the filter menu's
  fields in the table's column order (`menuFields`), Unit and Lot tracked read as lists (`itemsFilterKinds`), the lists'
  counts and the sliders' bounds from the facets. Today's Items shows no slider or calendar: a strip above the table
  draws them on Qty on hand, Unit cost and First received, and the Today's tab draws today's own over the same rows
  (`reference/TodaysMenus.component.tsx`).
- A code sorts by the words shown (`codeWordsOf`), and one matrix test of thirteen data types
  (`test/table/FilterMenu.matrix.test.ts`): the comparisons offered, the leaves they write, and each leaf withheld, with why.

### Seen on screen, 2026-12-04 (1440x900, `.scratch/shots/parity-B-*`)

- Through the menus, the oracle's rows: Q1 (Qty on hand Desc: XPT-5900, GWV-6853, KZW-7683), Q2 (Category Asc, Unit
  cost Desc: GQE-1239, TLE-8163, PHG-5450 … VBM-0657), Q3 (First received Asc: TAP-3952, YFK-3237, EBV-7767 …
  CVZ-8180), Q5b (Name starts with steel, sorted by Name: 11, MAS-4587 … GCV-0767), Q10 (Name contains TAPE: 4,
  YTY-5462 … EZN-7803), Q6 (Category has any of supplies: 37), Q7 (and Qty on hand is less than 500: 13,
  RTN-7687, YTY-5462, KVV-6957), Q8 (the join set to or: 66). All agree.
- The sort menu with two keys, the filter menu with two rows, the slider open and the calendar open: the same class
  strings on both tabs (compared element by element). The slider's bounds read 0 to 4426 on both.
- The calendar's range wrote "2026-12-04 - 2026-12-11" on its button (ruling 8's label, listed under "Still
  provisional"); Clear removed it.

### Differences left, each explained

- The filter menu's lists show each value's count from the facets; today's client table lists none.
- The sort menu offers Lot tracked (the ordering policy orders a yes or no); today's Items turns its sort off.
- Reset sorting empties the sort; today's Items goes back to SKU ascending (the experiment's query has no sort of its
  own).

## Rework step C, "The rest of parity"

### What was built

- Held columns as today's (`placeHeld`, `shownLayout` in `table/TableView.rules.ts`; `ColumnLayout.pin`): sticky,
  `bg-background`, z-20, the mixed hover colour, offsets from the held widths before or after. Items holds Name. The
  scrolling region is padded inline by the held widths (`scrollPadding`), so a cell scrolled into view stops at a held
  column's inner edge. At rest a held column still lies over whatever column scrolls under it (Every type at 1440:
  the end of the Decimal values under Blanks); that is asked.
- `dir` on the frame and every popover; `labels` on the heading menu, the View list and the faceted filter.
- The address (`table/TableAddress.ts`, `.rules.ts`): today's compact keys (`sort`, `joinOperator`, `search`, one key a
  filtered column), written only when they read back the same, else the tree whole under `where`; `hide` and `pin`
  for the view; a per-table prefix; a bad key refused with why and said over the table. Round-trip properties.
  `TableKeep` (address or local) behind the query and view atoms (`table/TableKeep.atoms.ts`); the page puts Items in
  the address (`web.main.tsx`), the tests and Every type keep their own atoms.
- One frame drawn from a binding (`DerivedTable.binding.ts`, `DerivedTables.bindings.tsx`): phone cards
  (`primitives/DataTableCards.component.tsx`) with the toolbar above in `px-3 pb-2`, the skeleton in the view's
  columns and widths, the menus, strip and View behind disabled stand-ins, no toolbar when no rows are held, a
  display-only column (Every type's Blanks, held at the end).
- The "Every type" tab (`EveryType.data.tsx`, `EveryType.atoms.ts`): one column of each of the 13 types through
  `Metadata.fromSchema` (Byte, Short and Float through value types), 40 generated rows with blanks.

### Seen on screen, 2026-12-04 (`.scratch/shots/parity-C-*`)

- 1440x900: Category supplies, Unit cost Desc, SKU hidden, then a reload: the address read
  `?sort=unitCost.desc&category=in.Supplies&hide=sku,…`, the header "37 of 155 items", the first rows $59.56, $55.82,
  $55.42, SKU gone, the Category badge "supplies".
- 1440x900, the menus' module held back 6 s: the range buttons, Sort, Filter and View disabled where they then load.
  The skeleton was not seen: the rows arrive in the page before a frame is drawn.
- Every type scrolled 600 px sideways: String stays at 37 px, Blanks held at the end.
- Every type, one reading per type (row 2, then the filter menu's operators):
  String "Sample 2" (contains, does not contain, is, is not, is empty, is not empty, starts with, ends with);
  Boolean "No" (is, is not); Byte "-91", Short "-30,057", Integer "-775", Long "1,000,000,007", Float
  "1.100000023841858", Double "0.142857", Decimal "3.175" (each: is, is not, the four comparisons, is between, is
  empty, is not empty); Date "2024-02-02" and Timestamp "Feb 1, 2024, 7:30 PM" (is, is not, before, after, on or
  before, on or after, between, empty, not empty); Array "fragile" (has any of, has all of, has none of, empty, not
  empty); Struct "Width: 3.5 · Unit: cm" (empty, not empty). Quick filter Boolean: Not set 8, false 0, true 0 under a
  "Struct is empty" row; ticking Not set left rows 5, 10, …, 40, and the address stayed empty.
- 390x844: cards with the name as heading and labelled lines, the blank reorder point left out, no sideways scroll;
  Sort above the cards opens "No sorting applied". Today's tab: the held list's cards, reorder point "Not set".

### Differences left, each explained

- The Boolean quick filter says false and true; today's says Yes and No (the floor gives booleans no words).
- A Float shows its single-precision digits (1.100000023841858); an empty String shows nothing, not "Not set".
- `hide` writes every hidden column whenever the hidden set differs from the one the table opened with; with none
  hidden it writes `show`, the columns shown that the table opened hidden, never an empty `hide=`. An empty `pin`
  writes no key and reads back as opened (no control reaches it).
- View loads lazily, as the menus do; today's does not.
- On the Every type tab the header line still counts the items.
- The commit that put Items in the address imports the Every type files the next commit adds: the commit between does
  not compile on its own.

## After the parity review

### What changed

- Booleans read Yes and No in every facet, list and value (the kit's words), Yes first. "Not set" is offered only
  where a held row is blank, or while ticked.
- Items opens on SKU ascending; the address writes `sort` only when it differs; Reset sorting returns to it.
- The range buttons sit in the toolbar after the quick facets; the page is the window's height, so the table scrolls
  in its frame under its heading. The header line counts the shown table's rows in its noun ("40 rows").
- Added reads the day and who, the full time in its title; an empty text reads "Not set"; a Float reads in its fewest
  digits, and a typed number against it is read in single precision.
- A day picked against a Timestamp keeps the instants on that day (`table/DayOnInstant.rules.ts`, in the reader's
  zone: see "Still provisional") and reads back as the day. "Has all of" with one value reads back.
- Facets: under "any", a value counts the rows ticking it shows (the others, or the facet's own choice with it); under
  "all", the rows the other filters leave (both since decided:
  `decisions/2026-12-04-a-facet-counts-what-ticking-it-shows.md` and
  `decisions/2026-12-04-a-facet-counts-the-rows-the-other-filters-leave.md`). Slider bounds under "any" span the
  searched rows.
- The filter menu keeps the query's join, and is made again for each table, so Every type's filter no longer writes
  into the Items address. Every type's Array lists its elements.
- The address refuses a sort key that is not a sortable column, a `where` naming another column, a value that is not
  one of a column's options, a reversed range and a `where` over 4000 characters, and never throws.
- The Today's tab shows Active and Discontinued, read from the stored items whole, and says how it differs from Items.
- Today's theme switch is in the header; the Boolean value select stays controlled (today's warned); the popovers
  keep a 16 px gutter on a phone; focus moves to the next control after a Remove or Reset; the scratch Vite server
  optimizes every page module's dependencies at start (a lazy menu reloaded React once).
- Schemas: `HeadingMode`, `TableTab` through `$I`; `EveryTypeRow`, `Size`, `FacetChoice`, `FilterMenuState` Opaque
  classes; unions branched by their own `match` or `guards`. The matrix holds each Every type column's sorting and
  comparisons.

### Differences left, each explained

- Active and Discontinued are not on Derived: they read `stocking`, which the adapter leaves out, and a decision says
  a left-out field is never read. Asked of Benjamin. (Since answered: build 2 step A derives them.)
- A Boolean offers no "is empty" in the filter menu, as today's (rule 1 says every column): asked.
- Back does not step back through edits: the address is replaced, as today's.
- No cell holds a control (People's role, Remove): asked whether the parity bar covers it.

## Build 2 step A, "Derived properties and formats"

### What was built

- A table may add a derived property (`table/Derived.ts`, `Metadata.withDerived`): Active and Discontinued are
  computed once from the stored stocking where the rows are held (`ItemsDerived.data.ts`), so they sort, filter, facet
  and draw as stored properties. They are back on the items table in today's places, headings, widths and words;
  Active is a select filter, as today's. Stocking is still left out by name, and nothing is said to be "not shown":
  the note is gone.
- A formats policy per data type (`core/ValueFormat/ValueFormat.policy.ts`): the kinds of rule, number formats and
  presets each of the thirteen types admits, and `checkFormat`, which refuses a rule the type does not admit or a
  sibling that is missing or not text, naming both fields. A thirteen-row matrix test holds it.
- Printing (`core/ValueFormat/ValueFormat.behavior.ts`): a number goes to Intl as its own decimal digits, a scale or a
  ratio moves its decimal point exactly, a duration is written by hand, a day from its own parts, an instant in the
  rule's zone. A value a rule cannot print is refused with why (`Drawn.Refused`, said in the cell in red).
- A column's own format (`Override.format`): Qty on hand and Reorder point are a custom unit read from the row's UoM,
  and their hand-written cells are gone. "3,911 BX" is checked row by row against the old cell's text, on both samples.
- Format choices (`table/FormatChoice.ts`, `FormatChoice.rules.ts`): each rule a column's type admits, with the
  parameters its table declares (PF2, decided:
  `explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md`). A
  blank sibling gives no text, so the rule prints the value alone, and an instant's fixed zone falls back to the
  reader's (PF1, the port's rule and not asked, `siblingText` in `core/ValueFormat/ValueFormat.behavior.ts`). Items declares Unit cost in
  USD and the quantities in their UoM; Every type declares one of each parametric rule, so every number format, every
  preset and a yes or no's words are reachable. The view keeps the chosen id (`ColumnView.format`); the address writes
  `format=<column>.<id>` only where it differs from the opened view, and refuses a column or an id it does not know.
- The heading menu's Format entry, after Asc, Desc and Hide: Default, then each choice beside the column's first shown
  value drawn in it. The screen works the previews out, so no row reaches the heading.

### Seen on screen, 2026-12-04 (`.scratch/shots/build2-A*`)

- Derived and Today's, both with every column shown, read the same text in all 155 rows by 15 columns, headings in the
  same order (compared cell by cell by SKU over Today's four pages).
- Qty on hand > Format lists Default 2,455 BX (ticked), Number 2,455, Thousands 2.5K, Millions 0M, Billions 0B,
  Percent 245,500%, Per mille 2,455,000‰, Basis points 24,550,000 bp, With its unit 2,455 BX. Thousands: row 1 reads
  2.5K and the address `?format=quantityOnHand.Number.Scale.Thousands`; a reload keeps it; Default gives 2,455 BX
  back and the key goes.
- Unit cost > Currency, short (USD): $27, $24, $312, $3.4. Currency (USD) keeps $3.3756 and $18.2055 whole (since the
  third review Default is that reading and Currency (USD) is not listed beside it). First
  received > Date: "Wed, Sep 11, 2024". An address naming no column or a format its column lacks is refused above
  the table with why.
- Every type: String, Array and Struct have no Format entry; each other column lists its choices; Timestamp > "Time, in
  Asia/Tokyo" reads 9:30:00 AM for 00:30Z. The submenu was looked at in the dark theme too.
- 390 wide: the cards carry Active and Discontinued lines, and a chosen format.
- A throwaway oracle (session scratchpad, never committed) recomputed Thousands, Currency and Percent from the shown
  Default text with Python's Decimal: 465 cells, no difference.

### Differences left, each explained

- Lot tracked, Active, Tags, Discontinued, Dimensions and Vendors kept today's plain headings, so they had no Format
  entry. Since decided: such a heading gains a menu of Format and Group by alone where they apply (see "Decided, the
  second round" at the end).
- Millions and Billions of a quantity read "0M" and "0B" (one decimal, as Thousands): the rule's own rounding.
- "Currency, short" rounds, by what it is; "Currency" never does.
- A Date's "Date" preset writes the weekday ("Wed, Sep 11, 2024"), as the port's preset says.

## Build 2 step B, "Totals, coverage and the median"

### What was built

- The port's metrics gain Filled (the rows holding a value) and the percentile, taken as the median
  (`core/Aggregation`). The policy rows: every type counts Filled and Distinct; numbers add Sum, Average, Min, Max and
  the median; a day Min, Max and the median; an instant Min and Max, no median (PT7, read from the port's percentile
  policy, which `explorations/data-table/decisions/2026-12-04-thirteen-types-every-format-and-metric.md` takes each
  type's metrics from; not asked). The kit reads each
  type's calculations from the policy, never a list of its own.
- The totals row as data (`table/Totals.ts`): a calculation per column, kept in the view (`ColumnView.total`) and the
  coverage switch (`TableView.coverage`); a summary request, and what comes back: a count, a value held exactly with
  the data type it is drawn as and its unit, Not set, Mixed units, Out of range, or Not numbers (a list column asked for
  arithmetic; since the review the policy refuses that before it is worked out).
- The arithmetic (`table/Calculate.rules.ts`), pure: blanks skipped; decimals and longs summed exactly, whole numbers
  bounded as safe integers, a decimal by its stated precision, floats and doubles as a double in the order the rows are
  held (PT6: the port gives a Sum a Numeric result; not asked); an average rounded once, half to even, two decimals
  past the values (PT3, decided: `decisions/2026-12-04-an-average-of-whole-numbers-shows-two-decimals.md`; for a
  column whose type states its decimals, PT8 below); the median of an even count the exact mean of the middle two, of
  days the earlier (PT2, decided: `decisions/2026-12-04-the-median-of-an-even-count.md`); a list's distinct values by
  element (PT4, decided: `decisions/2026-12-04-distinct-of-a-list-counts-its-elements.md`); Mixed units for every
  calculation of a quantity when its
  rows holding a value hold more than one unit (PT1, decided:
  `decisions/2026-12-04-every-value-calculation-reads-mixed-units.md`).
- A source's summary (`TableSource.summary`, `table/Summary.rules.ts`): the rows the query's filter and search keep,
  in held order; each calculation held first to the port's metrics policy (a refused one is `MetricNotAllowed`, said
  in words); coverage for each shown column when it is on. The summary atom is a function of the view
  (`summaryOf`, `everyTypeSummaryOf`) and is in each table's binding.
- The address: `total=<column>.<calculation>` (a list) and `coverage=on`, each written only when it differs from the
  opened view; a column or a calculation it does not know, or another coverage, is refused with why.
- On screen: the totals row held at the foot of the table's own scroll region over a hairline, no colour, the row
  count under the first column while nothing is chosen there ("155 items"); under each other column a menu (None, then
  the column's calculations), its trigger saying "Calculate" only on hover or focus. A result reads its calculation's
  name, muted, then the value in the column's format (the chosen one, else its own), every digit kept: a number rule
  with no cap of its own shows as many decimals as the value holds (`everyDigit`). Counts are plain whole counts
  (PT5: a count is a number of rows, not a value of the column; not asked). A total of another data type than its column (a sum of bytes, an average) is drawn by that type's
  floor; a value its column's value type refuses (an average of unit costs with six decimals) by the decimal floor.
- The coverage line: View > Coverage adds a second heading row, "110 of 155" under each column, small and muted.
- On a phone the totals read as one block after the cards: the row count, then each chosen calculation. The block
  reads them; choosing one is done under the table's columns, so a phone cannot choose (see below).

### Seen on screen, 2026-12-04 (`.scratch/shots/build2-B-*`)

The oracle is a throwaway script in the session scratchpad (never committed): Python's Decimal over the stored rows of
the messy sample, apart from the engine. Its numbers are also written into `test/DataTable.totals.test.ts`, which compares
every calculation of every column in four slices with them.

- Derived, nothing chosen, 1440x900 light: the same headings, rows, widths and chrome as build A's screenshot, and the
  totals row at the foot reads "155 items" under Name, every other cell empty.
- Unit cost > Sum: "Sum $20,580.0011" (oracle 20580.0011); the address `?total=unitCost.Sum`. Qty on hand > Sum: "Sum
  Mixed units", its title "BX, L, KG, EA, M".
- Category finished-goods (26 rows): Unit cost Sum "$11,179.75", Qty on hand Sum "61,542 EA" (oracle 11179.75 and 61542
  EA); then Median "2,778.5 EA" and Average "$429.9904" (oracle 2778.5, 429.9904); the count reads "26 items".
- View > Coverage: `coverage=on`; the line reads 26 of 26 under each column but Vendors "20 of 26" (oracle 20). A reload
  of that address keeps the two calculations and the line.
- UoM BX (44 rows), dark theme, First received shown: Name Filled "44 of 44", Unit cost Median "$11.27", Qty on hand Sum
  "87,424 BX", First received Median "2022-03-16"; coverage First received "36 of 44", Vendors "34 of 44". All as the
  oracle says.
- Every type: the menus list Count, Filled and Distinct for every type, then Sum, Average, Min, Max and Median for
  numbers, Min, Max and Median for Date, Min and Max for Timestamp. Long Sum "665,000,004,655", Byte Average "-12.12",
  Timestamp Max "Dec 24, 2024, 5:30 PM" (not oracle-checked; the matrix test draws each).
- 390x844 dark: after the 44 cards, "44 items", "Name · Filled 44 of 44", "Unit cost · Median $11.27", "Qty on hand ·
  Sum 87,424 BX"; no sideways scroll.

### Differences left, each explained

- A phone cannot choose a calculation: the block after the cards only reads what was chosen (rule 5 asks for the block;
  a menu for each of fifteen columns in it would be a list of its own).
- The average of unit costs shows six decimals; since the review it reads in dollars with every digit ("$132.774201",
  PT8); since Benjamin's answer it is rounded to a cost's own decimals and drawn as money, "$132.7742"
  (`decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md`). In a narrow column the calculation's name
  is left out whole (the menu's name and the hover say it) before the number gives way.
- Display-only columns (Every type's Blanks) have no calculation.

## Build 2 step C, "Groups and relative dates"

### What was built

- Groups as data (`table/Group.ts`): the value a group holds (the wire's operand and, where the column reads a unit
  from a sibling, that unit; or Not set), a group's path (each level's key as text), and one level asked of a source
  (the column and the sibling its unit is read from). The view keeps `groupBy` (the columns, outermost first) and
  `closed` (the paths of closed groups); all are open at first.
- Which columns may group rows comes from the port's `allowedGroupings`, read by the data type's tag
  (`table/Group.rules.ts`, `groups`): every scalar type groups, a list and a group of fields never do (decision
  no-grouping-by-a-list-column). The kit now reads each type's groupings from the policy; one matrix test holds the
  thirteen rows to it (`test/table/Group.matrix.test.ts`).
- The tree (`groupTree`), pure: at each level a group for each value (and each unit beside it, PG1, decided:
  `decisions/2026-12-04-a-quantity-groups-by-its-value-and-unit.md`), Not set for the blank ones, in the column's own
  order (a code by the words shown) with Not set last; each group's count and the totals row's calculations over its
  rows (`totalOf` again, over the group's rows in held order); at the last level the keys of its rows. A source's
  summary carries the groups (`TableSummary.groups`); a grouping a column does not allow is refused as
  `GroupingNotAllowed`, said in words ("Rows are not grouped by Tags.").
- The address: `group=<column>,<column>` and `closed=<path>,<path>` (each path a quoted list of its keys, Not set an
  empty text). A column it does not know, one that may not group, or one named twice is refused with why.
- On screen: a Group menu after Sort and Filter (View stays last), made from the sort menu's parts (a field list, the
  bin, the grip, "Add grouping", "Reset grouping"; no direction); "Group by" in a heading's menu after Format, ticked
  while the rows are grouped by it (on a plain heading too, since PH1 was decided). A group is a row tinted as a heading: in the first
  column a button with `aria-expanded`, a chevron, the value drawn as its cell would with no row
  (`ResolvedColumn.drawValue`, `table/GroupHeading.rules.ts`: the chosen format, else the column's own, with the
  group's unit; a code in its owner's words), "· 29 items", a step in per level; under each column the calculation
  chosen in the totals row, over the group's rows. Rows come under their group in the query's order. The count line and
  the totals row still count rows.
- On a phone, each group's heading (the same button) comes above its cards, a step in per level; the cards keep their
  layout.
- Relative date ranges as data (`table/RelativeRange.ts`): `Last7Days`, `Last30Days`, `ThisMonth`, `ThisYear`, kept on
  the query as `within` (a column and its range), never as days. `TableSource.held` reads today from the clock when the
  query runs, in the reader's zone (the zone rule of `DayOnInstant.rules.ts`, under "Still provisional"), and writes
  each range into the filter as its days (`resolveWithin`): a day column on or after the first and on or before the last, an instant
  column as the instants of those days. Which days a choice covers is PR1 (`rangeDays`), decided as built:
  `decisions/2026-12-04-a-quick-range-counts-today-and-the-whole-month.md`.
- The address keeps `within=firstReceivedOn.Last30Days`; a column that holds no days or a range it does not know is
  refused by name.
- Today's filter menu has no "is relative to today" (its date operators are Is, Is not, before, after, on or before,
  on or after, between, empty, not empty, and there is no `dt/` folder), so nothing was carried. The calendar filter
  gains four quick choices above the calendar, two a row, the chosen one filled and named on the trigger ("First
  received | Last 30 days"); picking days replaces it, Clear and Reset clear it.

### Seen on screen, 2026-12-04 (`.scratch/shots/build2-C-*`)

The oracle is a throwaway script in the session scratchpad (never committed), Python over the stored rows of the messy
sample; its group counts and subtotals are also written into `test/DataTable.groups.test.ts`, its range counts into
`test/DataTable.relative.test.ts`.

- Derived, nothing chosen, 1440x900 light: the same headings, rows, widths and cell text as build B's screenshot, and a
  Group button between Filter and View. The added button makes the toolbar wrap at 1440: the search is alone on its row
  and the table starts 44 px lower (fixed after the review: see "Build 2 review fixes").
- Group > Add grouping (listed Name first; the field list offers SKU, Category, UoM, Unit cost, Qty on hand, Reorder
  point, Active, Lot tracked, First received, Discontinued, Added; no Tags, Dimensions or Vendors), changed to
  Category, then UoM: `?group=category%2Cuom`. With Unit cost Sum and Qty on hand Sum chosen, the group rows read, as
  the oracle says: components · 29 items $554.7511 Mixed units; BX · 13 $253.1856 30,135 BX; EA · 16 $301.5655 39,219
  EA; finished-goods · 26 $11,179.75 61,542 EA; packaging · 28 $205.67 Mixed units (BX 18 $124.41 32,837 BX, EA 10
  $81.26 14,941 EA); raw-materials · 35 $7,662.45 Mixed units (KG 20 $3,808.95 32,687 KG, M 15 $3,853.50 33,705 M);
  supplies · 37 $977.38 Mixed units (BX 13 $330.29 24,452 BX, EA 11 $297.34 19,900 EA, L 13 $349.75 8,804 L). Rows
  inside a group in SKU order. The header still reads "155 items", the totals row "155 items".
- Clicked "Category: packaging": `closed=Packaging`, its 28 rows and two inner groups gone (170 body rows to 140); a
  reload keeps it closed and the others open. Open and closed group rows are tinted alike, light and dark.
- Category's heading menu reads Asc, Desc, Hide, Group by (ticked); unticking it leaves `group=uom`.
- `?group=firstReceivedOn`: 133 groups, 2019-01-02 first, "Not set · 22 items" last, counts adding to 155.
- `?group=tags`: "The address held what this table could not read, so it was left out: group: rows are not grouped by
  "tags" (a list or a group of fields)." and no groups.
- 390x844, `?group=category,uom&closed=Components`: headings "components · 29 items" (closed), "finished-goods · 26
  items", "EA · 26 items" a step in, then its cards as before; no sideways scroll.
- With the browser's clock fixed at 2025-12-06 noon: First received > Last 30 days reads "2 of 155 items" (oracle 2),
  the trigger "First received | Last 30 days", `?within=firstReceivedOn.Last30Days`, a reload keeps it; This year
  "14 of 155 items" (oracle 14); picking days on the calendar replaced it with `firstReceivedOn=between...` and no
  choice pressed. The chosen choice is filled, light and dark; at 390x844 the popover is 250 px wide.

### Differences left, each explained

- Fixed after the review: until the rows are grouped Group is its icon alone, and the toolbar keeps its one row
  (PC1, decided as built: `decisions/2026-12-04-group-is-an-icon-until-rows-are-grouped.md`). Once grouped it widens to "Group 2" and the row wraps as it did before.
- A phone can open and close groups but shows no subtotals on the headings; the totals block after the cards reads the
  whole, each total at the end of its line.
- A relative range is not listed in the Filter menu: it is the calendar's, and it is ANDed with the filter whatever the
  join, outside the chips, so a facet still leaves out its own chips and counts the "any" join's alternatives.
- While a new summary is on its way the groups shown are the last ones; a row the new query added shows once it comes.

## Build 2 review fixes

### What changed

- Facets under a relative range: the ranges are a filter of their own, ANDed outside the chips
  (`withinFilter` in `table/RelativeRange.rules.ts`, `Held.within` in `table/Facet.rules.ts`), so a facet leaves out
  its own chips under "all" and counts the "any" join's alternatives as it does with no range; a column's own range is
  left out of its own calendar bounds.
- A source holds each calculation to the policy row of the column's own type (`allowedMetrics[type]` in
  `table/Summary.rules.ts`): a list admits only Filled and Distinct; Sum or Average of a list is `MetricNotAllowed`.
  A sum or average that finds no number reads "Not numbers", never 0 and never a thrown error. An average of floats
  divides first when the sum would overflow. A refusal of range reads "Out of range" (above or below).
- The address: `show=` stays after a heading's action when the view only shows columns it opened hidden; a second
  format or a second total for one column is refused by name; a column named as one of the address's own keys
  (`within`, `group`, `total`...) is a table problem, `NameIsAKey`.
- Every type declares on each number column every parameter its policy row admits (currency, unit, standard unit,
  affix, duration, and labels on the four whole types), and the format matrix derives each row from the policy.
- Distinct under a column that reads a unit counts value-and-unit pairs through the same equality grouping uses
  (PG1, now one rule in `Calculate.rules.ts`): Qty on hand's Distinct is 130, as its groups are.
- A group heading names its unit whatever format is chosen ("0 BX", "0 EA" under Number).
- An average of money reads in dollars with every digit ("$132.774201", PT8, `kit/ExperimentKit.data.ts`; since decided
  otherwise, see "Benjamin's four answers").
- A float total is held at 7 significant digits, a double at 15 ("763.4", "21.45", "2.714286"; PT9, decided:
  `decisions/2026-12-04-a-float-total-shows-the-digits-its-type-keeps.md`; `floatTotal` in `table/Calculate.rules.ts`).
- Millions and Billions keep two significant digits where one decimal would read a value as 0 ("0.0025M"); a format
  choice whose rule is the column's own is not listed beside Default (Qty on hand no longer lists "With its unit").
- "Relative to today" reads "Relative to today, within a day", so its preview of an older day reading as a date is said.
- Every plain-text cell carries its text on hover, as today's do (Category, UoM, Unit cost, Qty on hand, Active, Lot
  tracked and every format's printed text).
- A total's calculation name is read whole or not drawn ("S…" is gone); the trigger's name and hover say it.
- A group row's first-column subtotal is never cut: the button's value gives way ("compon… · 29 items 29 of 29").
- The phone's totals block puts each total at the end of its line, in figures that line up.
- Group is its icon alone, named on hover and to a screen reader, until the rows are grouped (PC1, decided,
  `primitives/DataTableGroupMenu.component.tsx`), so with nothing chosen the toolbar is one row again.

### The order of the work

Ruling 1 orders each part as schema, then contract, then implementation. It was not kept in three places of build 2:
`FormatInput` and `FormatRefused` came in the same commit as the printer that reads them (7667da6b4); the totals
arithmetic (44f36bcab) came before the `TableSource.summary` contract, which came with its implementation
(d604b1f0f); and "groups as data" (c84ad4739) already held `groupTree`. Nothing is rewritten on this scratch branch;
the next part keeps the order.

### Seen on screen, 2026-12-04 (`.scratch/shots/build2-fix-*`)

- 1440x900 light and dark, Derived, nothing chosen: the search and every button on one row (y=134), Group a 36 px
  icon between Filter and View whose hover reads "Group"; the table's heading at y=185. Group > Add grouping: the
  popover stays open, the button widens to "Group 1", `?group=name`.
- 390x844 light: Sort, Filter, Group and View on one line, the cards starting where build A's did.
- `?total=name.Filled,unitCost.Sum,quantityOnHand.Sum&group=category,uom`, light and dark: "compon… · 29 items 29 of
  29", "BX · 13 items 13 of 13"; the totals row "Filled 155 of 155", "$20,580.0011" with no name (its hover and the
  menu's name "Calculation under Unit cost: Sum"), "Sum Mixed units".
- The same address at 390x844, light and dark, at the end: "155 items", then "Name · Filled 155 of 155", "Unit cost ·
  Sum $20,580.0011", "Qty on hand · Sum Mixed units", each figure at the line's end (x=374, as the cards' numbers).
- Ticked Category supplies and UoM EA: Category's facet reads components 16, finished-goods 26, packaging 10,
  raw-materials 0, supplies 11; UoM BX 13, EA 11, KG 0, L 13, M 0. Adding `within=createdAt.ThisYear` (every row was
  added in 2026) leaves each count the same; `createdAt.Last7Days` reads "0 of 155 items".
- `?total=unitCost.Avg`: "Average $132.774201". `?total=unitCost.Avg,unitCost.Sum`: the line "total: "unitCost.Sum" is
  a second calculation of unitCost." `?show=firstReceivedOn`, then Name > Desc: the address keeps `show=` and First
  received stays shown.
- Qty on hand > Format: Default 2,455 BX, Number 2,455, Thousands 2.5K, Millions 0.0025M, Billions 0.0000025B,
  Percent, Per mille, Basis points; no "With its unit". Format Number, then Group by: "0 BX · 6 items", "0 EA · 11
  items", "0 KG", "0 L", "0 M". `?total=quantityOnHand.ExactDistinct&group=quantityOnHand`: "Distinct 130", 130 groups.
- Every type: Float Sum "763.4", Float Median "21.45", Double Median "2.714286"; the Array menu lists None, Count,
  Filled, Distinct. Date > Format lists "Relative to today, within a day". Float > Format lists fifteen choices, each
  parameter one included (its first value is 0, so each preview reads 0); since the third review fourteen, Number being
  what Default writes.
- First row's cells: hover titles "components", "BX", "$26.99", "2,455 BX", "Yes", as Today's tab carries them; SKU
  and a "Not set" carry none on either tab.

## main's day as an instant

Main changed the catalog's `IsoDate`: its decoded value is no longer the year-month-day text but a `DateTime.Utc` at
midnight UTC on the written day (the encoded side is still the text); `firstReceivedOn` and Stocking's
`Discontinued.on` follow it. The merge of main broke 15 tests and 7 type-check lines here. The table's Date stays the
experiment's `Day` ("a calendar day reads as written", "the day brand stays local until graduation").

### What was built

- Schema: the catalog's day value type is a codec, `CatalogDay` in `kit/CatalogValueTypes.data.ts` (module-private:
  it carries IsoDate's identifier, which is the match, so it is not named through the experiment's composer). Its
  encoded side is IsoDate's decoded instant, its decoded side `Day`, read from the instant's UTC parts
  (`DateTime.formatIsoDateUtc`), never the reader's zone. An instant that is not midnight UTC on a day from year 1000
  fails IsoDate's own check and is not read. `catalogDayOf` exports the same reading for a value read outside a field.
- Contract: `ValueType.reading(codec, { dataType })` in `table/ValueType.ts` names a value type whose fields hold
  something other than the table's value; its `read` is the codec's decoding. A `PropertyReader` now gives the row's
  own value (`get`, typed by the row) and the table's value (`value`), with `reads` saying whether they differ.
- Implementation: the one place a held value becomes the table's value is `readingOf` in `table/Metadata.ts`. Each
  reader looks up the value type its definition names (found by the identifier on the field's schema, as the adapter
  classified it, never by the field's name) and reads through it. A value the reading refuses is kept as held, so the
  column's guard draws it as Mismatch, never as blank or as a day beside it. The metadata keeps its value types, so a
  table with derived properties keeps the reading; a run-time table reads with its kit's.
- Everything the table does with a value reads `value`: drawing and format previews (`table/Resolve.ts`), facets,
  order, groups, totals, search and the filter interpreter. An override's cell receives `get`, the row as held (a
  catalog day's override gets the instant, as today's Items cell does), after the table's reading of it is of the
  column's type; an override's words are never given a value read through a value type (`isHeld`), since that is not
  the row's own type.
- The classification is unchanged: IsoDate's decoded node is a declaration the adapter does not know, which the value
  type settles as a Date by IsoDate's identifier; a field of instants with no day's identity is still refused by its
  name (`UnknownDeclaration`), and a `DateTimeUtc` field is still a Timestamp.
- Discontinued (`ItemsDerived.data.ts`) reads the stocking's instant through `catalogDayOf`. The Today's tab writes
  both days as main's Items cells do (`DateTime.formatIsoDateUtc`), sorts by that text, and its menus' calendar reads
  the instant's epoch milliseconds (`DateTime.toEpochMillis`, the same number `Date.parse` gave the text).
- Tests: the 15 that failed pass with the oracle numbers unchanged; `test/kit/CatalogValueTypes.test.ts` holds that a day
  reads as written with the zone set to America/Noronha (midnight UTC is 22:00 the evening before) and Europe/Moscow
  (03:00 that morning) in values, cells, an "is" filter and the order; that a day is found by identity under names no
  catalog field has; that an override gets the instant; that an instant not at midnight UTC draws as Mismatch; and that
  a field of instants with no identity is refused by name.

### Seen on screen, 2026-12-04 (1440x900 light, the browser in America/Chicago, `.scratch/shots/build2-isodate-*`)

- Derived, View > First received and Discontinued: ABA-6174 2024-09-11, ADK-2379 2022-05-13, BMV-3215 2019-09-11 and
  Discontinued 2026-04-14, AAT-7076 Not set and Not set, as the file writes them; no Mismatch in 155 rows.
- First received's calendar: Dec 1 alone, "0 of 155 items" (`firstReceivedOn=eq.2025-12-01`); Dec 1 to Dec 3, "1 of
  155 items", CCS-4847 2025-12-02. "Last 30 days" (the page's clock reads 2025-12-06): CCS-4847 2025-12-02 and
  KUX-3681 2025-12-06, "2 of 155 items", as the file's days in that range are.
- Totals under First received chosen in its menu: Min 2019-01-02, Max 2025-12-06, Median 2022-07-15; Discontinued
  Median 2026-02-25. Each is the oracle's.
- First received > Group by: 133 groups, the first "2019-01-02 · 1 item", the last "Not set · 22 items"; the group
  counts add to 155 and the count line reads "155 items".
- Today's: both days read as Derived does (BMV-3215 2019-09-11 and 2026-04-14); Asc on First received puts the 22
  blanks first, as before the merge; its menus' calendar opens on December 2025 and the Filter count reads 1 after
  picking. Not seen: the phone width and the dark theme, which this change does not touch.

## The second review's fixes

### What changed

- CodeRabbit's comments on the pull request, each fixed with a test first where a rule was wrong, or declined with why:
  a quick facet ticks and unticks by the value's text (`tickedChoice`); the slider keeps the range it set when a box
  gives an end the column cannot hold (21.5 on a whole number: the box is marked, `setRangeOf`); the local atoms of a
  table that keeps its state in its own atoms outlive an unmount (`Atom.keepAlive`); the filter menu's value box is
  keyed by field and operator, its one-value list stays controlled, and its rows made again from the query never reuse
  a key a pending row holds; only a text column sorts by the words shown; a list condition is read back only when every
  leaf names the column; the address names a refused type with the right article ("is not an Integer"); days picked in
  the calendar on a column of instants are written and read back as the filter menu writes them there
  (`setInstantDays`, `instantDaysChosen`). Today's tab shows today's skeleton while its rows load, says why when they
  cannot be read, counts its rows in the header line, sorts Added by time, and passes today's blank rule to its cards.
- PH1, PT5 and PC1 were each one named rule carrying its PROVISIONAL comment: `headingHasMenu`
  (`DerivedTable.binding.ts`: the six plain-label headings get no Format and no Group by; since replaced by
  `headingEntries`, see "Decided, the second round"), `formatCount`
  (`primitives/CellFormat.rules.ts`: Count, Filled and Distinct drawn as plain whole counts; since read as a count of
  rows, not a value of the column, and not asked, no longer PROVISIONAL) and
  `groupIconAlone` (`primitives/GroupMenu.rules.ts`, read by the Group menu and by the toolbar's stand-in while the
  menu loads; since decided as built, and its comment names the decision's path, no longer PROVISIONAL).
  `namingUnit` in `table/FormatChoice.rules.ts` says it rests on PG1 (since decided, and named by its decision's path).
- A chosen calculation always shows its name, in quiet small text on its own line above the value; the value is lined
  up with its column below. The totals row is one line high while nothing is chosen and two once anything is, every
  cell's words on the lower line, and the scroll region keeps rows clear of it (`scroll-pb-14`). A group row's subtotals
  are the value alone, on one line.
- A Timestamp's Format menu lists "<format>, in <zone>" only for a format the zone changes (`readsTheZone`): ISO 8601
  prints the instant in UTC whatever the zone, so it is listed once. A test reads every choice of every Every type
  column over every row of the fixture and one at the moment it runs, and finds no two that read the same (since the
  third review it reads Default too, and the Items table over the messy sample).
- A day cell (First received, Discontinued) sets no hover title and lines its figures up, as today's Items day cells;
  the Name cell says its title on hover once.

### Kept as they are

- On Every type at 1440 the end-pinned Blanks column covers the end of the Decimal values at rest: this is today's
  sticky behaviour (a held column lies over what scrolls under it), so nothing changed.
- A refused address entry stays in the address; the refusal is said above the table, as before.
- Every type keeps its view in its own local atoms, not in the address.

### Seen on screen, 2026-12-04 (`.scratch/shots/build2-fix2-*`)

- 1440x900 light, `?total=name.Filled,unitCost.Sum,quantityOnHand.Sum&group=category,uom`: the totals row 52 px high;
  "Filled" over "155 of 155" under Name, "Sum" over "$20,580.0011" under Unit cost and "Sum" over "Mixed units" under
  Qty on hand, each name at the column's end above its value; the group rows "compon… · 29 items 29 of 29 $554.7511
  Mixed units", one line with no names. The scroll region's bottom padding reads 56 px.
- 1440x900 dark, `?total=uom.Filled,isActive.ExactDistinct,unitCost.Avg`: "Filled" over "155 of 155" in the 107 px
  UoM column, "Average" over "$132.774201" in Unit cost, "Distinct" over "2" in the 97 px Active column, every name
  and value whole; "155 items" under Name on the lower line. With nothing chosen the row is 36 px and the padding 40 px.
- Derived with First received and Discontinued shown: ABA-6174's "2024-09-11" and BMV-3215's "2026-04-14" carry no
  title and line their figures up; the Name cell carries one title ("Oak Sanding Disc").
- Every type, Timestamp > Format, dark: Default, then each preset beside its "in Asia/Tokyo" variant, "ISO 8601
  2024-01-01T00:30:00.000Z" once, with no zone variant.
- Qty on hand's slider: 20 typed in the first box gives `quantityOnHand=between.20,4869` and "124 of 155 items"; 21.5
  then marks the box (`aria-invalid`) and the address and count stay.
- 390x844 dark: the totals block after the cards reads "155 items", "UoM · Filled 155 of 155", "Unit cost · Average
  $132.774201", "Active · Distinct 2"; no sideways scroll. Today's cards leave out a blank line (AAT-7076 has no Reorder
  point, First received, Discontinued or Vendors line), as the Items page's cards.
- Not seen on screen: the Group stand-in (it shows only while the menu's code loads), the calendar on a column of
  instants (no table puts one there), and the light theme at 390x844.

## The third review's fixes

### What changed

- A kit entry may say the format rule its cell writes (`Entry.writes` in `table/Kit.ts`): the floor's number cells
  write Number (every digit, thousands separators), its instant cell Date and time, short, in the reader's zone (today's
  `when`), and the catalog's money cell Currency in US dollars with every decimal (`kit/ExperimentKit.data.ts`). A
  column's `writes` is its own format, else that rule where no override's cell draws it (`table/Resolve.ts`), and its
  Format menu leaves out a choice of that rule (`catalogued` in `table/Table.ts`). So Unit cost no longer lists
  "Currency (USD)" beside Default (both read "$26.99" in all 155 rows), Every type's seven number columns no longer
  list Number, and its Timestamp no longer lists "Date and time, short" (its Asia/Tokyo variant stays). Qty on hand and
  Reorder point keep Number: their Default carries the unit.
- The test that reads every choice now reads Default too, on Every type and on the Items table over the messy sample,
  each with one more row received, discontinued and added at the moment it runs (`test/table/FormatChoice.matrix.test.ts`).
  What it holds: no two entries of a menu read the same for every value a column can hold. It does not hold for the
  Items data alone: no day there is within a day of today, so "Relative to today, within a day" reads as Date on First
  received and Discontinued, and as Date and time on Added, in all 155 rows.
- "Relative to today, within a day" is listed whatever the column holds and comes last among the presets on a day and
  an instant alike, before the patterns (PF3, `relativeLast` in `table/FormatChoice.rules.ts`: listed wherever the type
  admits it, as
  `explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md` lists
  every admitted rule; not asked). Its preview
  still shows that it falls back to the date.
- The calendar's days on a column of instants are tested against the filter menu's own row (`rowFrom`, `queryOfRows`)
  on Every type's instant, and against the rows whose local day the platform's clock puts there
  (`test/table/QueryEdit.test.ts`). The totals cell's test reads the visible text in order, a name drawn screen-reader-only
  or transparent not read, instead of class names. Today's columns moved to `reference/TodaysColumns.data.tsx`, where a
  test holds that Added sorts by time (Jan 2 before Jan 10) and that a card leaves off exactly what Derived draws as
  blank, row by row. The other four fixes of the second review (the Today's header's count, its skeleton and failed
  read, the filter menu's value box keyed by field and operator, its one-value list controlled) have no test: they were
  seen on screen.
- Every effectful test runs `Effect.fnUntraced`, never `Effect.gen` inside an arrow. The IsoDate bridge and
  `Kit.byValueType` point to P1 and P4 ("this rests on ...") instead of opening as the rule; both are since decided,
  and each comment names its decision's path.

### Readings of this pass

- PF1, a blank sibling (`siblingText`, `core/ValueFormat/ValueFormat.behavior.ts`): the value printed alone, an
  instant's fixed zone falling back to the reader's. Read from the port's rule, and not asked.
- PF3, the relative choice (`relativeLast`, `table/FormatChoice.rules.ts`): listed always, last among the presets.
  Read from `explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md`,
  and not asked.

### Kept as they are

- Reset filters leaves the focus where the browser puts it, as today's `onFiltersReset` in
  `packages/foundation/ui-system/ui/src/components/data-table/data-table-filter-menu.tsx` moves none (rework rule 1,
  today's wins; CodeRabbit #5).
- The View menu's search matches a column's id, not its label ("on hand" does not find Qty on hand), as today's
  `data-table-view-options.tsx` gives each item `value={column.id}` and no keywords (rework rule 1; CodeRabbit #8).
- Today's tab's header counts the rows the reference table holds, not the rows its own search or quick filters leave:
  `ListTable` (`@inventory/ui/ListTable.component`) gives the page no count of the rows it shows, and nothing under
  `packages/` is edited. Typing "sanding" in its search leaves "155 items" above 5 rows. A known difference of the
  reference tab.
- On Every type at 1440 the end-pinned Blanks column still covers the last 12 px of Decimal at rest (Decimal ends at
  x=1327, Blanks starts at 1315; the region scrolls 1998 px in 1366). Today's held cell sets no border or shadow
  (`getCellClassName` in today's `data-table.tsx`), and rework rule 1 keeps its classes exactly.

### Seen on screen, 2026-12-04 (1440x900 light, `.scratch/shots/build2-fix3-*`)

- Derived, Unit cost > Format: Default $26.99, Number 26.99, Thousands 0.027K, Millions, Billions, Percent 2,699%, Per
  mille, Basis points, Currency, short (USD) $27; no "Currency (USD)".
- First received > Format: Default 2024-09-11, Date, Month and year, Relative to today, within a day (last, reading Wed,
  Sep 11, 2024). Added > Format: Default, Date, Month and year, Date and time, Date and time, short, Time, ISO 8601,
  then Relative to today, within a day (last; it was second before).
- Every type, Integer > Format: Default -900, then Thousands -0.9K and the rest; no Number. Timestamp > Format: Default
  Dec 31, 2023, 6:30 PM, then Date, Date in Asia/Tokyo, ..., "Date and time, short, in Asia/Tokyo" with no plain
  "Date and time, short", ISO 8601, the two relative choices, then the two patterns.
- Today's tab after the move of its columns: the same fifteen headings and first row as before ("Fiberglass Crate",
  "XRR-0266", ..., "Dec 31, 2025 · Sample import").
- Today's tab, "sanding" typed in its search: 5 rows, the header still "155 items" (kept, above).
- Not seen: the dark theme and 390 wide; no colour or layout changed.

## Benjamin's four answers

Benjamin answered four of the questions this build asked, by dialog on 2026-12-04. Each rule names its decision by
path where it is built; none is provisional now.

### Decided

- PT1, Mixed units: Sum, Average, Min, Max and the median read "Mixed units" when the rows holding a value hold more
  than one unit of the column's own definition, whatever format draws it
  (`decisions/2026-12-04-every-value-calculation-reads-mixed-units.md`; `likeWithLike` in `table/Calculate.rules.ts`).
  Built as he chose; nothing changed but the comment.
- PT8 and the money part of PT3, an average of money: the average of a column whose type states the most decimals its
  values may hold is rounded once, half to even, to those decimals, and drawn through the column's own cell or chosen
  format (`decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md`). He chose against what was built
  ("$132.774201"). The decimals are read from the value type's own schema, never restated: `ValueType.decimals` in
  `table/ValueType.ts` is the last number of decimals the schema's guard admits (a cost's, from `UnitCost`), the adapter
  states it as the column's `Decimal` scale (`table/Classify.rules.ts`), and `averageOf` in `table/Calculate.rules.ts`
  rounds to it. The money cell (`Cell.MoneyTotal` in `kit/ExperimentKit.data.ts`) now draws only a total no cost holds,
  such as a median between two costs with a fifth decimal. Every other average keeps PT3, since decided as built
  (`decisions/2026-12-04-an-average-of-whole-numbers-shows-two-decimals.md`).
- PG1, a quantity grouped with its unit: 10 EA and 10 BX are two groups and two values to Distinct
  (`decisions/2026-12-04-a-quantity-groups-by-its-value-and-unit.md`; `sameInItsUnit` in `table/Calculate.rules.ts`,
  read by `table/Group.rules.ts` and `namingUnit` in `table/FormatChoice.rules.ts`). Built as he chose.
- PF2, the Format menu: each rule a column's data type admits, with the parameters its table declares, and no editor
  (`explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md`;
  `formatChoicesFor` in `table/FormatChoice.rules.ts`). Built as he chose.

### Checked

- A throwaway oracle (session scratchpad, never committed) worked out the average Unit cost with Python's Decimal,
  quantized half to even to 4 decimals: all 155 rows 132.7742 (exact 132.77420064...), Supplies 26.4157, Finished
  goods 429.9904, UoM BX 16.0883, and each group of Category then UoM. `test/DataTable.totals.test.ts` and
  `test/DataTable.groups.test.ts` hold those numbers; `test/table/Calculate.test.ts` holds a stated scale's half-to-even ties
  (0.125 to 0.12, 0.135 to 0.14) and `test/table/Metadata.test.ts` that the cost's stated decimals are the most `UnitCost`
  admits.

### Seen on screen, 2026-12-04 (1440x900 light, `.scratch/shots/build2-answers-*`)

- Derived, Unit cost > Calculate > Average, no filter: the address reads `?total=unitCost.Avg` and the totals row
  "Average" over "$132.7742".
- Category quick filter, supplies ticked (`category=in.Supplies`, "37 of 155 items"): "Average" over "$26.4157".
- No filter, Group > Add grouping, Category, then a second grouping, UoM (`group=category,uom`): components $19.1293
  (BX $19.4758, EA $18.8478), finished-goods $429.9904 (EA $429.9904), packaging $7.3454 (BX $6.9117, EA $8.126),
  raw-materials $218.9271 (KG $190.4475, M $256.90), supplies $26.4157 (BX $25.4069, EA $27.0309, L $26.9038); the
  totals row "Average $132.7742". Each as the oracle says, in dollars with at least two decimals, as the cells above.
- Not seen: the dark theme and 390 wide (no colour or layout changed), and a chosen format on Unit cost with Average.

## Decided, the second round (2026-12-04)

Benjamin answered four more by dialog. One went against what was built; three confirm it.

- PH1, a plain heading: a heading today's Items shows as a plain label (it cannot be sorted and today's gives it no
  Hide) gains the others' heading arrow, opening only what applies to its column: Format where it has format choices,
  Group by where its type may group (`decisions/2026-12-04-a-plain-heading-gains-a-menu-for-format-and-group.md`). He
  chose against what was built. One rule says which entries any heading's menu holds: `headingEntries` in
  `primitives/HeadingMenu.rules.ts` (Sort and Hide only where today's heading offers them; Format and Group by where
  they apply), read by `DataTableColumnHeader`, which is its label alone when the rule lists nothing. The screen says
  only whether today's heading is plain (`HeadingMode.Label`); `headingHasMenu` is gone. `test/primitives/HeadingMenu.test.ts`
  holds a sortable column, a plain column with both, with one, with none; `DataTable.component.test.tsx` that a plain
  heading's trigger is the same markup as a sortable one's.
- PC1, the Group button: an icon alone until rows are grouped
  (`decisions/2026-12-04-group-is-an-icon-until-rows-are-grouped.md`; `groupIconAlone`). Built as he chose.
- PR1, the quick ranges: today counts; This month and This year are the whole month and year
  (`decisions/2026-12-04-a-quick-range-counts-today-and-the-whole-month.md`; `rangeDays`). Built as he chose.
- PT2, the median of an even count: the mean of the middle two, of days the earlier
  (`decisions/2026-12-04-the-median-of-an-even-count.md`; `medianOf`). Built as he chose. An instant still has no
  median (PT7, read from the port's percentile policy, which
  `explorations/data-table/decisions/2026-12-04-thirteen-types-every-format-and-metric.md` takes each type's metrics
  from; not asked).

### What each plain heading lists, on Items

- Active and Lot tracked: Group by alone. Items declares no yes-or-no words, and a Boolean's one format rule needs
  them (decision a-column-lists-every-admitted-format-with-declared-parameters), so neither has a Format entry yet.
  Since decided: Items declares one more pair for each, "Active / Inactive" and "Lot tracked / Not tracked"
  (`decisions/2026-12-04-a-yes-no-column-offers-the-words-its-table-declares.md`), so both now list Format too.
- Discontinued: Format (Default, Date, Month and year, Relative to today, within a day) and Group by.
- Tags, Dimensions and Vendors: neither (a list and two groups of fields have no formats and may not group), so each
  stays today's plain label.
- On "Every type" every heading already had today's menu; the display-only Blanks heading stays a plain label.

### Seen on screen, 2026-12-04 (`.scratch/shots/build2-ph1-*`)

- 1440x900 light, Derived, every column shown from View: the six headings' menus as listed above. Discontinued >
  Format > Date: Brass Pallet Wrap reads "Tue, Apr 14, 2026", Zinc-Plated Sheet 4x8 "Fri, Feb 14, 2025", Rubber Coil
  "Sun, Apr 27, 2025" (`format=discontinuedOn.Date.DateFormatDate`). Lot tracked > Group by: two group rows, "Lot
  tracked: No · 121 items" and "Lot tracked: Yes · 34 items" (155 in all), the toolbar's Group widened to "Group 1",
  and the heading's Group by ticked.
- Against "Today's", every column shown: the fifteen headings' widths are the same (200, 104, 136, 84, 104, 136, 116,
  76, 100, 150, 124, 124, 176, 232, 180 px), each label starts at the same place (8 px into Name, 17.9 into Unit cost,
  29.8 into Qty on hand, 8.5 into the rest), 14 px, weight 400, the same colour, 9 px from the top. The one
  difference: on Derived the arrow (16 px and a 6 px gap) leaves Active 37 px for its 39 px label and Lot tracked
  61 px for its 70 px, so both are cut ("Acti…", "Lot trac…"); on Today's they read whole. Reorder point is cut on both.
  Since decided: the two columns open 22 px wider, 98 and 122 px, so both labels read whole beside the arrow
  (`decisions/2026-12-04-a-column-widens-for-its-headings-arrow.md`).
- The "Today's" tab draws these six through `ListTable`, which gives each a menu with Hide and no arrow; the real Items
  page (`ItemColumns.rules.ts`) heads them with a plain string, as the decision describes.
- 1440x900 dark: Active's menu (Group by) and Discontinued's Format submenu, Date ticked. 390x844 light and dark: the
  cards have no headings; the grouping chosen from the heading shows as the "No · 121 items" heading over its cards.

## Decided, the third round (2026-12-04)

### The "Today's" tab's six plain headings stay as `ListTable` draws them

The real Items page heads Lot tracked, Active, Tags, Discontinued, Dimensions and Vendors with a plain string
(`header: labels.isActive` and so on in `buildColumns`, `packages/catalog/web/src/Items/ItemColumns.rules.ts`), and
passes those TanStack column definitions to `useDataTable` in its own screen (`ItemsPage.screen.tsx`). The "Today's"
tab is `ListTable`, which cannot be given them or told to draw a plain heading from outside `packages/`, so nothing
changed:

- `ListTable` takes `ListColumn`s, not column definitions; it makes its own (`makeList` in `ListTable.runtime.ts`).
  `ListColumn` has no field for a heading.
- Every column that has a `value` is headed by `drawing.header`, a constant of `ListTable.component.tsx`
  (`ListTableCellHeader`, which is `DataTableColumnHeader`), and is made with `enableHiding` true for all but the
  first column. `DataTableColumnHeader` is a plain label only when the column can neither sort nor hide, so a column
  with `sortable: false` still gets a menu holding Hide.
- The one plain heading `ListColumn` can ask for is a column with no `value`: `makeList` then makes a display column,
  which cannot be hidden from View, is not searched, gets no hover title and loses the cell's look. The real page's
  six columns can be hidden from View, so that would trade one difference for three.
- `ListScope` (`ListTable.atoms.ts`) takes the drawing as input, but the body that reads it, `ListBody`, is not
  exported, so another drawing cannot reach the table without editing the package.

The tab keeps saying in its note above the table that it is a held list, not the Items page.

## Build 3 step A, "Move, pin and resize a column"

### What was built

- The view keeps its columns grouped by pin, start then none then end (`groupByPin`), so one array is the drawn order
  of the headings, the View list and the cards. `table/TableView.rules.ts` adds `moveColumn`, `reorderColumns`,
  `pinColumn`, `unpinColumn`, `resizeColumn`, `resetWidth`, `widthRange`, `widthForEdge`, `drawnEdge` and
  `inViewOrder`. A move swaps a column with its nearest shown neighbour in its own pin group; Unpin puts a column back
  in its defined place among the unpinned ones, so pin then unpin gives the view back.
- The address gains `order=` (every column, only when the order is not what the definition and the pins give) and
  `width=<column>.<px>` (only the columns sized apart from how they opened); `pin=` keeps its reading, a set read in the
  definition's order, so columns pinned in another order also write `order=`. An address written before this step
  reads as it did (held by a test against the values the reader at `9f4b6a91e` gave); an unknown column, a column
  twice, a width outside 48 to 800, a second width and a key said twice are refused with why
  (`table/TableAddress.rules.ts`).
- A heading's menu lists Move left, Move right and Pin to start or Unpin after Group by, decided by `headingEntries`
  over four new `HeadingFacts`. The Sort, Filter and Group menus and the View list read the columns in the view's
  order (`inViewOrder`).
- Each column of the view has a resize handle on its heading's trailing edge (`DataTableResizeHandle`): a 6 px strip,
  transparent at rest, in the ring colour on hover, focus or drag. It is a separator named "Resize Unit cost" whose
  value is "104 pixels". It is not a Tab stop: F2 on the heading's menu button reaches it, F2 or Escape leave it.
  While a drag or an arrow key lasts, the width is a draft in an atom (`primitives/ColumnResize.atoms.ts`); the view
  and the address take it once, when the gesture ends, and only if it changed.
- In a table narrower than its frame, the browser stretches every column in proportion (`table-fixed`, `w-full`), so
  while one column is dragged the others widen or narrow with it. That is the browser's stretch, not a fault. The
  drag sets the width that puts the drawn edge under the pointer (`widthForEdge` solves the stretch back).
- The View list gives each column a grip from the sort list's parts. The grip sits outside the item and is
  transparent until the item is hovered, so the list reads as it did. The grips are no Tab stop: the list keeps
  today's one stop, its search box, and Ctrl+Up or Ctrl+Down moves the highlighted column a place. Each run of the
  list (held at the start, held nowhere, a column the definition holds) is its own sortable, so a drag never crosses
  pinned columns (`runOf`, `stepInList`). A live region says each move by the column's label and its place among the
  listed columns ("Unit cost moved to position 3 of 14 columns."), and a refused step says why.
- The cards follow the table's order; their heading stays the title column.
- Tests: `test/table/TableView.moves.test.ts`, `test/table/TableAddress.moves.test.ts`, `test/primitives/ColumnResize.test.ts`, and
  `test/table/ViewGestures.property.test.ts`, which runs gesture sequences (moves, the View list's reorder, pins, hides,
  widths) on both tables. A move never loses or repeats a column, the view stays grouped by pin, a definition-pinned
  column keeps its place, and every width is whole and from 48 to 800. Pin then Unpin moves only its column, and the
  address reads every view back. A drag sets the whole width that a layout model written in the test (each column
  spread in proportion to its set width, display columns included, at any spread) draws nearest the pointer: within
  1 px wherever the table is spread at most twice, else within half a step of the spread.

### Seen on screen, 2026-12-05 (`.scratch/shots/build3-A-*`)

- At rest, 1440x900 light: the headings, set widths (200, 104, 136, 84, 104, 136, 98, 232) and drawn widths, the first
  row, the totals row, the View list's entries and the document's Tab order through the toolbar and the table were
  the same as the record taken before the step. With every column shown, the set widths read 200, 104, 136, 84,
  104, 136, 116, 98, 122, 150, 124, 124, 176, 232, 180. At 390 the first three cards read as before. Each heading
  menu lists its old entries first: Name has Asc, Desc, Group by, Move right, Pin to start. Unit cost has Asc, Desc,
  Hide, Format, Group by, Move left, Move right, Pin to start.
- SKU's menu, Move right: the headings read Name, Category, SKU, UoM; the focus stayed on SKU's heading; the address
  gained `order=`; a reload kept it; the View list read Category, SKU, UoM. Move left: Name, SKU, Category, and no
  key.
- Every column shown, Unit cost's menu, Pin to start: Unit cost first and sticky, `pin=unitCost.start`. With the
  frame scrolled 600 px, Unit cost stayed at its start edge and Name was drawn at -495 px. Its menu then listed Asc,
  Desc, Hide, Format, Group by, Unpin. Unpin put it back between UoM and Qty on hand and wrote no key.
- Unit cost's handle: opacity 0 at rest, 1 on hover with a resize cursor. A drag of 40 px gave 144 px and
  `width=unitCost.144`; a click on the handle with no movement wrote nothing and opened no menu; a double click gave
  104 and no key. F2 on its heading's menu put the focus on "Resize Unit cost". Right three times read 128 px and
  `width=unitCost.128`, Left 120, Enter 104 with no key, and Escape returned to the menu button. A click on the
  heading's arrow of Unit cost, Qty on hand and Name still opened the menu (each arrow ends 2 px before the strip).
- At the default view, which is stretched, a drag of Unit cost's edge by 30, 60 and -20 px kept the edge within
  0.2 px of the pointer. At -45 px the width stopped at 48.
- The View list, with Tags shown: its grip was transparent and showed on hover. On the grip: Space, then Up six times,
  then Space put Tags after Category in the list and in the headings, with the list still open. A mouse drag below
  Added put it last.
- Every type: String (pinned by its definition) lists Asc, Desc, Group by and no Move or Pin; Boolean lists Move
  right but no Move left; the end's Blanks has no handle.
- 390x844: `?order=sku,name,uom,category` keeps "Brass Washer M6" as the card's heading, then SKU, UoM, Category.
  `?pin=unitCost.start` puts the Unit cost line first under the same heading.
- Dark: the menu's Move left, Move right and Pin to start line up with Hide, with their icons. The focused handle is
  a ring-coloured line on Unit cost's trailing edge.

### Differences left, each explained

- The group's button and the totals' row count stay in the first drawn column, as before. With Active moved first
  (122 px) and the rows grouped by Category, the group's name is cut to nothing and the row reads "· 29 items"; the
  button's name still says "Category: components · 29 items". With Sum chosen under a pinned Unit cost, the count
  "155 items" gives way to the sum, as it does under Name. Handed up, not changed. (Since decided and built: see
  "Decided, the fourth round".)
- Each heading holds a separator now, so a screen reader in browse mode meets "Resize <label>" in every heading.
  It is not a Tab stop and not drawn, so the Tab order and the look at rest are unchanged.
- The View list's grips were Tab stops inside the popover (14 more than today's list); since the review they are not
  (see "The review of build 3").

## Build 3 step B, "Keyboard movement through cells"

### What was built

- The grid's moves are data and one pure rule. `primitives/GridMove.ts` holds a line (the headings, a group's row, an
  item's row, the totals), a cell named by its line's key and its column's id, the cell holding the tab stop with the
  places it had, the keys the grid reads and what a key does (`Focus`, `Open`, `Close`, `Stay`, `Pass`).
  `primitives/GridMove.rules.ts` decides: `gridKeyOf` (which key presses are the grid's), `gridIntent` (where a key
  goes), `settle` (which cell holds the stop when its own is no longer drawn), `pageLines` and `revealDelta` (how far
  the region scrolls so a focused cell clears the held heading, columns and totals).
- The table is one tab stop. Up and Down move a line over the heading, the groups' rows, the rows and the totals; Left
  and Right a cell; Home and End to a row's ends; Ctrl+Home to the heading's first cell and Ctrl+End to the totals'
  last; Page Up and Page Down by the lines a screen holds, never past the first or the last body line. Enter or Space
  on a heading or a total opens its menu (the button's own press). A group's row is one stop: Left closes it, Right
  opens it, Enter or Space toggles it, and it keeps the column it was entered from, so Down goes on in that column.
  Every key the grid reads and that moves nothing is kept from the browser and the control: Down on the totals opens
  no menu, an arrow at an edge scrolls nothing, Space on a cell does not page the region. Tab leaves the grid, and
  Shift+Tab comes back to the cell left. `/`, Ctrl+Shift+S, Ctrl+Shift+F, F2, Backspace and Delete are not the grid's.
- The frame marks each row with its line (`data-grid-line`, `data-grid-kind`, `data-grid-open`) and each cell with its
  column (`data-grid-column`); a heading's and a total's menu button and a group's button are their cell's focus
  target (`data-grid-target`). Every cell and button is drawn with `tabindex="-1"`; `primitives/GridRegion.runtime.ts`
  reads the lines and columns from the drawn table, asks the rules, and gives the one stop `tabindex="0"`. The stop
  lives in the frame's atom (`primitives/GridFocus.atoms.ts`, one per drawn frame, never in the address).
- Focus followed: a click on a cell or a heading, and a menu giving focus back, make that cell the stop. Each draw that
  adds or removes rows or cells settles the stop again: a hidden column hands it to the column now in its place, a
  filtered or closed-away row to the row now at its place, the heading only when no row is left. When the focused
  cell itself went (Hide from its own menu), focus goes to the settled cell.
- A focused cell shows the theme's focus ring (`ring-ring`, inset), as the menu buttons already did; a group's button
  keeps the button's own ring.
- The resize handle's keys stay its own (`resizeKey`): the grid reads no F2, and on the handle it passes Left, Right,
  Enter and Escape to it and keeps every other key from moving off it.
- A heading's or a total's menu now gives focus back to its button without scrolling (`returnFocusInPlace`). Before,
  Escape from a totals menu scrolled the rows by 666 px; seen at build A's last commit and gone after.
- Tests: `test/primitives/GridMove.test.ts` (each case of the ruling), `test/primitives/GridMove.property.test.ts` (over any
  outline of groups, rows and columns: a key lands on a cell that exists, the stop names one, Down then Up and Right
  then Left come back, the page keys stay in the body, Ctrl+Home and Ctrl+End are fixed points, a cell scrolled into
  view lies in the room that shows rows), and markup tests on the frame (lines and columns marked, no `tabindex="0"`
  in the markup, no role added).
- Not built: entering a cell that holds controls with Enter and leaving it with Escape. No body cell holds a control
  today (the cells, Every type's Blanks included, draw text), so there is nothing to enter; a future link in a cell
  would need it, and no test yet stops one from adding a Tab stop.

### Seen on screen, 2026-12-04 (1440x900, `.scratch/shots/build3-B-*`)

- Tab from View: focus on Name's heading, the only element of the table with `tabindex="0"`. Down: row 1's Name,
  "Brass Washer M6". Right three times: UoM, "BX". Up: UoM's heading. Enter: its menu, Asc, Desc, Hide, Group by,
  Move left, Move right, Pin to start. Escape: back on UoM's heading. Down: "BX" again.
- From a heading, End: Vendors' heading (a plain label, the cell itself focused). Home: Name's heading. Ctrl+End:
  "Calculation under Vendors", the region unscrolled; Down there: still on it, no menu. Enter: None, Count, Filled,
  Distinct; Escape: back on it with the region still at the top.
- From the totals, Up: the last row, scrolled so its foot sits on the totals (0 px between). Page Up: 17 rows up,
  its top on the heading's foot (0 px). Page Down twelve times: the last row, and no further. Ctrl+Home, Down twice:
  "Oak Sanding Disc", the region back at the top. Tab: out of the table. Shift+Tab: back on "Oak Sanding Disc". `/`:
  the search box. Ctrl+Shift+S from a cell: the Sort menu opened. Space on a cell: nothing moved or scrolled.
- Rows under the heading: focus on row 4, the region scrolled 400 px, Up: row 3 drawn with its top on the heading's
  foot (the region at 74 px).
- A click on Unit cost's heading (its menu opened), Escape, Right: Qty on hand's heading. Unit cost's own menu, Hide:
  focus on Qty on hand's heading, which now stands in its place.
- `?group=category`: from Unit cost's heading, Down: the "components · 29 items" button; Down: row 1's Unit cost,
  "$26.99"; Up, Up: Unit cost's heading. On the group's button, Left: `aria-expanded` false; Left again: unchanged;
  Right: true; Enter and Space each toggled it.
- F2 on Unit cost's heading: "Resize Unit cost", "104 pixels"; Right twice: 120 px; Up: still on the handle; Escape:
  Unit cost's heading.
- Every column shown with Unit cost pinned to the start: from row 1's Unit cost, End: Added, the region scrolled
  720 px; Left twelve times: SKU, scrolled to 200 px so SKU starts at the pinned column's edge; Left: Name, scrolled
  to 0; Left: Unit cost, nothing scrolled. Every type: Tab, End, Down, Left, Ctrl+End, Up all moved as on Items,
  Blanks (the display-only end column) included.
- The focus ring on a row's UoM cell, light and dark: a green ring inside the cell; on a group's button, the button's
  own soft ring (`build3-B-focus-cell-light.png`, `build3-B-focus-group-light.png`, `build3-B-focus-cell-dark.png`).
- At rest, against the record taken before the step: the headings, set and drawn widths, the first row, the totals
  row, every heading menu's entries, the totals menu, the View list, every column's widths with all shown and the
  first three cards at 390x844 read the same. What differs: the cells' markup carries the new attributes, and the
  table holds one Tab stop where it held 15.

### Differences left, each explained

- Tab into the table while the rows are scrolled scrolls them when the stop is a heading or a total: Chrome scrolls a
  held row's button "into view" before any listener runs (900 px became 567). Today's frame did the same with its 15
  stops; the arrow keys never do it (they focus without scrolling and scroll by `revealDelta`). Not fixed.
- Ctrl+Home and Ctrl+End reach the held heading and totals without scrolling the rows, since both are always in view.
- The rows are read from the drawn table. Build C draws only some rows of a long list, so its window has to tell the
  rules about the lines it does not draw (Page Down, Ctrl+End).

## Build 3 step C, "Virtualised rows"

### What was built

- A long source. `source/LongSample.rules.ts` repeats the messy sample 97 times: 15,035 items. Copy 1 is the held
  rows as they are; copy k of a row takes the name "<name> (k)", a SKU under a three-letter prefix no held SKU uses
  (`freePrefixes`) and an id of its own, so every id, SKU and name across copies is distinct, and the names that
  repeat inside the held sample repeat inside each copy exactly as there. The scratch source builds it once, on the
  first read of "Long" (`Effect.cached`), never at load. It is the file switch's third choice,
  "items_messy.csv × 97"; the first two stay the files they were (`fileSamples`). Held by `test/source/LongSample.test.ts`
  (count, distinct ids and SKUs, every SKU valid, every row encodes and decodes, the quantity and unit-cost sums 97
  times Messy's).
- The window rule, pure: `table/RowWindow.ts` (a run of lines with the room above it, a window, its input, a line's
  kind, the two pitches, the view in steps) and `table/RowWindow.rules.ts`. A body of more than `virtualFrom` (500)
  lines draws `rowWindow`: every line the view meets, `overscanLines` (10) more each side, and the line the grid's
  focus is on wherever it is, as a run of its own when it lies apart. Each run carries the room above it and the
  window the room below, drawn as spacer rows, so the region scrolls as if every line were drawn. The view is rounded
  to steps of four lines (`scrollBand`), so a scroll works the window out again every four lines, not every pixel.
  The lines' heights are measured from the drawn rows, the median per kind (`measuredPitch`), 37 px until measured.
  Held by `test/table/RowWindow.test.ts` (the cases of 15,035 lines at the top, the middle, past the end and with a kept
  line) and `test/table/RowWindow.property.test.ts` (over any heights, view and kept line: the rooms and the drawn lines
  add up to the body's height, the runs are in order and apart, every line the view meets is drawn, the kept line is
  drawn, no more is drawn than the view, the overscan and the kept line need; a view in steps holds the view).
- The frame. Only the body reads the window: `primitives/RowWindow.atoms.ts` holds one frame's view in steps and
  pitches, `primitives/RowWindow.runtime.ts` follows the region's scroll (one read a frame) and size and re-measures
  the rows when the drawn ones change, writing an atom only when its value changed. The heading, the totals row, the
  toolbar and the count line are not drawn again by a scroll. The totals, the counts, the groups and their counts
  are worked out over all rows, as before. Spacer rows are `aria-hidden`, borderless and keyed above, between and
  below, so the kept row is never remounted. While windowed, and only then, the table carries `aria-rowcount` (the
  lines plus the heading and the totals) and each drawn row its `aria-rowindex`, and the region drops scroll
  anchoring (`overflow-anchor: none`). A body of 500 lines or fewer draws as before, markup for markup.
- The keyboard and the window agree. The grid's outline for a windowed body comes from the screen's lines
  (`BodyLines`: how many, each one's kind, key and openness), not from the drawn rows, so Page Down, Ctrl+End and the
  arrows move over every line. A key that lands on a line not drawn sets the stop; the window keeps that line, and
  the grid focuses it after the next draw and scrolls it clear of the heading and the totals. The focused line stays
  drawn while the region is scrolled away from it, so focus is never lost to a scroll.
- The screen draws each line's element once a screen draw (`drawnLines` in `DataTableScreen.screen.tsx`), so a scroll
  draws only the lines new to the window. Before that cache a fast scroll dropped frames (long tasks to 145 ms).
- The totals and groups are worked out again only when what they are asked changes (`summaryOf` in
  `DataTable.atoms.ts` compares the request by its schema): moving, pinning, sizing a column or opening a group no
  longer reruns them (critique F19). Closing a group on Long went from 466 to 320 ms.
- Markup tests on the frame (`test/primitives/DataTable.component.test.tsx`): 155 and 500 lines draw every row with no
  row count, row index, spacer or anchoring class; 2,000 lines draw 43 rows, a spacer of the rest's height, row
  count 2002 and row indexes 1, 2 and 2002.

### Seen on screen, 2026-12-04 (1440x900 light, `.scratch/shots/build3-C-*`)

- "items_messy.csv × 97": the count line and the totals read "15,035 items", the table `aria-rowcount` 15037, 34
  rows drawn at the top. The switch took about 1.05 s (1.86 s grouped by Category). The region's scroll height was
  556,367 px, 15,035 lines of 37 px and the heading and totals.
- Scrolled to 278,000 px, 20 slow and 40 fast wheel steps, then to the end: the heading held at the top and the totals
  at the bottom; the rows under the heading, in the middle and over the totals were item rows every time, never a
  spacer. The last row carries `aria-rowindex` 15036. Measured pitch: 36.5 px for the first row and 37 px the rest.
  A slow wheel: no long task, the longest frame 17 ms. A fast wheel (1,500 px a step): tasks of 50 to 55 ms, in the
  development build.
- Unit cost's Sum on Messy $20,580.0011, on Long $1,996,260.1067, 97 times it. Name Desc put "Zinc-Plated Workbench
  (97)" first. Category = supplies (611 ms): "3,589 of 15,035 items" (97 × 37), Sum $94,805.86 (97 × $977.38).
  Grouped by Category: components 2,813, finished-goods 2,522, packaging 2,716, raw-materials 3,395, supplies 3,589,
  adding to 15,035; all five closed, five lines, drawn whole.
- Keys: Tab from View, Name's heading; Down, row 2 (`aria-rowindex`), "Fiberglass Crate (2)"; Page Down, row 19,
  again row 36; Ctrl+End, the totals' Vendors cell (15037); Up, row 15036, scrolled to the end with 0 px between it
  and the totals; Page Up, row 15019; Ctrl+Home, Down three times, Right three times, row 4's UoM, "KG". Wheeled to the
  end with that cell focused: the same element focused, still in the document, no blur. Down: row 5's UoM, "L", the
  region scrolled back to 111 px. Tab out, wheel, Shift+Tab: back on row 5.
- Grouped: Down from a heading, "Category: components · 2,813 items"; Left closed it (`aria-expanded` false, row count
  12229); Right opened it; Ctrl+End then Up, row 15041.
- Focus on row 3, search "Workbench": "582 of 15,035"; the stop settled on "Brass Workbench", one `tabindex="0"`.
- Move right on SKU took 606 ms, the totals never blank; closing a group about 320 ms. Today's tab on Long: 157 ms,
  50 rows, "Page 1 of 301".
- 390x844 on Long: the first card after 6.2 s, all 15,035 cards drawn (not windowed); it scrolls.
- At rest on Messy, against the record taken before the step (`rest-before-C.json`, at `76f664092`): the headings,
  set and drawn widths, the first row, the totals row, every heading menu, the totals menu, the View list, the
  document's Tab order, every column's widths and first row with all shown, the first three cards at 390x844, the
  table's attributes, the region's classes, 155 body rows and the body's markup length (751,727) read the same. The
  one difference: the file switch's third choice.

### Differences left, each explained

- The phone's cards are not windowed: Long draws 15,035 cards at 390 (6.2 s). Handed up (critique F16); since decided
  as built, with this cost recorded here.
- The window is our own pure rule, not `@tanstack/react-virtual`, which the decision on a core of our own names
  ("Rendering uses `@tanstack/react-virtual` only"). Handed up; since decided as built, superseding that line.
- The stop settles after a draw over the drawn rows (as build B did), so when a filter removes the focused row of a
  windowed body, its fallback is the drawn row at its old place in the window, not in the whole list. Seen once
  (search while on row 3) and right; not checked further.
- Tab into a scrolled table still scrolls it when the stop is a heading or a total, as in build B.
- Timings are of the development build, with the dev server's checks on; nothing was timed on a production build.

## The review of build 3

### What changed

- `pin=` reads as a set again, in the definition's order (`?pin=sku.start,name.start` draws Name, then SKU, as the
  reader at `9f4b6a91e` did). A person who pins Unit cost, then SKU, gets `order=` beside `pin=`, which keeps the
  order they pinned in. `test/table/TableAddress.moves.test.ts` reads eight old addresses against values captured from
  that commit's own reader (`placeHeld` over its view), out-of-order `pin=` and Every type's refused pin included.
- A key the address holds twice (`?width=name.300&width=name.200`, `?sort=name.desc&sort=sku.asc`) reads the first
  and says the second in the address note: `width: "name.200" is a second width key`.
- The View list: the grips are no Tab stop (`tabIndex={-1}`), Ctrl+Up and Ctrl+Down move the highlighted column, each
  run is its own sortable, and the drag's words name the column by its label among the 14 listed columns
  (`movingSentence`, `primitives/ColumnWords.rules.ts`; the live region's text in `primitives/ViewList.atoms.ts`).
- The columns held at the start draw a hairline on their trailing edge (the border token, as an inset shadow) while
  the region is scrolled sideways (`data-scrolled`, set by the region's scroll listener); at rest nothing is added.
- In a frame too narrow for its pins, `heldInRoom` draws the last pins a person made as not held and the screen says
  so: "UoM and Name scroll with the other columns here: held at the start, they would leave no room to see the
  rest." Not shown on the phone's cards, which hold nothing.
- `resizable` decides from each heading's own facts (`headingFactsOf`, made once for the menu and the handle);
  `rowWindow` and the phone's card list carried the PROVISIONAL markers this note listed for them until the fourth
  round settled them; only `overscanLines` keeps one, as a tuning value that was not asked.
- A key that lands on a line not yet drawn keeps its cell pending in the grid's state (`GridState.pending`, at most
  3 s); the draw that adds it focuses it, and no draw moves the stop off it meanwhile. Before, one frame later the
  grid gave up.
- The drag's property test lays the table out with a model of its own over any spread.

### Seen on screen, 2026-12-05 (1440x900 light unless said, `.scratch/shots/build3-fix-*`)

- `?pin=sku.start,name.start`: the headings read Name, SKU, Category, UoM, Unit cost. Unit cost's menu, Pin to start,
  then SKU's: the headings read Unit cost, SKU, Name and the address `pin=unitCost.start,sku.start&order=unitCost,sku,
  name,...`; a reload kept it.
- `?width=name.300&width=name.200`: Name drawn at 300 set width and the note "The address held what this table could
  not read, so it was left out: width: "name.200" is a second width key." `?sort=name.desc&sort=sku.asc`: first row
  "Zinc-Plated Workbench" and the note for the second sort key.
- View, at 1440 and at 390: focus on "Search columns...", Tab four times, still on it (Today's does the same). The 14
  grips have `tabindex="-1"` and opacity 0 at rest. With `?pin=unitCost.start,uom.start` and every column shown: on
  SKU, Ctrl+Up said "SKU stays at position 3 of 14 columns: it moves only among the columns not pinned." and nothing
  moved; Ctrl+Down said "SKU moved to position 4 of 14 columns." and the headings read UoM, Unit cost, Name, Category,
  SKU; on Unit cost, Ctrl+Down: "stays ... only among the pinned columns", Ctrl+Up: moved to 1, Ctrl+Up again:
  "Unit cost stays at position 1 of 14 columns." A focused grip, Space: "Unit cost picked up at position 4 of 14
  columns. Up and Down move it, Space drops it, Escape puts it back."; Up: "over position 3"; Space: "dropped at
  position 3". SKU's grip lifted and Up four times: the list never showed SKU above the pinned ones, and the drop said
  "position 3". A mouse drag of Category's grip onto Unit cost: Category stopped at the top of its run.
- UoM pinned, every column shown, scrolled 400 px: UoM's heading, body and totals cells carry a 1 px inset line in the
  border colour on their trailing edge, light and dark; scrolled back to 0, the line is gone and the shadows read as
  before.
- 1024x768, `?pin=uom.start,name.start&width=uom.800`: the note names UoM and Name; neither is sticky; scrolled fully
  right, SKU, Category, Unit cost and Qty on hand are in view. Widened to 1440: Name sticky, UoM scrolls, the note
  names UoM alone. `?pin=unitCost.start` at 1440 and `?pin=uom.start&width=uom.300` at 1024: held, no note.
- Every type: String and every view column has a handle, Blanks none; Items with every column shown: all 15 handles.
- Long, the page made busy for 400 ms on each key: Ctrl+End, Up, Page Up, Ctrl+Home, Page Down twice; after each the
  focused element and the one `tabindex="0"` were the same cell (rows 15037, 15036, 15019, the heading, 35). The late
  draw itself was not seen to fail before the fix, so this shows the fix does no harm, not that it cured a seen fault.
- At rest: the headings' set widths 200, 104, 136, 84, 104, 136, 98, 232 (all shown: 200, 104, 136, 84, 104, 136,
  116, 98, 122, 150, 124, 124, 176, 232, 180), row 1 as before, no note, no `data-pin` on Items.

## Decided, the fourth round (2026-12-04)

Benjamin's fifteen answers on moving, pinning, sizing, the keys and long lists, each a decision file dated 2026-12-04
(the product's under `decisions/`, two under `explorations/data-table/decisions/`). Twelve settle a rule built in build
3 as it was built; the code's comments now say each rule as decided, by the decision's subject, and the entries left
"Still provisional":

| Answer | Rule | Where |
| --- | --- | --- |
| A long list is windowed by a rule of our own, not `@tanstack/react-virtual` | `rowWindow` | `table/RowWindow.rules.ts` |
| A plain table with the arrow keys, no `role="grid"` | the `Table` | `primitives/DataTable.component.tsx` |
| A card's heading stays the name; its lines follow the table's order | `titleAt`, the card builder | `table/TitleColumn.rules.ts`, `DataTableScreen.screen.tsx` |
| Pin to start is offered while the pins and the widest other column fit | `leavesRoom` | `table/TableView.rules.ts` |
| Pins a narrower screen cannot hold scroll with the rest, stay in the link, and a note names them | `heldInRoom` | `table/TableView.rules.ts` |
| Headings with a menu move and pin; every column of the view resizes | `movesWithItsMenu`, `resizable` | `primitives/HeadingMenu.rules.ts` |
| F2 on a heading reaches its resize handle; a key press is 8 px | `resizeKey`, `widthStep` | `primitives/ColumnResize.rules.ts`, `table/TableView.rules.ts` |
| An unpinned column returns to its defined place | `unpinColumn` | `table/TableView.rules.ts` |
| A list of more than 500 rows draws only the rows near the view | `virtualFrom` | `table/RowWindow.rules.ts` |
| A phone's cards are not windowed; the cost stays recorded here (15,035 cards on Long, the first after 6.2 s) | the card list | `DataTableScreen.screen.tsx` |
| Ctrl+Home and Ctrl+End move focus and leave the rows where they are | `gridIntent` | `primitives/GridMove.rules.ts` |
| A key a link says twice reads the first; the note names the second | `secondKeys` | `table/TableAddress.rules.ts` |

How many rows beyond the view are drawn (`overscanLines`, ten) was not asked: it stays a tuning value, marked so.

### What was built

- **A link cannot pin a column to the end.** `readView` refuses `pin=<column>.end` with a note naming the value
  (`pin: "sku.end" pins to the end, which a link cannot`), as it refuses a width out of range; the address's other
  keys still read. A column the table's definition holds at the end stays there whatever `pin=` names, and a
  `<column>.end` naming it is not refused, since the writer repeats the definition's pins beside a person's. No
  definition holds a view column at the end today (Every type's Blanks is a display column). Held by
  `test/table/TableAddress.moves.test.ts`; the property that reads back every written view no longer makes end pins, which
  no person can.
- **A group's button and the totals' row count sit under the title column.** One rule, `titleAt`
  (`table/TitleColumn.rules.ts`), names the title column's place among the drawn columns (the title property's, else
  the first); the cards' heading, the group row's button and the totals' row count all read it. The cells before the
  title column in a group row hold their subtotals, as the cells after it do. The totals row draws today: a
  calculation chosen under a column replaces what the cell held with nothing chosen, so a calculation chosen under the
  title column takes the count's place there, as it did when the title column was first; a calculation under a column
  drawn first stays in that column's cell and the count stays under the title. The grid needs no change: a group's
  row is one stop whose focus target is its button wherever it is, and a click on the button names the title's
  column. Held by `test/table/TitleColumn.test.ts` (with a property) and `test/primitives/DataTableGroupRow.component.test.tsx`.
- **View offers "Reset columns".** `laidOutApart` (`table/TableView.rules.ts`) says whether the order, a width or a
  pin differs from the view the table opened with; `resetColumns` puts back the definition's order, widths and pins
  and keeps which columns are shown, their formats and calculations, the coverage line and the grouping (sort, filter
  and search are the query's, not the view's). The address then writes no `order=`, `width=` or `pin=`. The entry ends
  the View list after its own separator, composed as `FacetedClear` draws Clear filters (a centred item in its own
  group, no ticked state), since `FacetedClear` itself clears the list's selection. At rest the screen passes no
  `onReset` and the list is as before. Held by `test/table/TableView.moves.test.ts` and a property in
  `test/table/ViewGestures.property.test.ts` (reset of any gestures equals the definition's layout with the same shown
  columns, is not apart, is its own reset, and writes no layout key; the entry is offered exactly while the layout
  differs).
- **Two held columns' edge** (a fix after the review, `2e9f467e4`): a second column held at the start draws its own
  divider, so nothing scrolled underneath shows through between two held columns when the table is scrolled sideways.
  Seen by its builder at 1440x900 with `?pin=sku.start,unitCost.start`, every column shown, scrolled 600 px.

### Seen on screen, 2026-12-05 (1440x900 light unless said, `.scratch/shots/build3-answers-*`)

- At rest, before and after the group and totals change, `?group=category`: the group rows', the totals row's, the
  heading row's and the body's markup were the same string (compared by hash); the first group row read
  "Category: components· 29 items" in Name (250 px) and nothing in the other seven cells; the totals "155 items" under
  Name. Without grouping, the heading, body and totals markup were the same as well.
- At rest, the View list's markup, its generated ids aside, was the same with the new component as with the one before
  it (the old file put back for the measure, then restored): Name to Added, then Coverage, no Reset columns.
- `?group=category`, Active's heading menu, Move left six times: the headings read Active, Name, SKU, ... and the
  address held `order=isActive,name,...`. The first group row: Active's cell empty (122 px), Name's cell "Category:
  components · 29 items", whole; the totals "155 items" under Name. Down from Active's heading: focus on that button,
  inside Name's cell; Left: `aria-expanded` false (`closed=Components`); Right: true; Enter: false; Enter: true; Down:
  row 1's Active cell, "Yes". The totals under Active, Filled: "Filled 155 of 155" under Active, "155 items" under
  Name, and the group row "29 of 29" under Active beside the button
  (`build3-answers-B-active-first.png`).
- `?group=category&pin=unitCost.start`: Unit cost first and empty in the group row, the button under Name; the totals
  "155 items" under Name.
- `?pin=sku.end,unitCost.start&width=name.300`: Unit cost held at the start, Name sized, SKU not held; the note read
  "The address held what this table could not read, so it was left out: pin: "sku.end" pins to the end, which a link
  cannot." SKU's menu then listed Asc, Desc, Hide, Group by, Move left, Move right, Pin to start.
- `?group=category&hide=uom`, typed "Washer" in the search, SKU's menu Move right, Unit cost's menu Pin to start, F2
  and Right twice on SKU's heading (120 px), Escape: View listed Unit cost, Category, SKU, UoM (unticked), ... Added,
  Coverage, then "Reset columns", centred under its own separator (`build3-answers-C-reset-offered.png`,
  `build3-answers-C-reset-list-end.png`). The group row showed "components · 7 items" under Name, second after the
  pinned Unit cost. Reset columns: the address went to `?search=Washer&hide=uom&group=category`; the headings read
  Name 200, SKU 104, Category 136, Unit cost 104 (not held), Qty on hand 136, ...; UoM still hidden; the search still
  "Washer" and the totals "7 items"; the list stayed open, focus in its search box, and the entry was gone.
- 390x844: at rest the first three cards read "Brass Washer M6", "Oak Sanding Disc", "Nylon Rod 1/2in", each then SKU,
  Category, UoM, Unit cost, as before; `?order=sku,name,uom,category` kept "Brass Washer M6" as the heading, then SKU,
  UoM, Category.
- Not seen: dark mode for A, B and C; Every type; the long sample; a screen reader.

### After the check of these three

- **Reset columns says so.** Choosing it empties the View list's search (an atom, `viewListSearch`, emptied whenever
  the list opens or closes) and puts "Columns reset to the table's order, widths and pins." in the list's live region.
- **A start pin on a column the definition holds at the end** is refused with a note
  (`pin: "createdAt.start" pins a column this table holds at the end`), not dropped unsaid. No definition holds a
  column at the end today.
- **The drag's property** accepts the least or the most width where it is the whole width nearest the pointer; the
  rule (`widthForEdge`) was right and the test's clamp check was not. The case it failed on is a fixed test.
- **Two held columns' edge**, seen again by the orchestrating session before and after the fix: before, an
  apostrophe-like sliver beside "AAT-7076" and no line between SKU and Unit cost; after, the hairline between them at
  rest and scrolled 600 px, and the last held column's trailing line as before.
- **Seen by the orchestrating session**, 1440x900 light: `?pin=uom.end&width=name.300` sized Name to 300, held
  nothing and said the end pin in the note; Active ordered first with `?group=category` read "Category: components ·
  29 items" whole under Name (250 px), Active's cell empty, the totals "Calculate" then "155 items"; from
  `?search=Washer&hide=uom&order=name,category,sku&pin=unitCost.start&width=sku.160`, View ended "Coverage", "Reset
  columns", and choosing it left `?search=Washer&hide=uom`, the live sentence above, "7 items", and no entry.
- **No longer left as today's table has it:** after a search in the View list was emptied, the list kept the order
  the search sorted it into (cmdk's behaviour, the same with today's component), so a reset reached by typing "reset"
  left it in that order once. The list is now drawn afresh whenever its search box is emptied, so it is in the table's
  order again, after a reset reached by typing too (see the next section, F2). While text is in the box it filters and
  ranks as today's does.
- **Not changed:** a second Reset columns in one opening of the list puts the same sentence in the live region, which
  a screen reader may not read again.

### After a review of those fixes

Three claims of an automated review, each checked against the code before anything changed.

- **F1, the summary request (true).** `summaryRequestOf` listed its calculations and coverage in the order the
  columns are shown, so a column moved with a calculation, or any column moved with the coverage line on, made a
  request unequal to the one before, and `Atom.withEquality` let the summary run again over every row. A test
  comparing the requests by the atom's own equality failed before. The screen and the groups match an answer back to
  a column by its property, never by its place, so the request now lists them in the table's own order of columns;
  the groupings keep the order chosen (`test/table/TotalChoice.rules.test.ts`).
- **F2, Ctrl+Up and Ctrl+Down after a search (true).** Seen on screen before the fix: typed "Tags" in the View list,
  emptied the box (Ctrl+A, Backspace): the list read Tags, SKU, Category, ...; Ctrl+Down on Tags moved it past First
  received to "position 10 of 14", not past SKU, the option shown below it. After the fix the list is drawn afresh
  whenever the box is emptied (`rankedBySearch`, `primitives/ViewList.rules.ts`): the same steps read SKU, Category,
  ..., Lot tracked, Tags, First received, and Ctrl+Down on Tags said "Tags moved to position 10 of 14 columns." with
  Tags shown below First received; Ctrl+Up put it back at 9. Typed "SKU", emptied, Ctrl+Down: "SKU moved to position
  2 of 14 columns.", the list Category, SKU, UoM. Typed "d": Discontinued, Dimensions, Qty on hand, Lot tracked, First
  received, Added, Reorder point, Vendors, as today's list on the "Today's" tab ranks it. Typed "reset", Enter: the
  box empty, the list SKU, Category, ... in the table's order, SKU highlighted. A grip drag of SKU onto UoM left
  Category, UoM, SKU. While searching, Ctrl+Up and Ctrl+Down still step by the table's order among all the columns,
  not among the ones the search shows: not changed, and read in the code, not tried on screen.
- **F3, the drag's width (true; the note above that called the rule right was wrong for this case).** For a pointer
  at 1262 px, nothing before, 48 px after and a 2511 px frame, `widthForEdge` solved 48.50 and rounded it to 48,
  drawn 6.5 px from the pointer, where 49 is drawn 6.44 px from it; the property test failed on it. Where the table is
  spread the drawn edge does not move in step with the width, so the rule now draws both whole widths either side of
  the solved one, within the range, and sets the nearer (the wider on a tie). The case is a fixed test beside the
  property, which still states that the width set is the whole one drawn nearest the pointer, at the ends of the
  range too.

### A column the definition holds, sized wider than the frame

**What was wrong.** `heldInRoom` let go only the pins a person made, never a column the definition holds, so Every
type's String, sized to 800 px on a wide frame, stayed held on a narrower one and covered every other column. Seen on
screen before the fix (1440x900, light): String dragged to 800 (its handle read 800 of 800), then the window narrowed.
At 1440 the frame was 1,368 px and every other column could be scrolled clear of String and Blanks. At 1100 (frame
1,028) and 1024 (frame 952) String stayed sticky at 800 beside the 88 px Blanks held at the end, leaving 140 and 64
px: at 1024 none of the twelve other columns could be scrolled into view whole, at 1100 nothing wider than 140 (Long,
Timestamp) ever could, and no note said why. Below 1024 the experiment's frame turns to the phone's cards (the page's
area is the window less the 256 px a sidebar would take, and cards start under 768), so 1024 is the narrowest table.

**Decided** (`decisions/2026-12-04-a-column-the-definition-pins-scrolls-too-where-a-screen-cannot-hold-it.md`,
extending the rule that pins a narrower screen cannot hold scroll with the rest): once no person's pin is left to let
go and the room is still not left, `heldInRoom` lets the definition's held columns go too, the last drawn first, and
names each in the released list, so the same sentence says it. A column the definition holds at the end is let go the
same way, after a person's pins and before the ones at the start (it is drawn last): the decision says "one rule for
every pin, and no value is ever covered", and a person can size such a column too, so held it could cover a value. No
table holds a view's column at the end today (Blanks, a display column, is outside the view and is taken off the room
before the rule runs), so that branch is not seen on screen, and the sentence's words "held at the start" would not
fit it.

**What holds now.** The view and the address keep the definition's pin; only the drawing changes. The heading's menu,
`runOf`, `moveColumn`, `pinColumn`, `unpinColumn` and `reorderColumns` all read the view and the opened view, never the
drawing, so a definition's column drawn as not held still offers no Pin, Unpin or Move. The edge line, the sticky
offsets and the scroll padding read the drawn slot's pin, so they follow it. With every held column let go nothing is
held, so the view drawn always leaves room (`leavesRoom`). Tests: the finding's case and a person's pin let go before
the definition's (`test/table/TableView.moves.test.ts`), and a property over any gestures and any room from 0 to 2,600
(`test/table/ViewGestures.property.test.ts`): the drawn view leaves room or holds nothing, the released columns are exactly
the held ones drawn as not held, each once, a person's before the definition's, and the drawn view differs from the
given one only in those pins.

**Seen on screen after the fix** (`.scratch/shots/build3-defpin-*`). The same steps: at 1440, String sticky at 800 and
no note; at 1100 and 1024, String drawn at 800 and scrolling (not sticky, no `data-pin`, scroll padding 0 at the start
and 88 at the end for Blanks), the note "String scrolls with the other columns here: held at the start, it would leave
no room to see the rest.", and String and eleven of the other twelve columns scrolled whole into view, clear of
Blanks. Struct, the last, was missed only by the probe's 5 px scroll steps, which never reach the scroll's very end;
read there at 1440 it spans 1,175 to 1,315 px, String ending at 837 and Blanks starting at 1,315 (at 1024 it was not
read at the end). Back at 1440, String sticky
again and the note gone. String's heading menu read Asc, Desc, Group by at 1024 and at 1440: no Pin, Unpin or Move
either way. The bar after a reload: "Derived" at 1440x900 set widths 200, 104, 136, 84, 104, 136, 98, 232 (handles'
values) for Name, SKU, Category, UoM, Unit cost, Qty on hand, Active, Vendors, totals "155 items" then seven
"Calculate"; "Every type" at rest String first, 140 px, sticky with `data-pin=start`, no note.

### Known and not yet fixed, found by the checkers of those fixes

None was added by the fixes; each is a small change for the next step.

- **A let-go column's resize handle** says a value outside its range: with String sized to 800 and let go at a
  1024 window, the handle reads 800 of at most 406, and the first Left press takes it from 800 to 406 in one step
  instead of 8 px. The same holds for a person's pin let go.
- **A hidden held column can be named in the note.** `heldInRoom` picks the last held column without skipping
  hidden ones, while `leavesRoom` counts only shown columns, so letting a hidden one go frees no room and the note
  names a column that is not on screen.
- **The room is measured conservatively on this page**: about 256 px less than the window, for a sidebar the
  experiment's page does not draw, so a pin is let go a little sooner than it must be. Nothing is ever covered.
- **A total of money reads with four decimals** ("Sum $20,580.0011" under Unit cost); whether a total takes its
  column's format's decimals was not checked.
- **Move right from a heading's menu** swaps with the next shown column across hidden ones, and the passed column
  takes the mover's old place in the whole order. What is shown is right; whether the hidden columns' order should
  be left alone was not judged.

## Still provisional

Every rule of the experiment that still carries a PROVISIONAL marker, after Benjamin's answers of 2026-12-04, the
fifteen that settled build 3 and the eight marks the fifth round settled (see "Decided, the fifth round"). No decision
settles what each assumes; each is one named place, so an answer is a small change.

- R13's rest, the filter's orderings on text (`textTest`'s neighbours, `table/Evaluate.rules.ts`): less than and
  greater than on a text column use the sort's collator. How far text folds and that "is" on text is exact are
  decided (`decisions/2026-12-04-text-matches-with-capitals-and-accents-ignored.md`);
  `decisions/2026-12-04-text-sorts-in-the-persons-language.md` decides the sort only, so that the filter's orderings
  follow it is not asked.
- A condition naming several properties, under a facet (`withoutProperty`, `table/Facet.rules.ts`): only a condition
  every leaf of which names the property is the facet's own choice and is left out of its count; a mixed one stays
  among the others. Not asked; the two facet decisions do not say.
- How a nested value is drawn (`ColumnProblem.NestedNotDrawn`, `table/Resolve.ts`): as a count, never bare (its
  column problem says why), or as "not shown", until the cells' step. That the column is reported is decided
  (`explorations/data-table/decisions/2026-12-04-a-nested-value-keeps-its-identity-and-is-reported.md`); the drawing
  is not. Not asked yet: the decision leaves it to the cells' step.
- A column the definition pins (`heldByDefinition`, `table/TableView.rules.ts`): stays as defined, offering no Pin,
  Unpin or Move, and no column moves past it. Handed up by build 3 step A. That a definition may hold a column at the
  end while a link may not is decided (`decisions/2026-12-04-a-link-cannot-pin-a-column-to-the-end.md`); that a person
  cannot unpin or move it is not.
- How far past the view rows are drawn (`overscanLines`, `table/RowWindow.rules.ts`): ten lines each side. A tuning
  value, not asked; `virtualFrom` beside it is decided.

- The quiet line under an edited row held in place when the sort moves it (`heldWords.reorders`,
  `primitives/EditWords.data.ts`): "Its place in the order changes when you move on." The report gives the words for a
  row that leaves the filter and one that changes group, not for a sort; these are new. For an item no longer stored,
  the line under it reuses the decided gone words.

Open too, with no marker in the code: R19, R20, R21, R29, the `aria-sort` rule and the range's two ends (see "Choices
of slice 2"), a missing required value's words (see "Choices of slice 1"), and whether a number box reads "1,000"
(one of the packet's open questions; no number box is built yet, so nothing carries it).

## Decided, the fifth round (2026-12-04 answers, built 2026-12-05)

Three answers of 2026-12-04 that were decided and not yet built, built on `data-table/slice-6-answers`, and the
PROVISIONAL marks the answers of 2026-12-04 settle. Each mark below is gone from the code; its comment now states the
rule as decided and names the decision.

| Rule | Was | Now | Decision |
| --- | --- | --- | --- |
| R11, `booleanOrder` and the groups' order (`table/Order.rules.ts`, `groupOrder`; `table/Group.rules.ts`) | No before Yes everywhere, groups too | A sort puts No first ascending and Yes first descending; grouped by a yes or no, the Yes group comes first (new rule `groupOrder`, which `levelReader` reads); Not set stays last | `decisions/2026-12-04-a-yes-group-comes-first-and-a-sort-puts-no-first.md` |
| `daysLabel` (`primitives/RangeFilter.rules.ts`) | Year-month-day, as the cells | In words in the reader's language, each end of a range: "Jan 3, 2024 - Feb 1, 2024" in English, "3 ene 2024 - 1 feb 2024" in Spanish; the cells still read year-month-day. Today's button writes the month in full ("January 3, 2024"): which month stands is handed up | `decisions/2026-12-04-a-picked-day-reads-in-words-on-its-filter.md` (with `a-day-in-a-table-reads-as-written`) |
| The zone a picked day is read in (`localInstant`, `todayOf`, `table/DayOnInstant.rules.ts`) | The browser's zone, assumed | The same, decided; comment only | `decisions/2026-12-04-a-picked-day-is-read-in-the-readers-zone.md` |
| R5, `isBlank` (`table/Order.rules.ts`) | Missing, empty text or an empty list, assumed | The same, decided; text of only spaces is not blank; comment only | `decisions/2026-12-04-a-blank-is-missing-empty-text-or-an-empty-list.md` |
| R30, `isBlankFor` (`table/Order.rules.ts`) | Said in its cell, blank to the interpreter, assumed | The same, decided; comment only | `decisions/2026-12-04-a-value-not-its-columns-own-is-said-in-its-cell-and-read-as-blank.md` |
| R12, `orderable` (`core/Ordering/Ordering.policy.ts`) | Every scalar sorts, a list and a group of fields never, assumed | The same, decided; comment only | `decisions/2026-12-04-a-list-column-does-not-sort.md` |
| R13, `fold` (`table/Search.rules.ts`) and the text leaves (`table/Evaluate.rules.ts`) | Capitals and accents ignored, ß and ø kept, "is" exact, assumed | The same, decided. The filter's orderings on text keep the mark (see "Still provisional") | `decisions/2026-12-04-text-matches-with-capitals-and-accents-ignored.md` |
| `defaultLabel` (`table/Label.rules.ts`) and a field's title (`keyWords`, `table/Metadata.ts`) | A title was sentence-cased like a name ("SKU" would read "Sku") | A title reads as written; only a label made from a field's name is sentence-cased. No field has a title today, so no heading changed | `explorations/data-table/decisions/2026-12-04-a-fields-title-is-shown-as-written.md` |

Read and found to settle no mark: the decisions on searching the text columns as shown, trimming typed text, a
quick range's days, codes read in their owner's words and sorted by them, and a yes or no's words (each already
built as decided or about a step not built). The facet decisions do not say what a condition naming several
properties is; no decision draws a nested value, lets a person unpin a column the definition holds, or tunes the
overscan.

### What was built

- **Type icons from View** (`decisions/2026-12-04-type-icons-are-off-until-switched-on-from-view.md`). `TableView`
  gains `typeIcons` (off when not said). The address writes `icons=on` only while on, reads it back, and refuses any
  other value with a note (`icons: "yes"`), as `coverage` does; Reset columns keeps it, since it is not the layout.
  One rule, `typeIcon` (`primitives/TypeIcon.rules.ts`), maps each of the thirteen data types to a lucide icon
  through a record keyed by every type tag, so a type added to the core without an icon fails the type-check: a yes
  or no `ToggleLeft`, every number `Hash`, text `CaseSensitive`, a day `Calendar`, a moment `CalendarClock`, a list
  `List`, a group of fields `Braces`. The heading draws it before its label, hidden from a screen reader (the label
  stays the heading's name); a display column (Every type's Blanks) has no type and no icon. View lists "Type icons"
  after Coverage, in Coverage's group, composed as its switch is. While on, every column is drawn 22 px wider (the
  icon's 16 px and its 6 px gap: `iconRoom`, `table/TableView.rules.ts`, which `shownWidths`, the held columns' room
  and `widthRange` read), so each label reads whole beside its icon at its set width, as the decision's rationale
  has it ("would widen some columns so their labels still read whole"); at rest nothing is added. The view and the
  address keep a column's own width: a resize handle sizes the column as drawn and writes it less the icon room, so
  its value reads the drawn width ("134 pixels" for Unit cost one step wider, written `width=unitCost.112`). Held by `test/primitives/TypeIcon.test.ts`,
  `test/table/TableAddress.test.ts`, `test/table/TableView.property.test.ts` and the gestures' address property
  (`test/table/ViewGestures.property.test.ts`, which now switches the icons among its gestures).
- **The phone's cards do not change.** The decision speaks of headings only and cards have none, so the switch does
  nothing on a phone; with `?icons=on` at 390x844 no icon is drawn.
- **The Yes group first.** `groupOrder` flips a yes or no's order for its groups; the sort keeps `booleanOrder`.
  Rows inside a group still follow the query's order. Held by `test/table/Interpret.test.ts` and
  `test/DataTable.groups.test.ts` (grouped by Active "true 141, false 14" whichever way the rows sort; grouped by Category
  and sorted by Active, each group's rows read No first ascending and Yes first descending).
- **A picked day in words.** `daysLabel(from, to, locale)` prints each end at its UTC midnight with `Intl` through
  `DateTime.formatUtc` (month short, day, year, as the decision words it: "Jan 3, 2024"; today's button writes the
  month in full, "January 3, 2024", so the two differ there, handed up), so the day cannot slip in a zone west of
  Greenwich; text that is not a day reads as written. The calendar filter's button and the filter menu's value read
  the reader's locale from one atom, `readerLocale`, moved to `primitives/ReaderLocale.atoms.ts` (the screen's atoms
  import it from there). Held by `test/primitives/RangeFilter.test.ts` with fixed locales ("en", "es", "en-GB") and
  `test/primitives/DataTableDateFilter.component.test.tsx`.

### Seen on screen, 2026-12-05 (`.scratch/shots/build6-*`)

- At rest, 1440x900 light, Derived: headings Name, SKU, Category, UoM, Unit cost, Qty on hand, Active, Vendors at set
  widths 200, 104, 136, 84, 104, 136, 98, 232 px (drawn 250, 130, 170, 105, 130, 170, 122, 290, the table spread to
  its frame); row 1 Brass Washer M6, AAT-7076, components, BX, $26.99, 2,455 BX, Yes, Not set; totals "155 items" then
  seven "Calculate"; one `tabindex="0"` in the table; no icon drawn. View listed SKU ... Added, Coverage, Type icons,
  neither ticked. After the title change the headings, their set widths, row 1 and the one `tabindex="0"` read the
  same again.
- View, chose "Type icons": the address read `?icons=on`, the entry ticked, and every heading showed its icon: Name,
  SKU, Category and UoM the letters, Unit cost and Qty on hand the hash, Active the switch, Vendors the list
  (`build6-icons-derived-on.png`). At 1440 every label read whole. Measured at the set widths (the table held to their
  sum, 1094 px, for the measure only): Name, SKU, Category and Vendors read whole; **UoM (23 of 29 px), Unit cost
  (43 of 56), Qty on hand (75 of 76) and Active (37 of 39) are cut** wherever the table is drawn at its set widths.
  Nothing was widened then; fixed after the check (below).
- `?icons=yes`: no icon, and the note read 'The address held what this table could not read, so it was left out:
  icons: "yes".'
- Every type, View, "Type icons": String the letters, Boolean the switch, Byte to Decimal the hash, Date the
  calendar, Timestamp the calendar with a clock, Array the list, Struct the braces, Blanks none; every label whole at
  its set width (140, 170 for Long, 200 for Timestamp). Every type keeps its view in its own atom, so the address did
  not change.
- `?group=isActive`: the group rows read "Active: Yes · 141 items" then "Active: No · 14 items". With
  `&sort=isActive.asc` the same order. `?sort=isActive.asc` alone: the first 14 rows' Active read No, then Yes.
- `?group=category`, Sort, chose Active in place of SKU (the address became `sort=isActive.asc`): inside every group
  the No rows came first (components N then 28 Y; packaging NNNN then Y; raw-materials six N then Y).
- First received, picked Dec 1 then Dec 3 2026 in the calendar: the button read "First received | Dec 1, 2026 - Dec 3,
  2026" (`firstReceivedOn=between.2026-12-01,2026-12-03`, no row). With
  `?firstReceivedOn=between.2024-01-01,2024-06-30&show=firstReceivedOn`: the button read "Jan 1, 2024 - Jun 30, 2024",
  the cells "2024-02-27", "2024-04-03", "2024-06-20", "8 items"; the Filter menu's row read "First received / Is
  between / Jan 1, 2024 - Jun 30, 2024" (`build6-day-words.png`).
- 390x844 at rest: no sideways scroll (390 px), the first card "Brass Washer M6" then SKU, Category, UoM, Unit cost,
  Qty on hand, Active as before; one `tabindex="0"`. With `?icons=on` no icon was drawn on the cards.
- Not seen: dark mode; a Spanish reader (only the tests read "es"); a screen reader.

### After the check of the fifth round

- **A label reads whole beside its icon.** Reproduced at 1100x900 with
  `?icons=on&show=isActive,firstReceivedOn` (the table at its set widths, 986 px in a 1026 px frame, then stretched):
  UoM 26 of 29 px, Unit cost 47 of 56, First received 69 of 85 were cut. Now each column is drawn 22 px wider while
  the icons are on (`iconRoom`, above): the same link draws the table 1162 px wide, scrolled sideways, and every
  label reads whole (UoM 29 of 29, Unit cost 56 of 56, Qty on hand 76 of 76, Active 39 of 39, First received 85 of
  85). At 1440x900 at rest the headings read as before at 250, 130, 170, 105, 130, 170, 122, 290 px, no icon, one
  `tabindex="0"`. With the icons on at 1440 the table's least width is 1270 px (1094 and 22 for each of eight); Unit
  cost's handle read 126 (least 70, most 822), one step right read 134 and the address `width=unitCost.112`. Held by
  `test/table/TableView.moves.test.ts`.
- **A picked day's month.** Not changed, handed up. Today's Items button writes a picked day with the month in full
  (`formatDate` in `packages/foundation/ui-system/ui/src/components/data-table/format.ts`: en-US, month "long"), so
  Feb 27, 2024 reads "February 27, 2024" there and "Feb 27, 2024" here (checked with `Intl` in the browser, the same
  options each side). The decision says both "Jan 3, 2024" and "exactly as today's", which cannot both hold; the
  claims in `daysLabel`'s comment and above that the short month is today's were false and now say so.
- **Every type's view is not in the address.** Not a defect: Every type keeps its view in its own atoms, as recorded
  above, so with `?icons=on` its switch reads off and toggling it changes no address, as Coverage does there.
  Nothing changed.

### Since decided (2026-12-04, by dialog)

- **A picked day's month is written in full**, as today's button writes it: "February 27, 2024" in English, "27 de
  febrero de 2024" in Spanish (`decisions/2026-12-04-a-picked-days-month-is-written-in-full.md`, which supersedes the
  short-month example of the picked-day decision). `dayInWords` asks for the long month; every line of the fifth round
  that says "Jan 3, 2024" or "handed up" about the month is from before this answer.
- **A column is drawn 22 px wider while type icons are on**, as built
  (`decisions/2026-12-04-a-heading-is-22-px-wider-while-type-icons-are-on.md`).

## The definition as a schema

Built from `explorations/data-table/research/10-the-definition-as-a-schema.md`, one step at a time, under the five
answers of 2026-12-04 in `explorations/data-table/decisions/` (a definition is a schema with the builder on top; how a
table opens is part of it; a named cell declares its fields; Category and Dimensions are catalog value types; a
field's title is shown as written).

### Step 1, the schemas

What was built. Nothing on screen changes and no table is made from a definition yet.

- `table/TableDefinition.ts`: `CellName` and `DerivationName` (PascalCase, branded), `ColumnDrawing` (`ByType`,
  `Cell { name }`, `Format { rule }`), `OfferRemovals`, `ColumnOpening` (ColumnLayout's width, stepsAside and pin by
  `Struct.omit(["property"])`, plus `plainHeading`, `filterKind`, `listed`), `ColumnDefinition`, `DerivedProperty`,
  `TableOpening` (order, quickFacets, alwaysShown), `TableDefinition` (objectType, keep defaulting to Local, derived,
  columns, opening) with its four checks; `OpeningPart`, `DefinitionProblem` (the fourteen cases of section 4) and
  `DefinitionNote` (`NameIsAKey`). Every one writes its `Encoded` out, each tagged case in its own namespace.
- `table/TableView.ts`: `ColumnLayout`'s key annotations come first in each field's pipe (SF-1); no value changes.
- `table/FormatChoice.ts`: `FormatParameters.patterns` gains a decoding default of `[]` and its written-out `Encoded`
  makes it optional, so a parameters object in JSON need not write `"patterns": []`; the key annotations of the
  fields that are not classes come first.
- `test/table/TableDefinition.property.test.ts`: each new schema generates only valid values (`TestSchema`); a definition
  and a problem encode and decode back to themselves; any generated columns with an opening that names them decode,
  and encode and decode back to an equivalent definition (`S.toEquivalence`); the report's Items JSON decodes with
  every default where a key is left out; an unknown key (on the table and inside a column's opening), a cell and a
  format together, a lower-case cell name, a column shown twice, a property derived twice, an order, quick filter or
  always-shown naming no column, two columns at one steps-aside place and no columns are each refused under
  `{ errors: "all", onExcessProperty: "error" }`; a refusal is kept as `NotADefinition { issue }`; a `DerivedDiffers`
  with no applied derivation encodes with the key left out; the fields that hold a class keep the class's type.

Checked: `bun run beep scratch test data-table` 899 tests in 65 files (875 in 64 before), five runs green;
`bun run beep scratch check` names no file of this experiment. Not looked at on screen: no screen code changed.

Where it differs from the report, and why:

- **No range filter in the schema.** The report gives each column `rangeFilter: boolean`. Items' strip draws Qty on
  hand, Unit cost, First received, while the columns put Unit cost first, so a per-column flag cannot keep today's
  toolbar. Where the order is said is open (handed up); neither `ColumnOpening` nor `TableOpening` holds it yet, and
  the Items JSON in the test leaves its three `rangeFilter: true` out. `RangeFilterNotFor` stays among the problems,
  since every option keeps it.
- **`OfferRemovals` defaults to nothing removed**, as the report writes it. Whether SF-5's "never a default for a
  field whose empty value is the widest one" forbids that is handed up; under the other reading each list loses its
  two defaults and every column writes `without`.
- **A key annotation on a field that holds a class comes last, not first.** `S.annotateKey` returns the schema's
  `Rebuild`, and an `S.Opaque` class's `Rebuild` is its inner struct (`Schema.ts`, `interface Opaque`), so annotating
  first gave `ColumnDefinition["opening"]` the struct's type, not `ColumnOpening` (seen by `expectTypeOf`). So
  `parameters`, `without` and both `opening` fields annotate after their defaults, and `FormatParameters`' `affix` and
  `flagWords` keep their annotation after `S.OptionFromOptionalKey`, as they were. Their descriptions may be missing
  from a generated JSON Schema (SF-1's reason); not tried. Every other field annotates first.
- **The checks sit where they can steer generation.** Each column once and the steps-aside places are checks on the
  `columns` array, each derived once on `derived`, as `TableView`'s `eachOnce` is; the first two carry
  `arbitraryConstraint: { uniqueBy }`, so generated columns and derived properties are unique by construction. Only
  "the opening names columns" reads two fields, so it is the struct's check, and no constraint can steer it: about one
  derived definition in twenty passes it, nearly all with an empty opening. The schema cannot supply its own arbitrary
  (SF-7's other form): effect 4.2's generator reads `toCodecArbitrary` only on a declaration
  (`internal/arbitrary/schema.ts`, `compileDeclaration`), and an `S.Opaque` struct is not one. So the two TableDefinition
  properties run twenty times with `maxDiscards: 5000`, and a third property generates columns and an opening that
  names them.
- **`DerivedDiffers.said` and `applied` are `S.OptionFromOptionalKey`**, not `S.Option`, so a kept problem is JSON
  (SF-4).
- **`OpeningPart.Encoded` is written out** (`"Order" | "QuickFilter" | "AlwaysShown"`), against the report's and its
  neighbours' `typeof OpeningPart.Encoded` (SF-9). No problem case names an `OpeningPart` yet, as in the report; step 4
  either gives one a `part` or drops it.
- **`TableDefinition.Encoded` and the rest** use the named encoded types (`PropertyApiName.Encoded`, ...) where the report
  writes `string`; the same types.

### Step 2, named cells

`Kit.withCells` registers `Code`, `CommaList`, `VendorNames` and `AddedBy` in the experiment kit. It classifies each
cell's value and declared sibling fields with the kit's value types. The kit reports an invalid name, a duplicate
name or an unsupported shape. The first registration of a name stays. `CellFor` gives the builder the names that
accept every present value of a column. At draw time the cell's schema still guards the value. The test for a
stock-code cell on a plain text column reaches `Mismatch` and renders "Not a valid sku".

`AddedBy` receives a timestamp and a projection containing `createdBy`. The sibling must pass its decoded schema.
The test draws the same timestamp with a missing or numeric author and gets `Mismatch` in both cases. The kit
records each sibling's name, property type and presence for the definition check.

Category and Dimensions draw from their catalog value types. The resolver looks for words on the inline override,
then the named cell, the value type and the floor. The paired Items test uses the same 180 rows for both tables.
It compares cell markup, labels, offers and search terms, and checks the category words shared by sort and facets.
The Category group heading says the same words with a hover title supplied by the value type's cell.

Step 4 must resolve the registered name and refuse an unknown cell, a cell for another property type, or a missing
or incompatible sibling. Compare the whole property type, including list elements and struct fields, and account
for the row field's presence. Step 5 must apply `CellFor` at the builder's named-cell option and switch Items to
the definition. The paired test currently passes the registered entries to the test table through
`Override.named`. The browser comparison of the Category group heading belongs to that switch. At graduation,
move `dimensionsText` to a package the catalog kit can import.

`bun run beep scratch test data-table` passed 925 tests in 68 files with one worker. `bun run beep scratch check`
reported zero data-table diagnostics. The full scratch check exited 1 on two scratchpad config differences and
diagnostics in documentation-site and ts-morph-probe. Browser evidence is pending step 5.

### Step 3, named derivations

The Items registry holds `ItemIsActive` and `ItemDiscontinuedOn`. Each registration names its source schema, the
field it reads, and the type and presence of the value it computes. One pick supplies the properties, the reads,
the row computation and the list of derivation names. `Metadata.withDerived` keeps that list. Plain schema, query
and object-type metadata start with no derivations. The sample test uses both file samples and checks Active and
Discontinued against the stored stocking, including the empty Discontinued values.

### Step 4, checked definitions

`opening.rangeFilters` names each range control once and in toolbar order. The Items order is Qty on hand, Unit
cost, First received. The check accepts number and day columns for the range strip. Empty removals inherit the
type's offers, as decided. A removed Facet cannot justify overriding a filter kind to Select.

`decodeDefinition` collects decoding issues and rejects excess keys. `checkDefinition` gathers row, derivation,
drawing, format parameter, opening, order and removal problems. A cell reading a sibling reports a missing
field separately from an incompatible type or presence. The latter names both the column and sibling, with
the expected and actual types and presence. The unused `OpeningPart` was removed. A column that shares an address
key is made and gets a note.

`Table.fromDefinition` returns a `Result`. It reuses the check for the original metadata and kit. Passing another
metadata value or kit runs the check against that context and can refuse it. The test checks both mismatches.
The checked Items definition resolves 15 columns. The sample drawing test reads all 155 messy and 25 clean rows
through that definition, including quantities in the row's unit. Generated compatible Every type definitions
resolve every column in order. The schema's round-trip generator builds opening names from its generated columns,
so an opening that names nonexistent columns cannot exhaust the run's discard budget.

`bun run beep scratch test data-table` passed all 935 tests in 69 files with one worker. The full
`bun run beep scratch check` exited 1 on the two scratchpad configuration differences and diagnostics in
documentation-site and ts-morph-probe. It reported no data-table diagnostics. Sample cells were rendered in tests.

### Step 4 follow-up, held sibling fields and opening controls

Named cells receive the held sibling field. Metadata from a schema or query now records whether the decoded field
holds an Effect Option, a plain value, or a value that may be null or undefined. The definition reports incompatible
representations alongside the declared and actual property type and presence. Dynamic metadata has no declared
held shape for sibling reads. The renderer's schema guard still checks row values and refinements. Tests materialize
a checked table and draw Some and None, booleans and null through compatible cells, then refuse Option readers of
plain and null-backed fields during the definition check.

Quick facets must retain the Facet offer. Range controls must retain the applicable Range or DateRange offer. Listed
primitive arrays retain their Contains path. Arrays of structs and nested arrays have no scalar elements to list.
The schema rejects duplicate sort properties and quick facet columns and refuses a steps-aside place on an
always-shown column. The schema adds descriptions to array elements where their brands survive annotation. A test
reads the range-control element description from the decoded schema AST. Array elements that hold opaque classes
keep their nominal types.

`bun run beep scratch test data-table` passed all 940 tests in 69 files with one worker. `bun run beep scratch check`
reported no data-table diagnostics. The full check still exits 1 on scratchpad configuration differences and
diagnostics in documentation-site and ts-morph-probe.

### Step 5, the builder and both screens

`Table.of` writes a definition. Its column names are a nonempty tuple of row fields. The column option accepts a
compatible registered cell or a format, and the table opening can name only columns in that tuple. Reading
`.definition` decodes the authored value on the schema's decoded side, then checks it against the row and kit.
Items and Every type both materialize through `Table.fromDefinition` and use the same checked value to open the
screen. The tests that exercise raw resolver behavior keep their inline drawings in a test fixture.

The Items definition holds the address keep, SKU ascending, the Category and UoM quick filters, and the Qty on hand,
Unit cost and First received range controls in toolbar order. Every type inherits Local, pins String at the start,
and names Boolean as its quick filter, followed by the Integer, Decimal and Date range controls. Both screens read
their headings, filter kinds, listed facets, numeric bounds, layout and reset point from their materialized
definition. The row's title and key come from the materialized metadata. The gutters and Every type's display-only
Blanks column remain part of the screen frame.

The Items definition matches the checked JSON fixture. The two sample files still draw 1,937 shown and 388 blank
cells across 155 messy rows, and 312 shown and 63 blank cells across 25 clean rows, with no missing values,
mismatches or refusals. The 180-row parity test renders the former drawing path beside the materialized table.
Category and Dimensions come from the catalog, and the Category group heading keeps its words and gains the cell's
hover title. Browser verification is pending.

`bun run beep scratch test data-table` passed 942 tests in 69 files with one worker. `bun run beep scratch check`
reported no data-table diagnostics, including the 55 compile-time refusal assertions. The full check exited 1
on the two scratchpad configuration differences and diagnostics in documentation-site and ts-morph-probe.

### Step 6, annotations

`ColumnAnnotation` supplies a field's drawing, format parameters, removals and opening settings. The default column
order and table opening live on the row's `TableAnnotation`. `definitionFromAnnotations` reads only decoded key
annotations, takes the caller's keep, and assembles a definition for the row's own identity. It distinguishes a row
without a default table from one whose annotation was hidden by a later check. It also reports malformed annotations,
listed fields the row lacks, annotated fields left out of the column list, and an invalid assembled definition.

The augmentation reserves `dataTableColumn` for key annotations and `dataTable` for value annotations.
`tableAnnotationFor(row)` checks column names against that row at authoring time. Putting the row-specific
`TableAnnotationOf<T>` directly on Effect's global annotation interface changed assignability between otherwise
compatible codecs. The augmentation therefore uses the common payload shape, and the helper supplies the row-specific
type. Optional fields carry column settings on both sides of `OptionFromOptionalKey` because the annotation before
the transformation belongs to the encoded key and the table reader looks at the decoded one.

Every type declares its default on the existing row. The annotated Items view in `source/AnnotatedItemRow.data.ts`
extends the scratch shape with Active and Discontinued as already-computed fields. Its definition names the scratch
row and has an empty derivation list. The checked Items builder names StoredItem and records the two derivations it
applied. Both screens continue to use their checked builder definitions.

The tests compare each annotated table with its builder's full opening and column layout, drawings, labels,
filters, metrics, groupings and format catalogue. Items reads SKU and UoM as written and renders the same cell
markup across all 155 messy and 25 clean sample rows. The Every type test compares the drawn cells over every
generated row. Additional tests cover nonzero decoded width, hidden, missing and malformed annotations, unknown
fields, and compile-time refusals for wrong placement and misspelled column names.

`bun run beep scratch test data-table` passed all 951 tests in 70 files with one worker. `bun run beep scratch check`
reported no data-table diagnostics. The full check exited 1 on the existing scratchpad configuration differences
and diagnostics in documentation-site and ts-morph-probe.

### Step 4 follow-up, nested sibling representations

The final source review found that a named cell could accept a sibling struct whose inner flag was nullable when its
read expected an Effect Option. The two fields had equal table property types and a plain outer representation. The
guard would then refuse the row during drawing. The check now retains the decoded AST and follows struct fields and
list elements. A refusal names the sibling and its nested path. Composite shapes that cannot be inspected are refused
unless the row and registration share the decoded AST. Individual value refinements still belong to the draw guard.

The regression materializes a checked table and renders its Option-backed struct and list siblings, including an
absent flag in a list element. The equivalent null-backed row is refused at the inner flag and at the inner flag
of a list element.

`bun run beep scratch test data-table` passed all 952 tests in 70 files with one worker. `bun run beep scratch check`
reported no data-table diagnostics and exited 1 on the existing scratchpad configuration differences and
diagnostics in other experiments.

### Final browser and test checks

The independent recheck after the nested sibling repair passed 952 tests in 70 files with one worker.
The scratchpad type-check reported zero data-table diagnostics and exited 1 on the existing configuration
differences and diagnostics in documentation-site and ts-morph-probe.

At 1440 × 900 the eight headings had their opening widths and the grid had one tab stop. The first row was
Brass Washer M6, SKU AAT-7076, $26.99 and 2,455 BX. The footer counted 155 items. With rows grouped by
Category, choosing Sum under Unit cost gave $554.7511 for the 29 components and $20,580.0011 overall.
The browser console recorded zero errors and zero warnings during the final recheck. The wider interaction pass,
including phone cards, keyboard controls and the long list, is in the
[parity checklist](../../../explorations/data-table/research/09-parity-checklist.md#checks-after-switching-the-screens-to-table-definitions).

## Editing a value in its cell

Steps 1 to 11 of section 8 of
[the editing report](../../../explorations/data-table/research/11-editing-in-a-cell.md#8-the-steps) are built,
one commit each (step 9's list notice had a fix of its own). The Derived tab's Items table edits in its cells for an
editor; with nothing edited it reads as before.

### What is built

- The schemas (`table/Edit.ts`, `table/TableWrite.ts`). `ColumnAccess` (Reads, Edits); `EditValue`, a tagged union of
  Blank, NotOwn and the five kinds that edit; `RecordKey`; `Revision`; `CellAt`, `CellEdit` and `SavedEdit`, each
  extending the one before; `EditProblem`; `EditLog`. `SaveRefused` (Invalid, ChangedMeanwhile, NotAllowed,
  Unavailable, Gone) and the `TableWrite` contract. `DecimalText` is exported from `core/Value/Value.model.ts`.
- The policy (`table/Edit.policy.ts`). `EditorKind`, `editorKind` by data type (Boolean, Integer, Decimal, String
  and Date edit; the other eight are None), and `editorOf`, which gives Choice to a text column that lists its values.
  The matrix test covers all thirteen types, every column of Every type and the Items columns.
- The readings (`table/EditReading.rules.ts`). There are three levels, and the most specific wins: the table's own
  reading, then the value type's (`ValueType.reading`; the catalog's cost and day say one), then the floor, which
  reads through `operandOf`. `readingOf` gives one `fieldCodec` per column. `ValueType` gains `write`, the value
  written back as the row holds it, which only a value type made by `ValueType.reading` has. The Items table's
  readings are in `source/ItemReadings.data.ts`, over `readCount`, `readUnitCost` and `readDate`, and use Items'
  form sentences word for word.
- The definition. `access` is a required field of every column in `TableDefinition`, with no default. The builder's
  `edit: true` writes it, and the Items table marks its eight columns. `checkDefinition` refuses two cases, each
  naming its column: a derived column marked to edit (`DerivedDoesNotEdit`), and a column whose type has no editor
  (`KindDoesNotEdit`, which also names the type).
- The store and the write.
  - `source/HeldItems.service.ts` holds one `SubscriptionRef` of the samples' items, the long sample's included
    (`heldSamples`, `source/LongSample.rules.ts`). The query's handler reads it on each page, and `scratchItemsLayer`
    provides it beside the API with `Layer.provideMerge`.
  - `sampleRows` is now a read-only stream atom that collects the pages again on each change of the store.
  - `source/HeldItems.write.ts` builds `save` and the harness's `meddle` (`saveAsSomeoneElse`, `remove`) over the
    Items table. `save` writes with `SubscriptionRef.modifySomeEffect`, so a refusal and the already-stored answer
    publish nothing. It checks the item whole against `S.toType(StoredItem)`, so -5 is Invalid whatever the box let
    through, and it stores the item at one revision more.
  - `source/ItemsWrite.service.ts` is the service tag and its layer.
- The machine (`primitives/CellEdit.state.ts`). One cell's editing: `State` (Reading, Editing, Saving, Refused,
  Conflicted), `Message`, `Intent` (Save, Move, Log), `Refusal`, `Leave`, `DraftReading`, `SaveAnswer`, `initial`
  and `update`. Its transition table is example tests, state by message, every dash included
  (`CellEdit.state.test.ts`). Section 2.4's six invariants are property tests over arbitrary states and message
  sequences (`CellEdit.state.property.test.ts`).
- The log and undo (`table/EditLog.rules.ts`). `sending` marks a row's save or undo as out. `afterSent` gives the log
  after an answer and the line's notes. `undoOf` gives the next undo, or why none. `forgetRow` drops a row whose
  undo was refused before sending. The line's sentences are `earlierDroppedSentence`, `cannotUndoSentence` and
  `undoRefusedSentence`, with their words in `primitives/EditWords.data.ts` (`logWords`). `SentEdit`, `LogNote` and
  `UndoRefused` are schemas in `table/Edit.ts`. The tests run on the held items through `test/table/EditLog.fixture.ts`,
  a visit with its own store, log and editor, which records who made each write:
  - three examples, as section 2.5 lists them;
  - an undo of a row changed since;
  - an undo while a save is out;
  - the rule of 2026-12-05;
  - two properties of section 2.5;
  - the property of a meddle between Opened and Confirmed, over the machine and the held source.
- The keys (`primitives/EditKeys.ts`, `primitives/EditKeys.rules.ts`), beside the grid's own key rules.
  - `editKeyOf` reads a press while no editor is open: Ctrl+Z or Cmd+Z alone is `Undo`, a plain F2 is `F2`, and the
    rest is `gridKeyOf`'s. From inside an editor it reads nothing.
  - `editIntent` says what the key does for an `EditAccess` (Viewer, or Editor with the ids of the columns that
    edit). It answers `Edit`, `Explain`, `Undo`, or the grid's own intent.
  - `editorKeyOf` reads the keys of an open editor: Enter, Tab, Shift+Tab and Escape.
  - `getIsEditableTarget` (`MenuKeys.rules.ts`) also counts anything inside `[data-cell-editor]`. Its test reads the
    pure `isEditableElement` it now calls, since the tests run on Node with no DOM.
  - Tests: "/", Ctrl+K, Ctrl+Shift+S and F, Backspace and Delete never reach `Edit` or `Undo`; a property that an
    edit opens only on a plain Enter or F2 and an undo only on Ctrl+Z or Cmd+Z alone; every grid key but Enter still
    does what the grid does; the menus' shortcuts do nothing from a list's item or a calendar's day inside an editor.
    Each kind has a sequence of keys alone that ends in a `Save`, through the Items table's own boxes: Text, Whole,
    Exact and Day by typing then Enter, Whole by typing then Tab, and Choice by Down then Enter.
- Tests: 1028 in 75 files, up from 952 in 70, after step 5; 1074 in 79 after step 7; 1098 in 80 after step 8. They cover each schema's generation and round trip; the policy matrix;
  section 3.2's table with Items' words; `read(show(v)) = v` for each kind; 1.005 read exactly; Items and Every type
  with no problems; both definition refusals; each of section 8's write tests; and the revision property over random
  sequences of saves, meddles and removals.

### What steps 9 and 10 built

- The editors (`primitives/CellEditor.component.tsx`), the DataGrid's carried over onto the installed components
  (decision the-editors-are-the-datagrids-carried-over):
  - a box over the cell (`InputGroup`, `InputGroupInput`) for Text, Whole, Exact and Day, its text selected as it
    opens, with what the row says beside it: "$" before Unit cost, the row's unit after Qty on hand and Reorder point
    (`itemAddons`, `DerivedTables.bindings.tsx`); a Day box has the calendar's button beside it (`Calendar` in a
    `Popover`), read and written by the date filter's own `dateOfDay` and `dayOfDate`;
  - a list in a popover anchored to the cell (`Command`) for Choice: the cell's value stays drawn under it, the value
    the editor opened on is checked and highlighted, a pick saves at once, Tab leaves with nothing picked, Escape
    abandons; under the list, the column's notice of the highlighted value (UoM: "Qty on hand will read 2,455 EA;
    Reorder point 312 EA", `source/ItemNotices.rules.ts`);
  - a box's refusal in words in a popover tied to the box (`aria-describedby`), in the destructive colour;
  - the cell while it saves: a spinner and the value being saved, muted, `aria-busy`;
  - a refusal for good (no longer allowed, gone) and a conflict, in a popover while focus is on the cell. The conflict
    says "Someone saved this item meanwhile: Qty on hand is now 1,681." with two outline buttons, "Take 1,681" and
    "Save 12"; neither is filled, since neither is the default.
  Every part, portaled or not, is marked `data-cell-editor`. No raw button or input, theme tokens only, and no filled
  button: the one filled primary of the surface stays the toolbar's.
- The atoms (`primitives/CellEdit.atoms.ts`). `cellEditKit` makes a table's editing once: each cell's machine as an
  atom keyed by table, row and property (`Atom.family`, kept alive, so a cell scrolled out of a long list keeps its
  state); the log; the line; the last cell opened; and a cell waiting to open while its row has a save out, opened
  once the save answers Saved. A Save intent runs `TableWrite.save` with `Effect.runFork`; its answer is turned into
  a `SaveAnswer` (`answerOf`, which gives Gone its words) and sent as `Answered`. `access` is Editor, with the
  definition's columns marked to edit, when the screen holds a write side, and Viewer otherwise.
- The line under the toolbar (`EditLineBar`, `primitives/EditLine.ts`): the record, the column, the old value and
  the new ("Brass Pallet Wrap · Qty on hand: 1,680 to 12 · Undo"), an undo's ("12 back to 1,680"), a refused value's
  sentence, a conflict, and a refused undo's. It draws nothing, and takes no room, until the first.
- The keys and the grid (`GridRegion.runtime.ts`). The handler reads `editKeyOf` and `editIntent`; a double-click is
  `doubleClickIntent`, the same choice as F2. Tab and Shift+Tab after a box move to the next or previous column of the
  row that edits (`tabTarget`), and stay on the cell at the row's last; Tab again leaves the grid.
- The screen. `DataTable.atoms.ts` composes `itemsWriteLayer` over `scratchItemsLayer` with `Layer.provideMerge`, so
  the write side shares the one store. `itemsWrite` reads `Effect.serviceOption(ItemsWrite)` for the harness's
  Editor and gives none for its Viewer (`harnessRole`). `itemsMeddle` is the harness's hands. The harness row gains,
  on the Derived tab, a Role group (Editor, Viewer) and a Someone else group ("Save as someone else", "Remove"), each
  acting on the cell the last editor opened on; pressing one keeps focus where it is, so an open editor stays open.
  `theirValue` (`primitives/CellEditor.rules.ts`) is what someone else saves: a whole number one more, a yes or no
  turned over, the next of a list, a text with "(theirs)".
- Held in place (`table/HoldInPlace.rules.ts`, decision an-edited-row-holds-its-place-while-focus-is-in-it). An editor
  opened on a row records the row's place among the drawn lines (`TableBinding.hold`); `holdInPlace` draws the lines
  with the row put back there, as the table holds it now. The counts, group counts and totals read what is stored at
  once. A quiet line under the row says what it will do (`heldMove`): "No longer in this filter: it goes when you move
  on.", "Now in supplies: it moves when you move on." (the group in its heading's words), that its place in the order
  changes, or, for an item no longer stored, the gone words. Focus leaving the row lets it go (`GridEdit.focusLine`):
  to a cell of another line, or out of the grid but not into an editor's own parts.
- Tests: 1111 in 84 files, up from 1098 in 80: `theirValue`; the double-click and `tabTarget`; the line's sentences;
  the UoM notice; `holdInPlace` and `heldMove` by example, and `holdInPlace`'s property (the held row drawn once, at
  its place or last, the others in the query's order).

### Differences from the report

- `RowKey` is `RecordKey`: the identity test refuses a second `RowKey`, because `FilterMenu.ts` has one.
- `EditValue.NotOwn` carries `shown`, the words its cell said, so that the line under the decision on an edit over a
  value its column cannot hold can name the old value.
- `access` sits in the definition schema (`ColumnDefinition`) and is required. The report put `edit` on `Override`;
  that is still how the builder says it. An annotation can never make a column edit: `ColumnAnnotation` has no
  `access`, and an annotated column reads.
- The two refusals are `DefinitionProblem`s, not `TableProblem`s, since the definition is what the tables are now
  built from.
- Who may edit is not in the definition. By decision the-editor-role-edits-a-cell, it goes to the table from its
  screen: the screen provides `ItemsWrite` or does not.
- `ValueType.write` takes `unknown`, and `ValueReading`'s members are methods. With `(value: A)`, a `ValueType<A>`
  could not stand in the kit's `ValueType<unknown>` list.
- The store is keyed by `ItemSample`, the long sample's 15,035 items included, made from the messy items when the
  store is made (decision the-long-samples-rows-edit-like-any-other). The long sample's first copy is the messy items
  themselves, with their ids, so a save or a removal writes the item in every sample that holds it.
- `sampleRows` scopes each collection (`Effect.scoped`), because the stream form of `runtime.atom` gives no `Scope`
  and the in-process client needs one.
- The floor's and the store's words are new and are not Items' own:
  - "<Column> is empty. It needs a value."
  - "<Column> is not one of its values. Pick one from the list."
  - "<Column> is not a text."
  - "<Column> does not change here." for NotAllowed.
  - "<Column> cannot hold <value>." for Invalid from the store's check.
- A test of "5.5" in Reorder point is added to section 3.2's table.
- The matrix test's round trip for each kind is in `EditReading.test.ts`, as property tests per kind.
- `update` is a dual, `update(state, cell, message)` or `update(cell, message)(state)`. It answers
  `{ state, intents }`, as Items' `ItemEditor.state.ts` does, not a tuple.
- `Refusal`'s identifier is `CellEditRefusal`, since `QueryRefused.ts` already declares a `Refusal`.
- Two cases the report's table does not name now close the editor with nothing sent, so that no save carries its
  own before (invariant 2):
  - a ChangedMeanwhile whose stored value is the very value sent;
  - a KeptMine whose stored value is already the person's.
- A confirm by focus leaving (`Away`) is a dash in Refused, as the report says of every state but Editing. Note (f)
  read alone would send it again.
- Invariant 1 is tested from every state but Saving. Saving has no editor to press Escape in, and a KeptMine after its
  answer is a new choice by the person.
- `afterSent` takes a `SentEdit` (Save or Undo), not a bare edit. It answers the log and a list of notes rather than
  one optional sentence, since one answer can both drop earlier entries and be an edit that cannot be undone. The
  words are made by the sentence rules from the record's name, so the rules stay free of the rows.
- `undoOf` takes each row's revision as the table holds it (a `HashMap`), not the rows. A row it does not hold is
  gone, and is ChangedSince.
- `UndoRefused` has no `NotOwn` case. By the decision of 2026-12-05 an edit over a value its column cannot hold never
  enters the log: its save gives the `CannotUndo` note. Its line names the column and the old value,
  as the decision asks and the report's sentence did not: "Brass Pallet Wrap · Qty on hand: set to 21 · Qty on hand
  cannot hold 21.5, so this cannot be undone." "cannot hold" is the five-sentence decision's word.
- The chain counts a save as this visit's only when it was answered one revision on from the revision it was sent at.
  A revision rises by one with each write. A save answered at another revision wrote nothing: someone else had stored
  the very value. That save drops the row's earlier entries and does not join the log.
- Known limit, not fixed. Someone else may store the very value typed exactly one revision after the one the editor
  opened on. The answer is then the same as for this visit's own write: Items' "safe to send twice" answers the stored
  item and does not say who wrote it. The log takes that save as this visit's, and its undo puts the opened value back
  over a value the person typed themselves. The property test states this case: an undo passes over another's
  write only when a save of this visit was answered with it, at the same value. Telling the two apart needs a source
  that says whether it wrote.
- `editIntent` wraps the grid's intent in `EditIntent.Grid` rather than adding three cases to `GridIntent`, so
  `gridIntent` and the screen's handler are untouched. `editKeyOf` takes whether the press is inside an editor, a
  boolean the runtime gets from `getIsEditableTarget`, rather than the target.
- A viewer's Enter on a body cell is what `gridIntent` answers today, `Stay`, not the report's `Pass`. The built grid
  keeps Enter on a cell with no control from the browser. F2 and a viewer's Ctrl+Z are `Pass`.
- An editor's Ctrl+Z is `Undo` even on a resize handle or a heading's control, "anywhere in the grid" as the report's
  table says.
- `editorKeyOf` and `EditorKey` (Confirm, Keep, Abandon) are new. The report names the editor's keys in a table but no
  rule. With a list open, Tab is `Keep`: it leaves with the opened value, so the machine closes it and sends nothing.
- A double-click is not a key and has no rule here; step 9 opens the editor on it with the same `Edit`/`Explain` choice.
- The calendar's own keys (its button, arrows, Enter) are not tested, and the calendar was not opened on screen: no
  Items column on the Derived tab at rest is a Day that edits.
- A typed value refused is said in two places: by the box, in a popover tied to it, and on the line, naming the record.
  The decision on the five sentences puts them on the line; the box's popover is the DataGrid's place for them. The
  line names the cell its refusal or conflict is about (`EditLine.about`), and Escape in that cell's editor, or taking
  the stored value, clears it (`lineAfterStep`, `primitives/EditLine.rules.ts`; decision
  a-quantity-below-zero-is-refused-in-its-own-words). A saved edit's line, and another cell's refusal, stay.
- A number or a day on the line, in the conflict and in a cell while it saves reads as its cell prints it
  (`cellWords`, `primitives/EditLine.rules.ts`): through the rule the column's cell writes with and the row's siblings,
  so "Unit cost: $0.57 to $1.005" and "Qty on hand: 1,680 BX to 12 BX" (the unit, since the cell shows it), and the
  conflict's buttons "Take 14 BX" and "Save 30 BX". This differs from the line decision's own example ("Qty on hand: 8
  to 12"), which predates the decision that a value reads the same in its cell and on the line. A list's value keeps
  its owner's words; a value with no cell words (a blank, a row no longer stored) is written as its box writes it.
- A whole number below 0 in Qty on hand or Reorder point reads "<Column> cannot be below 0." (`belowZeroWords`,
  `belowZeroSentence`), naming the column by its heading: the table's own reading is now given the column
  (`CellEditConfig.own` takes a `ReadColumn`). 21.5, -21.5 and -0 keep Items' whole-number sentence.
- The report's "Show" link to a held row (section 5) is not built.
- The machine's Log intent is not used: `afterSent` writes the log on every answer.
- The held row is recorded when its editor opens, not when its save answers, so its place is the one the person saw.
  Its note for a sort that moves it, and for an item no longer stored, are not in the report (see "Still
  provisional").
- The harness row grows by two groups on the Derived tab. The table, its toolbar and its totals are as before.

### Seen on screen

Step 8 changed `getIsEditableTarget`, which the grid's key handler calls. At 1440 × 900 on the Derived tab, after
"155 items" and 300 ms, the grid had one `tabindex="0"`, on the Name heading. Each key was pressed and the focused cell
read:
- Down went to row 1, column 1: "Brass Washer M6".
- Right went to row 1, column 2: "AAT-7076".
- End went to row 1, column 8: "Not set".
- Home went back to "Brass Washer M6".
- Ctrl+End went to the totals' last cell: "Calculate", row 156, column 8.
- Ctrl+Home went back to the Name heading.
- Enter on the heading opened its menu: "Move right", "Pin to start". Escape closed it.

All as before. 390 × 844 and dark mode were not seen.

On the Derived tab at rest at 1440 × 900, after the store change:
- The set widths (each heading's `style.width`) of Name, SKU, Category, UoM, Unit cost, Qty on hand, Active and
  Vendors were 200, 104, 136, 84, 104, 136, 98 and 232 px. Their drawn boxes are about 1.25 times that, and not
  because of zoom: the page's zoom is 1. The table's `min-width` is the widths' sum, 1094 px, and the fixed-layout
  table stretches to fill its 1366 px container, each column by 1366 / 1094. The bar's figures are the set widths.
- Row 1 read: Brass Washer M6, AAT-7076, components, BX, $26.99, 2,455 BX, Yes, Not set.
- The totals row read "155 items", then seven "Calculate".
- The toolbar's controls were present: Sort, Filter, the quick facets and the sample buttons.
- The grid had one `tabindex="0"`. The page showed no alert.

390 × 844 and dark mode were not seen for this step.

### Seen on screen, steps 9 to 11 (`.scratch/shots/edit-*`, in the primary clone's `.scratch`)

On a fresh page each time, after the totals row and 300 ms. Light at 1440 × 900 unless said.
- Nothing edited: headings Name, SKU, Category, UoM, Unit cost, Qty on hand, Active, Vendors at set widths 200, 104,
  136, 84, 104, 136, 98, 232 (drawn about 1.25 times that, the 1094 px table stretched to its 1366 px container);
  row 1 Brass Washer M6, AAT-7076, components,
  BX, $26.99, 2,455 BX, Yes, Not set; totals "155 items" then seven "Calculate"; the same toolbar; one
  `tabindex="0"` in the table; no line under the toolbar. The harness row adds "Role: Editor, Viewer" and "Someone
  else: Save as someone else, Remove" (both off until an editor has opened).
- Row 12 (Brass Pallet Wrap), Qty on hand, Enter: a box holding "1680", all selected, "BX" after it. Typed 12, Enter:
  the cell reads "12 BX", focus stays on it, and the line reads "Brass Pallet Wrap · Qty on hand: 1680 to 12 · Undo"
  (after the change to whole numbers, "1,680 to 12", seen in dark).
- Enter, typed 21.5, Enter: the box stays, red, with "Quantity on hand is not a whole number. Write it as digits, for
  example 120." under it and on the line after "Brass Pallet Wrap · ". Escape: the cell reads 12 BX again.
- Enter, typed 99, Escape: the cell still reads 12 BX, the line unchanged. Escape never saved.
- Category on row 12, Enter: the list raw-materials, components, finished-goods, packaging (checked and
  highlighted), supplies. Down, Enter: the cell reads "supplies"; the line "Brass Pallet Wrap · Category: packaging to
  supplies · Undo".
- Ctrl+Z: Category back to packaging, the line "… Category: supplies back to packaging · Undo". Ctrl+Z again: Qty on
  hand back to 1,680 BX, the line "… Qty on hand: 12 back to 1680", with no Undo left.
- Viewer, then Enter on Qty on hand: the page's HTML length was the same before and after (848,816), no box, no line.
- Editor again, a double-click on Unit cost: a box holding "0.57" with "$" before it.
- Tab from that box: focus on Qty on hand's cell, no editor open, nothing saved. Enter, Tab: focus stays on Qty on
  hand (the row's last column that edits). Tab again: focus left the grid (the page's body).
- Seen on a row edited by hand (Save as someone else): Enter on Qty on hand, "Save as someone else" (the box stayed
  open), typed 12, Enter: "Someone saved this item meanwhile: Qty on hand is now 1,681." with "Take 1,681" and
  "Save 12"; the line said the same after "Brass Pallet Wrap · ". "Save 12": the cell reads 12 BX, the line "Qty on
  hand: 1,681 to 12 · Undo".
- Seen on a row edited by hand (Save as someone else): then "Save as someone else" (13) and Ctrl+Z: "Not undone:
  someone changed Brass Pallet Wrap since." and the cell reads 13 BX.
- Seen on a row edited by hand (Remove): under the packaging filter, Enter on Fiberglass Void Fill's Qty on hand,
  Remove: the row stays, with "No longer in this filter: it goes when you move on." under it (since changed to the
  gone words) and the count 26; typed 5, Enter: the popover and the line read "This item is not there any more: it
  may have been taken back with its import."
- Held under a filter (Category is packaging, 28 items): Fiberglass Crate's Category to supplies. The row stays third
  with "No longer in this filter: it goes when you move on." under it; the count reads 27. Down: it is gone.
- Held under a sort (Qty on hand ascending): Stainless Stool, third, 0 to 9,000. It stays third with "Its place in
  the order changes when you move on." Up: it is gone from the top.
- Held under a grouping (Category): Oak Hinge in components to supplies. It stays under components (whose heading
  already reads 28 items) with "Now in supplies: it moves when you move on." Down: it is under "Category: supplies ·
  38 items".
- Dark at 1440 × 900: the UoM list on row 1 with "Qty on hand will read 2,455 EA" under it after Up to EA; the
  refused box and its words; the line after a save. Readable, on the theme's colours.
- 390 × 844, light and dark: the cards as before; a double-click and Enter on Brass Washer M6's card opened nothing,
  no `data-cell-editor`, no line, no table; the document 390 px wide. A phone's card does not edit in place.
- The console, on a fresh page through a save, an undo, a refused value and Escape: no error and no warning, only
  React's DevTools note. The one error of the session was a module being replaced while it was being edited.

### What is not done

- The calendar was not opened on screen, and Every type does not edit (its binding has no edit).
- A save on the long sample takes about a second (see "The checker's faults, fixed"): every save collects the
  selected sample's pages again through the query.
- The report's "Show" link is not built.
- The known limit of the chain (someone else storing the very value one revision on) stands.

## The checker's faults, fixed

A sceptical checker found five faults in editing a cell; Benjamin decided them in
[the long sample's rows edit like any other](../../../decisions/2026-12-05-the-long-samples-rows-edit-like-any-other.md)
and [a quantity below zero is refused in its own words](../../../decisions/2026-12-05-a-quantity-below-zero-is-refused-in-its-own-words.md).
One commit each; each was reproduced first, on screen or in a test.

### What changed

- The long sample's rows save. The store holds all three samples (`heldSamples(files, longCopies)`); the query reads
  the selected one from it, and the long sample's memo in the query's handler is gone. A save or a removal writes every
  sample holding the item. Tests: a copied row saves, a messy item saved is the long sample's first copy too, and a
  removal leaves neither. The write tests' store holds a long sample of two copies, the log fixture's one copy, so
  they stay fast.
- "-5" in Qty on hand reads "Qty on hand cannot be below 0." (Reorder point: "Reorder point cannot be below 0."). The
  test that expected the whole-number sentence for -5 was wrong and now expects this one.
- The line clears a refused value on Escape and the conflict on "Take <value>" (`lineAfterStep`, with tests).
- The line writes each value as its cell prints it (`cellWords`, with tests that the cell prints the same).
- This note's 1.25 is the table stretching to its container, not zoom (above).

### Seen on screen, 2026-12-05 (1440 × 900, light)

- The Derived tab at rest, on a fresh page after "155 items" and 300 ms: headings Name, SKU, Category, UoM, Unit
  cost, Qty on hand, Active, Vendors at set widths 200, 104, 136, 84, 104, 136, 98, 232 (drawn 250, 130, 170, 105,
  130, 170, 122, 290; zoom 1; the table's min-width 1094 px, drawn 1366 px in a 1366 px container); row 1 Brass Washer
  M6, AAT-7076, components, BX, $26.99, 2,455 BX, Yes, Not set; totals "155 items" then seven "Calculate"; the toolbar
  as before (the three sample buttons, the tabs, the harness's Role and Someone else, the quick facets, Sort, Filter,
  View); one `tabindex="0"` in the table; no alert; no line under the toolbar.
- The long sample: "items_messy.csv × 97" read "15,035 items" 1.1 s after the click. Scrolled by the wheel to the
  middle (row 7,426 of 15,035, Stainless Bearing 608 (49), 4,869 EA), Enter on Qty on hand: a box holding "4869";
  typed 12, Enter: the cell reads "12 EA" and the line "Stainless Bearing 608 (49) · Qty on hand: 4,869 to 12 · Undo"
  (before the line's values took their cell's unit). From Enter to the cell settled (not busy, reading the new value):
  1,035, 1,050 and 966 ms for three saves in the middle, 967 ms for "Fiberglass Crate (2)" (a copied row, row 2,
  3,911 BX to 7: the cell reads "7 BX", the line "Fiberglass Crate (2) · Qty on hand: 3,911 to 7 · Undo"). Before
  this fix each of these answered the gone sentence. These times were measured with the first fix alone; the later
  three change only words.
- Why a save there takes about a second: a profile of one save (1.8 s under the profiler) spent about 0.73 s in the
  in-process query client, which sends all 15,035 items again, a page at a time, each through `StoredItem`'s schema;
  about 0.28 s working the rows and the held source out again from the new list; and about 0.29 s in React's
  development-build prop diffing. Not fixed: the small fix, the table reading the store's changes directly instead of
  collecting the query's pages, keeps the one store but stops the table reading through the hosted query, which is a
  choice for Benjamin. A fix that keeps the query would patch the changed row into the rows held instead of collecting
  them again, which is not small.
- Brass Pallet Wrap, Qty on hand, Enter, typed -5, Enter: the box stays, with "Qty on hand cannot be below 0." in its
  popover and on the line after "Brass Pallet Wrap · ". Escape: the line is gone, the cell reads 1,680 BX. Typed 21.5,
  Enter: "Quantity on hand is not a whole number. Write it as digits, for example 120." as before.
- Typed 12, Enter: the line "Brass Pallet Wrap · Qty on hand: 1,680 to 12" with Undo (before the cell-words fix). Typed
  21.5, Enter: the refusal on the line; Escape: no line under the toolbar (before the fix it kept the refusal).
- Seen on a row edited by hand (Save as someone else): Enter, "Save as someone else", typed 20, Enter: "Someone saved
  this item meanwhile: Qty on hand is now 13." on the line; "Take 13": the cell reads 13 BX and there is no line
  (before the fix it kept the conflict sentence).
- Unit cost of Brass Pallet Wrap, Enter: a box holding "0.57"; typed 1.005, Enter: the cell reads "$1.005", the line
  "Brass Pallet Wrap · Unit cost: $0.57 to $1.005" (before: "0.57 to 1.005"). Qty on hand, typed 12, Enter: the cell
  "12 BX", the line "Qty on hand: 1,680 BX to 12 BX". A conflict then said "Qty on hand is now 14 BX." with the
  buttons "Take 14 BX" and "Save 30 BX".
- The console: only React's DevTools note on each load.

390 × 844 and dark mode were not seen for these fixes.

### What is not done

- A save on the long sample still takes about a second (above).
- Tests: 1124 in 85 files, up from 1111 in 84.

