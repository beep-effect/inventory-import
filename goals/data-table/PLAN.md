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

## Step 7's list

Filled by step 7, one line for each rule or fault of the brief's Deferred: met by which list, and how it was settled.

## Log

- 2026-12-05. Seeded from the brief, which Benjamin confirmed matches, with placement, editing, names and the day
  brand decided the same night.
