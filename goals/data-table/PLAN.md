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
| 2 | The day's brand: `CalendarDay` in `@beep/schema` carries it, as a source patch in `vendor.json` with its reason; every place that passes a plain string for a day is fixed; the schemas package imports `CalendarDay` and its own `Day` goes | a type test refusing a plain string; `bun run beep vendor check` and CI green; `rg` finds no `Day` brand in the schemas package | 1 | todo |
| 3 | The table package: `@inventory/data-table`, made with `bun run beep create-package data-table --family ui-system --layer library`; the adapter, the kit, `NamedCell`, the registries, `checkDefinition`, `Table.fromDefinition`, `definitionFromAnnotations`, the interpreter, `TableSource` and `TableWrite`, today's thirteen compositions as primitives, and the editing code (editors, edit log, hold in place) moved in with their tests. Asks whether the table becomes an ARIA grid now that its cells edit, and whether the search box gets a contract free of TanStack | CI green with the moved tests; the command quoted; no TanStack Table or `@tanstack/react-virtual` in its `package.json` | 2 | todo |
| 4 | People on the new table, read only: its default definition an annotation on its row schema, checked; `ListTable` no longer imported there. Asks the day its page links stop opening a page | a `checkDefinition` test with no problem; a test that no column edits; seen on the preview beside `main` at 1440 by 900 and 390 by 844, the column menu, a facet count, the totals row, a grouping and the Format menu each used and written down; Enter, F2 and a double-click open nothing | 3 | todo |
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
  `Property`, `Value`, `ValueFormat` and `ValueType`, each as its `.model`, `.behavior`, `.policy` and `.values`
  files. Also `RecursionHint`, public because the recursive schemas name it.
- The table's schemas: `TableDefinition` (with `DefinitionProblem`, `DefinitionNote` and the column and opening
  schemas), `TableAnnotations` (`ColumnAnnotation`, `TableAnnotation`, `ColumnName`, `SymbolKeys` and the
  `effect/Schema` augmentation), and the pure modules these read: `Condition`, `Edit`, `Facet`, `FormatChoice`,
  `Group`, `HeldRepresentation`, `Offers`, `QueryRefused`, `RelativeRange`, `TableAddress`, `TableQuery`,
  `TableView`, `Totals` and `UntypedField.schema`.
- Their tests and the Items definition fixture, into the package's `test/`.
- The experiment's `Day` stays in `Value.model.ts` until step 2 brands `CalendarDay`.

Stayed in the experiment, for step 3:

- `definitionFromAnnotations`, `Metadata`, `Classify`, the `ValueType` registries, `Resolve` (`ColumnProblem`),
  `TableWrite` (`SaveRefused`), the kit, `NamedCell`, the primitives and the source. Each reads React, the kit or a
  registry.
- `ValueFormat.behavior.test`, `TableAnnotations.test` and `Edit.property.test`, because they import that code.
  `DataTable.test`, `Definition.test` and `Edit.definition.test` read the package's fixture by a relative path
  until they move.

Laws the package still fails, each for a reason the move could not settle alone:

- `schema-messages` (48) and `defaults` (26): a message annotation wants a catalogue that words each issue, and a
  fallback wants its schema to settle absence. Both change what a person reads, so they wait for step 3's screens.
- `tags` (13): the tests' wire inputs and expected encodings spell `_tag` as the wire does.
- `schema-types` (4): `ObjectFilter`, `PropertyType`, `ValueTypeFieldType` and `ValueTypeConstraint` are
  recursive, and `typeof X.Type` would be circular.
- `dual` (5): `Page`'s generic builder, `bounded` and its `build.between`, and the two constraints' static
  `between`.
- `identity` (3): `Page` names the schema its caller gives, and a check is built from another check's annotations.
- `locale-format` (4): the port's formatter calls `Intl` with the reader's locale, which is the formatter's job.

## Step 7's list

Filled by step 7, one line for each rule or fault of the brief's Deferred: met by which list, and how it was settled.

## Log

- 2026-12-05. Seeded from the brief, which Benjamin confirmed matches, with placement, editing, names and the day
  brand decided the same night.
