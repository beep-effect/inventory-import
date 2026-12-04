---
status: open
started: 2026-12-04
template: screen
libraries:
---

# Data table

Can a data table derive its columns and behavior from a real inventory row model? See the
[exploration packet](../../../explorations/data-table/BRIEF.md). This note covers slice 1, "Derived".

## How to run it

- `bun run beep scratch test data-table`: the port's core, the adapter, the kit and resolution, the formatting, and
  every sample row drawn through the derived table.
- `bun run beep scratch check`: the type-checker with the Effect diagnostics. `table/Table.types.ts` holds the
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
  received on (`DataTable.test.ts`). Every value, an override's too, is held to its column's data type all the way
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
  quantity carries its unit through an override that receives the row (provisional, asked of Benjamin). A list of
  groups (vendors) or a value type below the top level is said as a column problem, `NestedNotDrawn`, until it is
  decided how a nested value reads (provisional, asked of Benjamin); vendors is not on the screen.
- Seen on screen after the review, at 1440x900 and 390x844: row 1 "Fiberglass Crate | XRR-0266 | packaging | BX |
  3,911 BX | $4.58 | No | fragile | 2024-01-03"; the note "Not shown / Stocking is not shown: it holds one of 3
  different shapes."; the sample switch two ghost buttons, the chosen one pressed and muted; the title, the switch
  and the table start at 36 px (16 px at 390); no red cell; no console error.

## Provisional choices

Each sits in one named place, so a different answer is a small change.

- P1, the calendar day's brand: a local `Day` in `core/Value/Value.model.ts`, and `DateValue` is `Day`. The bridge
  from the catalog's `IsoDate` is `receivedDayType` in `kit/CatalogValueTypes.data.ts`.
- P2, Integer: a safe integer held as a JavaScript number, the constant `IntegerRange` in
  `core/Value/Value.model.ts`.
- P3, the object type's primary key and title: required in the adapter's options and typed by the row's names,
  `DeriveOptions` in `table/Metadata.ts`.
- P4, two value types of one identity: the first wins and the second is a problem (`ValueTypes.add` in
  `table/ValueType.ts`, used by `Kit.byValueType` in `table/Kit.ts`); the experiment kit is tested to have none.
- The object type's display name is the last part of the row's identifier (`<package>/<Name>`) in sentence case,
  "Stored item", while its API name keeps the whole identifier (`Metadata.fromSchema` in `table/Metadata.ts`).
- A column's default label is the field's name in sentence case (`defaultLabel` in `table/Label.rules.ts`); an
  override relabels it ("SKU", "Unit").
- A day is shown as written, year-month-day (`DateCell` in `primitives/Cell.component.tsx`).
- An override's cell receives the row (`OverrideCellProps` in `table/Resolve.ts`); a value type's and the floor's
  cells do not.
- A nested value the floor cannot draw as its own is a column problem, `NestedNotDrawn` (`table/Resolve.ts`).
- A missing required value reads "Missing, and it is required" (`cellWords.missing`).
