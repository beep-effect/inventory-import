---
type: History
title: Data table step 1, what moved and what stayed
description: What step 1 moved into @beep/table-schema, what stayed in the experiment for step 3, and the laws it brought to zero.
---

Moved into `@beep/table-schema`, one file a module under its own export key:

- The pruned port, flat: `Aggregation`, `DataType`, `Filter`, `Identifier`, `ObjectType`, `Ordering`, `Page`,
  `Property`, `Value`, `ValueFormat` and `ValueType`, each as its model, behavior, policy and values files, named
  as a library names them, without a kind ending
  ([decision](../../../explorations/data-table/decisions/2026-12-05-the-schemas-packages-files-drop-their-kind-endings.md)):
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
[decision](../../../explorations/data-table/decisions/2026-12-05-the-schemas-package-lands-with-every-law-at-zero.md)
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
  [decision](../../../explorations/data-table/decisions/2026-12-05-beep-locale-formatters-print-the-ports-values.md)).
  `FormatContext` carries `Formatters` in place of a locale and a zone.
- `block-files`: the files drop their kind endings (above).

The label rule ([decision](../../../explorations/data-table/decisions/2026-12-05-a-columns-label-is-its-fields-title-and-spanish-comes-from-a-catalogue.md)):
`propertyLabel` gives a `PropertyLabel`, `Titled` with the field's title as written or `Named` with the property's
name, tested in `test/PropertyLabel.test.ts`. The screen writes a name in sentence case (the experiment's
`defaultLabel`). The Spanish words catalogue in `@beep/locale` is wired in step 3, with the screens.

Every law of the package and of `@beep/locale` is at zero.
