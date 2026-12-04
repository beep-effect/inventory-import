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
- `DataTable.data.ts`: the items table, ten named columns: name (the title, semibold), SKU (a property override:
  `Code`, monospaced, label "SKU"), category, unit (an override of the label only), quantity on hand, unit cost (the
  value type's money cell), lot tracked, tags (the floor's list cell, badges), first received on, created at. Stocking
  is left out by name; `untypedWithStocking` is what the adapter says when it is not.

## What was found

- The real `StoredItem` derives. With nothing left out the adapter refuses one field: stocking, a union of three
  shapes. With stocking left out, all ten named columns resolve with no column problem, and the experiment kit has
  no problems.
- Every cell of every sample row draws: 155 rows of `items_messy.csv` give 1,528 cells shown and 22 blank, 25 rows of
  `items_clean.csv` give 247 shown and 3 blank, no mismatch in either. Every blank is in First received on
  (`DataTable.test.ts`). This is the run-time check of `Metadata.unsafeOf`'s one cast.
- Where each column's cell comes from (`from.cell`): SKU from the property override, unit cost from its value type,
  every other column from its data type. First received on is from the data type too: its value type is only made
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
- A string literal union draws its stored code: the category shows "RawMaterials", where the Items page shows words.
  The derived table has no words for an option yet.
- A quantity does not carry its unit (`docs/ui.md` wants "3,911 BX"): a cell receives its own value, not the row.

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
- A column's default label is the field's name in sentence case (`defaultLabel` in `table/Label.rules.ts`); an
  override relabels it ("SKU", "Unit").
- A day is shown as written, year-month-day (`DateCell` in `primitives/Cell.component.tsx`).
