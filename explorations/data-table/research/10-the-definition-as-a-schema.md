---
type: Research
title: "A table's definition as a schema"
description: "Proposes one TableDefinition schema, held to a row by a Row-free pure check that returns every problem naming its column, with cells and derivations named in registries, derived values computed once, the builder emitting definitions and a reader of narrowly typed annotations; no stored reader is built."
---

# A table's definition as a schema

Read on 2026-12-04 from the worktree `.claude/worktrees/data-table-slice-2`, branch `data-table/slice-5-handled` at
`d34420b63`. Nothing was run: no test, type-check, docs check or screen. Every claim is read from source at the path
and line given ("read, not run"). Paths starting `table/`, `kit/`, `core/`, `primitives/`, `source/`, `reference/` or
a bare file name are in the experiment's folder, `scratchpad/experiments/data-table/`; every other path is from the
repository root. Effect APIs were read in `node_modules/effect/src` (Effect 4). This is the second version: two
sceptics read the first, and what changed is in section 10.

What it proposes. A table's definition becomes one `TableDefinition` value, an `S.Opaque` struct that is JSON on the
wire. It holds the row it is for, where its state is kept, the derived properties it adds by registered name, its
columns in order (each with an optional label, how it is drawn, its format parameters, the offers it removes and how
it opens) and how the table opens (order, quick filters, columns always shown). The two things that are functions
today are named instead: a cell by a name registered in the kit with the schema of the value it draws, a derivation by
a name registered with the row schema it reads. One pure rule, `checkDefinition`, holds a definition against a row's
metadata and returns either the checked definition or every problem, each a tagged case naming its column. The builder
stays and emits a definition; a reader turns annotations on a row schema into one. No `Context.Service` is needed,
since nothing waits on the world; none is built for storage either, because the definition decision says nothing is
stored in the experiment.

Four places where I disagree with the easy reading, argued below:

- "A cell and a format" is a run-time problem today (`table/Table.ts:57`, `:133`). In the schema it cannot be written:
  a column is drawn by its type, by a named cell or by a format, one tagged union (section 2).
- The decoded `TableDefinition` is not typed by its row, and the rule that checks it takes no `Row` either.
  `Metadata<Row>` is invariant in `Row` (`table/Metadata.ts:222`), so a contract over `Metadata<DynamicRow>` could not
  take Items' metadata without a cast. Row typing lives where it is true: the builder at compile time, the check over
  Row-free facts at run time (section 4).
- Derived values are computed in one place. The same picked derivations make the metadata's properties and each row's
  values, as `itemsDerived` does today for both (`DataTable.data.tsx:66`, `DataTable.atoms.ts:57`). The builder gains
  no `.derive` (section 3).
- A reader of stored definitions is not part of this design. The definition decision: "Nothing is stored in a database
  in the experiment"; it rejected "A schema, and stored tables now". What such a reader must do differently (decode
  column by column, leave out what no longer fits) is written down in section 6 with its three questions, so the day
  it is built starts from them.

## 1. What is data today and what is a function

The Items table is written in `DataTable.data.tsx` and spread over screen exports the binding collects
(`DerivedTables.bindings.tsx:58-90`); the Every type table in `EveryType.data.tsx`, `EveryType.atoms.ts` and the same
bindings file (`:130-167`). "Schema value" means a value of a schema the experiment or the port declares.

| Argument | Where | Type | Already a schema value? |
| --- | --- | --- | --- |
| Primary key, title, omitted fields | `DataTable.data.tsx:61-65` | `"id"`, `"name"`, `["stocking"]`, typed by row | Data, compile-checked |
| Value types the adapter matches | `DataTable.data.tsx:61` | `ValueTypes`: schemas with readings | No: code |
| Derived Active, Discontinued | `ItemsDerived.data.ts:26-36` | `Derived`: specs, two `get` functions, `reads` | Specs data; readers functions |
| The fifteen column names | `DataTable.data.tsx:100-116` | literal tuple | Data, compile-checked |
| Labels | `DataTable.data.tsx:117-159` | `string`, from `labels` | Plain strings |
| SKU's cell | `DataTable.data.tsx:118` | `Cell.Code`, a React component | Function |
| Category's cell and words | `DataTable.data.tsx:119-123` | two inline functions | Functions |
| Unit cost's parameters | `DataTable.data.tsx:90-92, 125` | `FormatParameters` | Yes |
| Qty on hand, Reorder point format | `DataTable.data.tsx:81-85, 126-127` | `ValueFormat` (CustomUnit on `uom`) | Yes |
| Active, Lot tracked words | `DataTable.data.tsx:95-96, 128-129` | `FormatParameters` with `FlagWords` | Yes |
| Tags, Dimensions, Vendors cells | `DataTable.data.tsx:130-158` | inline functions | Functions |
| Added's cell | `DataTable.data.tsx:159-167` | inline function reading `row.createdBy` | Function that reads the row |
| Opening layout | `DataTable.data.tsx:190-216` | `ColumnLayout[]` (width, steps aside, pin) | Yes |
| Room around the table | `DataTable.data.tsx:223` | a page measurement | Plain number; the page's |
| Quick filters | `DataTable.data.tsx:230` | `PropertyApiName[]` | Yes |
| Heading modes | `DataTable.data.tsx:238-254` | `Record<string, HeadingMode>` | Values a LiteralKit; keys unchecked |
| Opening order | `DataTable.data.tsx:262-264` | `PropertyOrdering[]` | Yes |
| Always shown | `DataTable.data.tsx:271` | `PropertyApiName[]` | Yes |
| Filter kinds | `DataTable.data.tsx:336-340` | `Record<string, ConditionKind>` | Values a LiteralKit; keys unchecked |
| Range filters | `DataTable.data.tsx:343` | `string[]` | Plain strings |
| Listed and bounded facets | `DataTable.data.tsx:346-354` | `PropertyApiName[]` | Yes |
| Where state is kept | `DataTable.atoms.ts:65` (Local), `web.main.tsx:21` (Address "") | `TableKeep` | Yes; set by the page |
| Row key and title readers | `DerivedTables.bindings.tsx:80-81` | functions | Functions repeating key and title |
| Empty-state words, noun | `DerivedTables.bindings.tsx:83-88` | strings | Plain strings |
| Every type: kit, key, title | `EveryType.data.tsx:127-131, 172-175` | three `ValueType.of`, key, title | Code and data |
| Every type: labels, parameters | `EveryType.data.tsx:183-243` | strings, `FormatParameters` | Labels plain; parameters yes |
| Every type: layout | `EveryType.data.tsx:252-260` | `ColumnLayout[]` | Yes |
| Every type: quick, range, listed, bounded | `EveryType.atoms.ts:56-74` | `PropertyApiName[]`, `string[]` | Mostly yes |
| Every type: heading modes | `DerivedTables.bindings.tsx:146-151` | from each column's data type | Function of data |
| Every type: Blanks column | `DerivedTables.bindings.tsx:116-123` | display-only column, a function | Function; not a property |

Counted as the decision counts them: five inline cell functions on Items (category, tags, dimensions, vendors, Added)
plus one component (SKU), one words lookup, two derived readers. Everything else is already a schema value, or a plain
string or name that becomes one inside a schema. The Blanks column is the Every type screen's own display column, not a
property; it stays the screen's (section 6).

Two facts in that table shape the schema. The "MenuEnd" heading is not a choice per column: Every type computes it as
`alignsRight(dataType) ? "MenuEnd" : "Menu"` (`DerivedTables.bindings.tsx:146-151`), and Items' three MenuEnd columns
(`DataTable.data.tsx:243-245`) are exactly its number columns (`alignsRight` is `isNumeric`,
`primitives/CellFormat.rules.ts:116`). The bounded facets are not a choice either: in both tables they are the range
filters on number columns (Items: range `quantityOnHand`, `unitCost`, `firstReceivedOn`, bounded the first two,
`DataTable.data.tsx:343-354`; Every type: range `integer`, `decimal`, `day`, bounded the first two,
`EveryType.atoms.ts:63-74`). Neither is stored (section 2).

## 2. The schemas

The design rests on the port's schemas `PropertyApiName` and `ObjectTypeApiName`
(`core/Identifier/Identifier.model.ts:28, 65`), `ValueFormat` (`core/ValueFormat/ValueFormat.model.ts:1512`),
`PropertyType` (`core/Property/Property.model.ts:224`), `PropertyOrdering` (`core/Ordering/Ordering.model.ts:66`),
`PropertyMetricKind` and `GroupByKind` (`core/Aggregation/Aggregation.model.ts:137, 173`), and on the experiment's
`FormatParameters` (`table/FormatChoice.ts:82`), `ColumnLayout` (`table/TableView.ts:206`), `TableKeep`
(`table/TableAddress.ts:31`), `FilterInput` (`table/Offers.ts:22`) and `ConditionKind` (`table/Condition.ts:78`).
Plain data is `S.Opaque` over an `S.Struct` (SF-9), as `ColumnLayout` is written. Every new field puts its key
annotation first in its pipe, before `S.OptionFromOptionalKey` or a default (SF-1: after them it is dropped from the
generated JSON Schema).

The tree:

```text
TableDefinition
  objectType           ObjectTypeApiName      "@inventory/catalog-contract/StoredItem"
  keep                 TableKeep              Address { prefix } | Local
  derived              DerivedProperty[]      { property, derivation (a registered name) }
  columns              ColumnDefinition[]+    each property once, in display order
    property           PropertyApiName
    label              Option<NonEmptyString> none: the field's own display name
    drawing            ColumnDrawing          ByType | Cell { name } | Format { rule: ValueFormat }
    parameters         FormatParameters       what the Format menu's parametric rules may use
    without            OfferRemovals          filters, metrics, groupings taken away
    opening            ColumnOpening          width, stepsAside, pin, plainHeading, filterKind, rangeFilter, listed
  opening              TableOpening           order, quickFacets, alwaysShown
```

### Names

```ts
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** The name a cell is registered under in a kit: "Code", "CommaList". */
export const CellName = S.NonEmptyString.check(S.isPattern(/^[A-Z][A-Za-z0-9]*$/)).pipe(
  S.brand("CellName"),
  $I.annotate("CellName", { description: "The name a cell is registered under in a kit." })
)
export type CellName = typeof CellName.Type
export declare namespace CellName {
  export type Encoded = string
}

/** The name a derivation is registered under: "ItemIsActive". */
export const DerivationName = S.NonEmptyString.check(S.isPattern(/^[A-Z][A-Za-z0-9]*$/)).pipe(
  S.brand("DerivationName"),
  $I.annotate("DerivationName", { description: "The name a derivation of a row is registered under." })
)
export type DerivationName = typeof DerivationName.Type
export declare namespace DerivationName {
  export type Encoded = string
}
```

PascalCase, so a name reads as a registry's member does (SF-12).

### A column's label

`label: Option<NonEmptyString>`. None means the field's own display name: today `resolveReader` takes the override's
label, else `definition.displayName`, else `defaultLabel(name)` (`table/Resolve.ts:417-419`), and the adapter makes
`displayName` from the field's `title` annotation passed through `defaultLabel` (`table/Metadata.ts:198`), so a title
"SKU" shows "Sku" and "UoM" shows "Uo m" (`table/Label.rules.ts:27-28`). Question 4 asks whether a written title should
show as written; the annotation reader of section 4 depends on the answer.

A one-case tagged union (`Written { text }`) would buy nothing now: nothing is stored, so when the brief's Words rabbit
hole (`explorations/data-table/BRIEF.md:173`) sends labels through locale catalogs, the label becomes a union whose
first member decodes a bare string as `Written` (`S.Union` with `S.decodeTo`), and no stored value needs a migration.
One function in `Resolve.ts` turns the column's label into the string `ResolvedColumn.label` holds, so that later
change touches one place.

### How a column is drawn

```ts
/** How a column draws its values: by the kit's match, by a registered cell, or by one format rule. Never two. */
export const ColumnDrawing = S.TaggedUnion({
  ByType: {},
  Cell: { name: CellName.pipe(S.annotateKey({ description: "The registered cell that draws the column." })) },
  Format: { rule: ValueFormat.pipe(S.annotateKey({ description: "The rule every value is printed by." })) }
}).pipe($I.annotate("ColumnDrawing", { description: "How a column draws its values." }))
export type ColumnDrawing = typeof ColumnDrawing.Type
export declare namespace ColumnDrawing {
  export type ByType = Extract<ColumnDrawing, { readonly _tag: "ByType" }>
  export namespace ByType {
    export interface Encoded {
      readonly _tag: "ByType"
    }
  }
  export type Cell = Extract<ColumnDrawing, { readonly _tag: "Cell" }>
  export namespace Cell {
    export interface Encoded {
      readonly _tag: "Cell"
      readonly name: string
    }
  }
  export type Format = Extract<ColumnDrawing, { readonly _tag: "Format" }>
  export namespace Format {
    export interface Encoded {
      readonly _tag: "Format"
      readonly rule: ValueFormat.Encoded
    }
  }
  export type Encoded = ByType.Encoded | Cell.Encoded | Format.Encoded
}
```

Today an override may give `cell` and `format` both and is told `CellAndFormat` at run time. As a tagged union the
pair cannot be written, in the builder or in JSON. SF-6 asks this of "a struct of independent optional fields standing
for one of these cases". `S.TaggedUnion` and its `cases`, `guards` and `match` were read at
`node_modules/effect/src/Schema.ts:6582-6601, 6632`.

### What a column removes and how it opens

```ts
export class OfferRemovals extends S.Opaque<OfferRemovals, { readonly brand: unique symbol }>()(
  S.Struct({
    filters: S.Array(FilterInput).pipe(
      S.annotateKey({ description: "Filter inputs the column does not offer." }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    metrics: S.Array(PropertyMetricKind).pipe(/* the same three steps */),
    groupings: S.Array(GroupByKind).pipe(/* the same three steps */)
  }).pipe($I.annotate("OfferRemovals", { description: "What a column takes away from what its type offers." }))
) {}

export class ColumnOpening extends S.Opaque<ColumnOpening, { readonly brand: unique symbol }>()(
  S.Struct({
    // width, stepsAside, pin: ColumnLayout's own fields, so their checks and words have one home.
    ...pipe(ColumnLayout.fields, Struct.omit(["property"])),
    plainHeading: S.Boolean.pipe(
      S.annotateKey({ description: "The heading offers Format and Group by only: no sort and no Hide." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    filterKind: ConditionKind.pipe(
      S.annotateKey({ description: "The filter's kind where it is not the column's own; none reads its type's." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    rangeFilter: S.Boolean.pipe(/* annotateKey "A slider or a calendar in the strip"; false both ways */),
    listed: S.Boolean.pipe(/* annotateKey "Its menus list its values with counts"; false both ways */)
  }).pipe($I.annotate("ColumnOpening", { description: "How a column is laid out and offered when the table opens." }))
) {}
```

`S.Opaque` returns its struct with the struct's own members (`Schema.ts:6699-6703`, `Omit<S, keyof Top>`), so
`ColumnLayout.fields` is there, and `Struct.omit` is read at `node_modules/effect/src/Struct.ts:380`. A later change to
`ColumnWidth` or the steps-aside bound is then made once. `ColumnLayout` writes its key annotations after
`S.OptionFromOptionalKey` (`table/TableView.ts:209-216`), against SF-1; step 1 moves them first, which changes no
decoded value. `ColumnLayout` stays, computed from a definition (`layoutOf`), so `initialView`
(`DataTableView.atoms.ts:31`) is untouched. Read, not compiled.

Three of today's per-column settings are not stored, each because the code already derives it:

- The heading's place at the end. `MenuEnd` is `alignsRight(dataType)` in both tables (section 1); the screen puts the
  menu at the end where its column aligns right. Storing it per column would make Every type's number headings start
  with "Menu" unless each column wrote "MenuEnd". The real choice per column is the plain heading, which is what the
  screen reads (`plain={HeadingMode.is.Label(kind)}`, `DataTable.screen.tsx:522-582`, and
  `primitives/HeadingMenu.rules.ts:84-87`), so the field is `plainHeading`.
- Bounded. A column's bounds are requested where it has a range filter on a number column: exactly today's two lists in
  both tables (section 1, and `DataTable.atoms.ts:120`, `EveryType.atoms.ts:123`). Two independent fields could say "a
  slider with no bounds" or "bounds with no slider", combinations nothing reads (SF-6).
- A quick facet's value list. A quick facet is listed already: the toolbar requests values for
  `A.union(itemsQuickFacets, itemsListedFacets)` (`DataTable.atoms.ts:119`), so a quick facet needs no `listed`.

Whether these per-column settings belong in the definition at all is question 1; the design holds under "yes".

### A column, a derived property, the opening, the table

```ts
export class ColumnDefinition extends S.Opaque<ColumnDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The property the column shows." })),
    label: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The column's heading; none says the field's own display name." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    drawing: ColumnDrawing.pipe(
      S.annotateKey({ description: "How the column draws its values; by its type when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(ColumnDrawing.cases.ByType.make({}))),
      S.withConstructorDefault(Effect.succeed(ColumnDrawing.cases.ByType.make({})))
    ),
    parameters: FormatParameters.pipe(/* annotateKey; FormatParameters.make({}) both ways */),
    without: OfferRemovals.pipe(/* annotateKey; OfferRemovals.make({}) both ways */),
    opening: ColumnOpening.pipe(/* annotateKey; ColumnOpening.make({}) both ways */)
  }).pipe($I.annotate("ColumnDefinition", { description: "One column of a table's definition." }))
) {}

export class DerivedProperty extends S.Opaque<DerivedProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The name the derived value is a property under." })),
    derivation: DerivationName.pipe(S.annotateKey({ description: "The registered derivation that computes it." }))
  }).pipe($I.annotate("DerivedProperty", { description: "A property a table adds, computed from the row." }))
) {}

export class TableOpening extends S.Opaque<TableOpening, { readonly brand: unique symbol }>()(
  S.Struct({
    order: S.Array(PropertyOrdering).pipe(/* annotateKey; [] both ways */),
    quickFacets: S.Array(PropertyApiName).pipe(/* annotateKey; [] both ways */),
    alwaysShown: S.Array(PropertyApiName).pipe(/* annotateKey; [] both ways */)
  }).pipe($I.annotate("TableOpening", { description: "How a table opens: its order, its quick filters." }))
) {}

export class TableDefinition extends S.Opaque<TableDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    objectType: ObjectTypeApiName.pipe(S.annotateKey({ description: "The row the definition is for." })),
    keep: TableKeep.pipe(/* annotateKey; Local both ways */),
    derived: S.Array(DerivedProperty).pipe(/* annotateKey; [] both ways */),
    columns: S.NonEmptyArray(ColumnDefinition).pipe(
      S.annotateKey({ description: "The columns in display order, each property once." })
    ),
    opening: TableOpening.pipe(/* annotateKey; TableOpening.make({}) both ways */)
  }).pipe(
    S.check(eachColumnOnce, eachDerivedOnce, openingNamesColumns, stepsAsideOnce),
    $I.annotate("TableDefinition", { description: "A table's definition: what it shows and how it opens." })
  )
) {}
```

The four checks are the `S.makeFilter` pattern of `table/TableView.ts:128-136`, applied with `S.check`
(`Schema.ts:5254`). They read the definition alone, so they belong where the data comes in (SF-10): each column's
property once; each derived property once; every name in `opening` (order, quick facets, always shown) a column; no
two columns at one place in the steps-aside queue. The identifier is annotated after the check, on purpose:
`SchemaAST.annotate` puts annotations on the last check when there is one (`node_modules/effect/src/SchemaAST.ts:4397-
4402`), and `S.resolveAnnotations` reads them from there (`node_modules/effect/src/internal/schema/annotations.ts:6-8`).

Each class writes its `Encoded` out (SF-9). `TableDefinition.Encoded`:

```ts
export declare namespace TableDefinition {
  export interface Encoded {
    readonly objectType: string
    readonly keep?: TableKeep.Encoded
    readonly derived?: ReadonlyArray<DerivedProperty.Encoded>
    readonly columns: A.NonEmptyReadonlyArray<ColumnDefinition.Encoded>
    readonly opening?: TableOpening.Encoded
  }
}
```

Choices inside the schema, and what each alternative costs:

- No `primaryKey` and `titleProperty`. The key-and-title decision: "they are said once for a row's schema, not once
  for each table". The key and title are read from the metadata the definition is checked against, which has them from
  the derive options (`DataTable.data.tsx:61-65`). A definition names its row by `objectType` alone, and a definition
  for another row is refused `ForAnotherRow`. Copying them would add two refusals that guard only the copy.
- No `version`. Nothing is stored, so no value needs telling apart. The day a second shape exists, the schema becomes a
  union of the two shapes, the old one told apart by its form and decoded into the new with `S.decodeTo`. A `version`
  with a decoding default would be a default on provenance, which SF-5 forbids.
- `keep` defaults to `Local`, the one keep two tables on a page cannot collide over; the definition decision puts
  "where the table's state is kept" in the definition, so Items' definition says `Address` with the empty prefix, as
  Items behaves today (`web.main.tsx:20-21`). The page's `itemsKeep` atom is initialised from the definition and is
  never set beside it; a test sets `Local` through its registry's initial values, as the page sets `Address` today.
- A derived property is its name and its derivation's name. Its data type and presence are the registration's: the
  registry is needed to compute the value anyway, so repeating them adds a refusal that guards only the copy.
- No `words` on a column. A registered cell carries its own words (section 3).
- A finding in passing: `FormatParameters.patterns` has a constructor default and no decoding default
  (`table/FormatChoice.ts:112-115`), so its written-out `Encoded` requires it (`:144`) and every parameters object in
  JSON must write `"patterns": []`. It is not a present defect (nothing decodes `FormatParameters` today). Step 1 adds
  `S.withDecodingDefaultTypeKey(Effect.succeed([]))` and changes the written-out `Encoded` to
  `readonly patterns?: ReadonlyArray<string>`, or the generated drift test fails (SF-9). The same step moves its key
  annotations first (SF-1).

Encoding writes every defaulted key back: `withDecodingDefaultTypeKey`'s default encoding strategy is "passthrough"
(`Schema.ts:6115-6116`). The round trip that holds is decode after encode, on the decoded side.

### The Items definition

Written with the builder over the data Items reads today, so labels, widths and quick filters keep one home
(`packages/catalog/web/src/Items/ItemColumnLayout.data.ts:13-55`) and the two tables cannot drift apart. Under the
recommended answers to questions 1 to 3.

```ts
// widthOf and widenedForTheArrow stay as DataTable.data.tsx:180-182 has them.
const laidOut = (id: ColumnId) => ({ width: O.some(widthOf(id)), stepsAside: widths[id][1] })

export const itemsTable = Result.map(itemsMetadata, (metadata) =>
  DataTable.of(metadata, experimentKit)
    .columns("name", "sku", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive",
      "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "createdAt")
    .keep(TableKeep.cases.Address.make({ prefix: "" }))
    .column("name", { label: labels.name, opening: laidOut("name") })
    .column("sku", { label: labels.sku, cell: "Code", opening: laidOut("sku") })
    .column("category", { label: labels.category, opening: { ...laidOut("category"), listed: true } })
    .column("uom", { label: labels.uom, opening: { ...laidOut("uom"), filterKind: O.some("Select"), listed: true } })
    .column("unitCost", { label: labels.unitCost, formats: inDollars,
      opening: { ...laidOut("unitCost"), rangeFilter: true } })
    .column("quantityOnHand", { label: labels.quantityOnHand, format: inUom, formats: inItsUnit,
      opening: { ...laidOut("quantityOnHand"), rangeFilter: true } })
    .column("reorderPoint", { label: labels.reorderPoint, format: inUom, formats: inItsUnit,
      opening: laidOut("reorderPoint") })
    .column("isActive", { label: labels.isActive, formats: inWords("Active", "Inactive"),
      opening: { ...laidOut("isActive"), plainHeading: true, filterKind: O.some("Select"), listed: true } })
    // lotTracked as isActive; tags: cell "CommaList", plain, listed; firstReceivedOn: rangeFilter;
    // discontinuedOn, dimensions: plain; vendors: cell "VendorNames", plain; createdAt: cell "AddedBy".
    .opening({ order: itemsDefaultOrder, quickFacets: quickFilters, alwaysShown: ["name"] })
)
// itemsTable.definition: the TableDefinition below, checked (section 4).
```

What `TableDefinition` encodes that value to, shortened to the keys that differ from their defaults (the encoder
writes every defaulted key too):

```json
{
  "objectType": "@inventory/catalog-contract/StoredItem",
  "keep": { "_tag": "Address", "prefix": "" },
  "derived": [
    { "property": "isActive", "derivation": "ItemIsActive" },
    { "property": "discontinuedOn", "derivation": "ItemDiscontinuedOn" }
  ],
  "columns": [
    { "property": "name", "label": "Name", "opening": { "width": 200 } },
    { "property": "sku", "label": "SKU", "drawing": { "_tag": "Cell", "name": "Code" }, "opening": { "width": 104 } },
    { "property": "category", "label": "Category", "opening": { "width": 136, "listed": true } },
    { "property": "uom", "label": "UoM", "opening": { "width": 84, "filterKind": "Select", "listed": true } },
    { "property": "unitCost", "label": "Unit cost",
      "parameters": { "currency": { "type": "Constant", "value": "USD" } },
      "opening": { "width": 104, "rangeFilter": true } },
    { "property": "quantityOnHand", "label": "Qty on hand",
      "drawing": { "_tag": "Format", "rule": { "type": "Number", "format": { "type": "CustomUnit",
        "baseFormatOptions": { "maximumFractionDigits": 20 },
        "unit": { "type": "PropertyType", "propertyApiName": "uom" } } } },
      "parameters": { "unit": { "type": "PropertyType", "propertyApiName": "uom" } },
      "opening": { "width": 136, "rangeFilter": true } },
    { "property": "reorderPoint", "label": "Reorder point",
      "drawing": { "_tag": "Format", "rule": "(as quantityOnHand)" },
      "parameters": { "unit": { "type": "PropertyType", "propertyApiName": "uom" } },
      "opening": { "width": 116, "stepsAside": 7 } },
    { "property": "isActive", "label": "Active",
      "parameters": { "flagWords": { "valueIfTrue": "Active", "valueIfFalse": "Inactive" } },
      "opening": { "width": 98, "stepsAside": 8, "plainHeading": true, "filterKind": "Select", "listed": true } },
    { "property": "lotTracked", "label": "Lot tracked",
      "parameters": { "flagWords": { "valueIfTrue": "Lot tracked", "valueIfFalse": "Not tracked" } },
      "opening": { "width": 122, "stepsAside": 5, "plainHeading": true, "filterKind": "Select", "listed": true } },
    { "property": "tags", "label": "Tags", "drawing": { "_tag": "Cell", "name": "CommaList" },
      "opening": { "width": 150, "stepsAside": 3, "plainHeading": true, "listed": true } },
    { "property": "firstReceivedOn", "label": "First received",
      "opening": { "width": 124, "stepsAside": 6, "rangeFilter": true } },
    { "property": "discontinuedOn", "label": "Discontinued",
      "opening": { "width": 124, "stepsAside": 4, "plainHeading": true } },
    { "property": "dimensions", "label": "Dimensions",
      "opening": { "width": 176, "stepsAside": 2, "plainHeading": true } },
    { "property": "vendors", "label": "Vendors", "drawing": { "_tag": "Cell", "name": "VendorNames" },
      "opening": { "width": 232, "stepsAside": 9, "plainHeading": true } },
    { "property": "createdAt", "label": "Added", "drawing": { "_tag": "Cell", "name": "AddedBy" },
      "opening": { "width": 180, "stepsAside": 1 } }
  ],
  "opening": {
    "order": [{ "property": "sku", "direction": "Asc" }],
    "quickFacets": ["category", "uom"],
    "alwaysShown": ["name"]
  }
}
```

Read from: widths and steps aside `ItemColumnLayout.data.ts:13-29` plus the arrow's 22 pixels on Active and Lot tracked
(`DataTable.data.tsx:176-182`); labels `ItemColumnLayout.data.ts:39-55`; plain headings, filter kinds, range filters
and listed facets `DataTable.data.tsx:238-354`; the encoded rule from `core/ValueFormat/ValueFormat.model.ts:761-800,
1300-1330` and `table/FormatChoice.rules.ts:61`. `reorderPoint`'s rule is abbreviated; it is `quantityOnHand`'s.
With step 1's `patterns` default no parameters object writes `"patterns": []`.

## 3. The registries

Two registries, plain values passed in, as the three-levels decision asks of a kit ("Nothing is registered
globally"): cells in the kit, derivations beside it.

### Which inline cells become names

Under the recommended answer to question 3 (Category and Dimensions said once by the catalog):

| Column | Today | Proposed | Level |
| --- | --- | --- | --- |
| SKU | `Cell.Code` (`DataTable.data.tsx:118`) | named cell `Code`, registered for `S.String` | property (by name) |
| Category | inline cell and words (`:119-123`) | catalog kit entry for `Category`: cell and words | value type |
| Tags | inline comma line (`:130-138`) | named cell `CommaList`, for `S.Array(S.String)` | property (by name) |
| Dimensions | inline over `dimensionsText` (`:141-144`) | catalog kit entry for `Dimensions`: cell | value type |
| Vendors | inline over `vendorsText` (`:145-158`) | named cell `VendorNames`, for `S.Array(Vendor)` | property (by name) |
| Added | inline, reads `row.createdBy` (`:159-167`) | named cell `AddedBy`, reading `createdBy` (question 2) | property (by name) |

Under the other answer to question 3, Category and Dimensions are named cells `CategoryWords` and `DimensionsText`,
and nothing outside Items changes.

What the value-type answer costs, which the first version of this report left out. `Entry.words` exists for the floor
(`table/Kit.ts:69`), and `Kit.valueType` builds a `ValueEntry` that drops it (`:297-326`); `resolveReader` takes words
only from the override, else the floor (`table/Resolve.ts:307-315`). Once Category's override goes, Category has no
words: `codeWordsOf` (`table/Order.rules.ts:199-205`) would sort by the stored code, against "a code sorts by the
words shown"; search would read "RawMaterials" rather than "raw-materials", against "search reads the text columns as
shown" (`table/Search.rules.ts:123-136`); facet lists, chips and group headings would show codes. So step 2 changes
two files: `ValueEntry` gains `words: O.Option<(value: unknown) => O.Option<string>>`, guarded by the entry's own
`is`, and in `Resolve.ts:307-315` words become the named cell's, else the value type's, else the floor's. A Category
group heading is then drawn through `drawValue`'s own cell path (`Resolve.ts:398-411`) rather than as words alone,
which the Derived tab shows; step 5 looks at it. `dimensionsText` lives in catalog-web's `ItemText.rules`; the
experiment's kit may import it, and at graduation it moves to a package the catalog's kit may import.

Vendors stays a named cell under either answer: its property is a list whose element is the value type, and a
value-type entry is matched on the property's own value type (`table/Resolve.ts:268`), not an element's. A named cell
counts as a property-level cell for `nestedNotDrawn` (`Resolve.ts:282`), so Vendors gains no `NestedNotDrawn`.

### A named cell keeps its value's type, and proves it at the draw

```ts
/** A cell registered under a name: the schema of the value it draws, its guard, the cell, and its words. */
export interface NamedCell<A> {
  readonly schema: S.Codec<A, unknown>                   // Schema.ts:1082
  readonly isValue: (u: unknown) => u is A               // S.is(schema), built once
  readonly cell: Component<CellProps<A>>
  readonly words: O.Option<(value: A) => string>
}

export const NamedCell = {
  of: <A>(schema: S.Codec<A, unknown>, cell: Component<CellProps<A>>, words?: (value: A) => string): NamedCell<A> =>
    ({ schema, isValue: S.is(schema), cell, words: O.fromUndefinedOr(words) })
}
```

`S.is` is read at `Schema.ts:1461`. `of` computes no property type: the kit does not exist yet when it runs.
`Kit.withCells` classifies each schema against the kit's own `valueTypes` with `classify`
(`table/Classify.rules.ts:207-210`), which returns a `Result`. A refusal is kept as the kit problem `CellShapeRefused {
cell, fields }`; a success gives the registration's `Classified` (`dataType`, `valueType`, `Classify.rules.ts:39-45`).

The kit holds its cells twice, once for each checker:

```ts
export class Kit<Cells extends { readonly [name: string]: unknown } = {}> {
  // as today, plus:
  /** The run time: each registration closed behind its guard, as a ValueEntry is (Kit.ts:185-219). */
  readonly cells: HashMap.HashMap<CellName, CellEntry>
  /** The compile time: name -> the value its cell draws. Type only, as an Effect schema's "Type" (Schema.ts:198). */
  declare readonly "~cells": Cells
}

type CellValue<X> = X extends NamedCell<infer A> ? A : never
type CellValues<Added> = { readonly [N in keyof Added]: CellValue<Added[N]> }
// NamedCell is invariant, so no NamedCell<T> is a top type: each entry is held to its own inferred value instead.
type NamedCells<Added> = { readonly [N in keyof Added]: NamedCell<CellValue<Added[N]>> }

Kit.withCells: {
  <const Added extends NamedCells<Added>>(added: Added): <Cells>(kit: Kit<Cells>) => Kit<Cells & CellValues<Added>>
  <Cells, const Added extends NamedCells<Added>>(kit: Kit<Cells>, added: Added): Kit<Cells & CellValues<Added>>
} // dual(2)

export const experimentKit = Kit.withCells(catalogKit, {
  Code: NamedCell.of(S.String, Cell.Code),
  CommaList: NamedCell.of(S.Array(S.String), CommaListCell),
  VendorNames: NamedCell.of(S.Array(Vendor), VendorNamesCell)
})
```

Why a type-only member and a map, not one record `{ [N in keyof Cells]: NamedCell<Cells[N]> }`: `NamedCell<A>` is
invariant in `A` (a guard is covariant, a cell's props contravariant), so such a record could make
`Kit<{ Code: string }>` unassignable to the plain `Kit` that `Table`, `Resolve` and every consumer hold today.
`"~cells"` is covariant, so a kit with cells is still a `Kit`, and `Table.of(metadata, kit)` infers `Cells` from it.
Read, not compiled: TypeScript's variance measurement was reasoned about, not run. `CellEntry` holds the registration's
`Classified` and `draw: (value: unknown, property: PropertyDescription) => Drawn`, built in `withCells` from the
`NamedCell<A>` while `A` is in scope: `isValue(value) && isValueOf(property.definition.dataType)(value)` gives
`Drawn.Shown`, anything else `Drawn.Mismatch`. That is `Kit.valueType`'s own draw (`Kit.ts:313-318`): no cast, and a
value reaches the cell only after both its column's property-type guard and the registration's own schema accepted it.

What is checked where:

| Mistake | Compile time (the builder) | Run time (the check, the draw) |
| --- | --- | --- |
| A name the kit has not registered | `cell: "Cod"` is not in `keyof Cells` | `CellNotRegistered { column, cell }` |
| `CommaList` on Vendors | `ReadonlyArray<Vendor>` is not `ReadonlyArray<string>` | `CellForAnotherType`, element types named |
| `Code` on Qty on hand | `number` is not `string` | `CellForAnotherType` |
| A cell for `Sku` (a pattern) on plain text | `string` is not `Sku` | the check passes (both String); `isValue` refuses each value that is no Sku: `Mismatch` |
| A cell and a format both | the option is `Cell` or `Format` | cannot be written |
| A schema the classifier refuses | none | kit problem `CellShapeRefused`; the kit test holds it empty |
| Two registrations under one name | an intersection a test proves unused | kit problem `CellNamedTwice`; the first stays, as `ValueTypes.add` does |

The compile-time rule is one conditional type, offering a name only where the column's present value fits:

```ts
type CellFor<Cells, V> = { [N in keyof Cells & string]: [V] extends [Cells[N]] ? N : never }[keyof Cells & string]
```

`CellFor` is the compile-time side; `isValue` is what makes the run-time side sound. The check compares property
types (`CellForAnotherType` carries both whole `PropertyType` values, so a list of text against a list of vendors says
which element differs); a branded or checked value type shares its property type with plain text, so only the draw's
`isValue` can refuse a value the cell's type does not hold, and it does, as a `Mismatch` shown in the cell.

An unknown name is refused, never drawn by the floor instead: the refuse-naming-the-field decision says "nothing is
ever shown as a guess".

### A named derivation, picked once for the metadata and the rows

```ts
export interface Derivation<Source, T extends SharedValueKind, P extends Presence> {
  readonly source: S.Codec<Source, unknown>          // the row schema it reads; its identifier names that row
  readonly spec: { readonly dataType: T; readonly presence: P }
  readonly reads: ReadonlyArray<Extract<keyof Source, string>>
  readonly get: (row: Source) => RowOf<{ readonly v: { readonly dataType: T; readonly presence: P } }>["v"]
}

export const itemsDerivations = Derivations.make({
  ItemIsActive: Derivation.of(StoredItem, { dataType: "Boolean", presence: "Required" }, ["stocking"],
    (item) => isActive(item.stocking)),
  ItemDiscontinuedOn: Derivation.of(StoredItem, { dataType: "Date", presence: "Optional" }, ["stocking"],
    (item) => O.flatMap(discontinuedOn(item.stocking), catalogDayOf))
})

// Typed by the names: the same Derived value today's Derived.of gives, plus the entries as data.
export const itemsDerived = Derivations.pick(itemsDerivations, {
  isActive: "ItemIsActive",
  discontinuedOn: "ItemDiscontinuedOn"
})
// itemsDerived.properties, .reads, .row as today (table/Derived.ts:33-39); .entries: ReadonlyArray<DerivedProperty>
```

`Derived.of` (`table/Derived.ts:47-62`) split by name. The source is now said by a schema, which a later run-time pick
needs (section 6). `Derivations.pick` is a dual of two values; its result's `row` keeps today's constraint
`<Row extends Source>(source: Row)` (`Derived.ts:38`), so it applies to the stored row before `stocking` is omitted, and
`Metadata.withDerived` keeps `Row` and `Source` as independent type parameters (`table/Metadata.ts:345`), for the same
reason: Items' `Row` omits `stocking` and the derivations' `Source` needs it.

One place. `Metadata.withDerived(metadata, itemsDerived)` adds the properties, as today, and records
`itemsDerived.entries` as `metadata.derived: ReadonlyArray<DerivedProperty>` (empty from `fromSchema` and
`fromQuery`). `itemsDerived.row` computes the values where rows are held, as today: `DataTable.atoms.ts:57`,
`DataTable.test.ts:215, 264, 308`, `DataTable.oracle.test.ts:180` and `reference/TodaysColumns.test.tsx:47` keep
calling it unchanged. The builder has no `.derive`; its `.definition` reads the derived list back from
`metadata.derived`. A definition whose `derived` differs from what the metadata applied is refused `DerivedDiffers`,
so a definition can never name a derived property the rows were not given. `ItemRow`
(`source/ItemsSource.service.ts:16`) keeps its type by reading `itemsDerived.properties`, as now.

When Items moves to the alchemy domain, its view's row carries `isActive` and `discontinuedOn` as fields, as the
derived-value decision says; the Items definition's `derived` is then empty and the two registrations go.

## 4. The contracts

All are pure and total: they return a `Result`, never an `Effect`, since nothing they do waits, fails by the world or
needs a service. Read: `Result.succeed`, `Result.fail`, `Result.map` (`node_modules/effect/src/Result.ts:288, 316,
1107`); `S.decodeUnknownResult(schema, options)` returning `Result<Type, SchemaError>` (`Schema.ts:1736-1740`);
`SchemaAST.ParseOptions` `errors` and `onExcessProperty` (`SchemaAST.ts:519, 539`).

Every problem is collected, never the first only. `Result.all` stops at the first failure ("Short-circuits on the
first Failure encountered", `Result.ts:2735`, the loop at `:2770-2776`), so it is not used here. Each column's check
returns `ReadonlyArray<DefinitionProblem>`; they are joined with `A.flatMap` (`node_modules/effect/src/Array.ts:8002`),
and the result is `Result.fail` when the list is non-empty (`A.isReadonlyArrayNonEmpty`, `Array.ts:1786`). Where a
part returns a `Result`, `A.getFailures` and `A.getSuccesses` (`Array.ts:8195, 8232`) collect them, as the facet rule
already does (`table/Facet.rules.ts:136-138`).

### Every problem, as data

A schema union, not a `Data.TaggedEnum`: it is shown to a person and may be kept beside what it refused (SF-6).

```ts
export const OpeningPart = LiteralKit(["Order", "QuickFilter", "AlwaysShown"]).pipe(
  $I.annotate("OpeningPart", { description: "The part of a table's opening that names a column." })
)
export type OpeningPart = typeof OpeningPart.Type
export declare namespace OpeningPart {
  export type Encoded = typeof OpeningPart.Encoded
}

export const DefinitionProblem = S.TaggedUnion({
  NotADefinition: { issue: S.String },                                       // every decode issue, errors "all"
  ForAnotherRow: { objectType: ObjectTypeApiName, row: ObjectTypeApiName },
  ColumnNotInRow: { column: PropertyApiName },                               // a field the row does not have
  DerivedDiffers: { property: PropertyApiName, said: S.Option(DerivationName), applied: S.Option(DerivationName) },
  FormatRefused: { column: PropertyApiName, violation: FormatViolation },    // type not admitted, sibling missing
  ParameterRefused: { column: PropertyApiName, violation: FormatViolation }, //   or not text: the port's cases
  CellNotRegistered: { column: PropertyApiName, cell: CellName },
  CellForAnotherType: { column: PropertyApiName, cell: CellName, registered: PropertyType, property: PropertyType },
  CellReadsMissing: { column: PropertyApiName, cell: CellName, field: PropertyApiName }, // question 2
  FilterKindNotFor: { column: PropertyApiName, kind: ConditionKind, dataType: PropertyTypeKind },
  RangeFilterNotFor: { column: PropertyApiName, dataType: PropertyTypeKind },
  ListedNotFor: { column: PropertyApiName, dataType: PropertyTypeKind },
  OrderUnsortable: { column: PropertyApiName },
  RemovalNotOffered: { column: PropertyApiName, offer: S.String }
}).pipe($I.annotate("DefinitionProblem", { description: "One way a table's definition disagrees with its row." }))
export type DefinitionProblem = typeof DefinitionProblem.Type
export declare namespace DefinitionProblem {
  export type ForAnotherRow = Extract<DefinitionProblem, { readonly _tag: "ForAnotherRow" }>
  export namespace ForAnotherRow {
    export interface Encoded {
      readonly _tag: "ForAnotherRow"
      readonly objectType: string
      readonly row: string
    }
  }
  // ...each case likewise, as ColumnDrawing's namespace is written (SF-9, R4)
  export type Encoded = ForAnotherRow.Encoded /* | each case's Encoded */
}

/** What does not refuse: the column is made and the thing is said. */
export const DefinitionNote = S.TaggedUnion({
  NameIsAKey: { column: PropertyApiName }                                    // "sort", "group": the address's own
}).pipe($I.annotate("DefinitionNote", { description: "Something a definition does that is said, not refused." }))
```

What each case reads, so none invents a rule:

| Case | Reads |
| --- | --- |
| `FormatRefused` | `checkFormat` as `table/Table.ts:124-150` applies it; `FormatViolation` names both fields of a sibling (`core/ValueFormat/ValueFormat.policy.ts:248-301`) |
| `ParameterRefused` | the same `checkFormat` (`ValueFormat.policy.ts:416`) on each parameter naming a sibling; today such a parameter is silently not offered (`table/Table.ts:104-119`) |
| `FilterKindNotFor` | admitted: the column's own kind (`conditionKindOf`, `DataTableMenus.component.tsx:81`), or `Select` where its filters include `Facet` (String and Boolean do, `table/Offers.ts:91-92`) |
| `RangeFilterNotFor` | admitted on a number or a `Date` column, the two the strip draws (a slider or a calendar, `DataTable.data.tsx:342`) |
| `ListedNotFor` | refused on a group of fields (`Struct`); a list lists its elements (`table/Facet.rules.ts:161`). Read, not run: step 4 confirms against `facetValues` that nothing else is refused |
| `OrderUnsortable` | the column's `sortable` (`table/Resolve.ts:201`), the ordering policy's verdict; a list does not sort (decision a-list-column-does-not-sort) |
| `RemovalNotOffered` | the column's resolved `filters`, `metrics`, `groupings` before removal (`Resolve.ts:192-194, 225-228`) |
| `NameIsAKey` | today's `TableProblem.NameIsAKey`, which makes the column and says the name (`table/Table.ts:58-62, 198`) |

Not a problem: a plain heading may be off on a column that does not sort. Every type's Tags and Size headings are menus
today (`DerivedTables.bindings.tsx:146-151`) and offer Hide, Format and Group by with no sort
(`canSort={column.sortable}`, `DataTable.screen.tsx`); refusing them would change the Every type tab.

### The check

```ts
/** What the check reads of a row's metadata: no Row, so any Metadata<Row> is one. */
export interface RowFacts {
  readonly objectType: ObjectType                        // key, title, every property, the derived ones included
  readonly derived: ReadonlyArray<DerivedProperty>       // what the rows were given (section 3)
}

export interface Checked {
  readonly definition: TableDefinition
  readonly notes: ReadonlyArray<DefinitionNote>
}

/** The definition held against a row and a kit: the definition and its notes, or every problem. */
type CheckResult = Result.Result<Checked, A.NonEmptyReadonlyArray<DefinitionProblem>>

export const checkDefinition: {
  (row: RowFacts, kit: Kit): (definition: TableDefinition) => CheckResult
  (definition: TableDefinition, row: RowFacts, kit: Kit): CheckResult
} // dual(3)

/** JSON in: decoded with every issue and no unknown key, then checked. */
export const decodeDefinition: {
  (row: RowFacts, kit: Kit): (input: unknown) => CheckResult
  (input: unknown, row: RowFacts, kit: Kit): CheckResult
} // dual(3); S.decodeUnknownResult(TableDefinition, { errors: "all", onExcessProperty: "error" })

/** The one generic step: a checked definition's table over a known row. */
Table.fromDefinition: {
  (kit: Kit, checked: Checked): <Row>(metadata: Metadata<Row>) => Table<Row, ReadonlyArray<ColumnName<Row>>>
  <Row>(metadata: Metadata<Row>, kit: Kit, checked: Checked): Table<Row, ReadonlyArray<ColumnName<Row>>>
} // dual(3)
```

`Metadata<Row>` holds `objectType: ObjectType` and will hold `derived`, both covariant reads, so it is a `RowFacts`
whatever its `Row`: `checkDefinition(metadata, kit)` needs no cast for Items' `Metadata<Without<StoredItem,
"stocking"> & ...>`. `checkDefinition` reads `kit` only through `kit.cells` and the resolved offers, so it is not
generic in `Cells`.

`decodeDefinition` decodes with `onExcessProperty: "error"`, so a misspelt `"widht": 200` or a key this code does not
know is a `NotADefinition`, never stripped in silence (the default is "ignore", `SchemaAST.ts:490, 539`), and with
`errors: "all"`, so `issue` (the `SchemaError`'s message) names every bad part, not the first (the default is "first",
`SchemaAST.ts:488, 519`). Decoding is all or nothing here, which is right while every definition is written in code
and must have no problem at all; a stored definition would need a different reader (section 6).

The flow, each arrow a place where every problem of that stage is collected:

```text
unknown --decodeUnknownResult(TableDefinition, all, excess error)--> TableDefinition    NotADefinition
   (the schema's own checks: each column once, each derived once,                        (in the issue)
    opening names are columns, one column per steps-aside place)
   | objectType against row.objectType.apiName                                        ForAnotherRow
   | derived against row.derived                                                       DerivedDiffers
   | each column, collected with A.flatMap:
   |   a property of the row                                                           ColumnNotInRow
   |   its drawing: Cell registered, fitting, its read fields present; Format admitted Cell*, FormatRefused
   |   its parameters: each named sibling present and text                             ParameterRefused
   |   its opening: filter kind, range filter, listed admitted                         FilterKindNotFor, ...
   |   its removals offered                                                            RemovalNotOffered
   | the opening's order: each column sortable                                         OrderUnsortable
   | a column named as an address key                                                  NameIsAKey (a note)
   v
Checked --Table.fromDefinition(metadata, kit, checked)--> Table<Row, ...>
```

A row the adapter refuses never reaches the check: `Metadata.fromQuery` (`table/Metadata.ts:289-301`) returns its
`UntypedField` list instead. `Table.fromDefinition` resolves the checked names against `metadata.ordered`; the names
were held to `Row`'s at run time, the only place they can be for a value read from JSON.

### The builder emits a definition

```ts
Table.of(metadata, kit)                                     // Kit<Cells>: the names are in the type
  .columns("name", "sku", /* ... */, "createdAt")           // Once<Names>, as today (table/Table.ts:38-40)
  .keep(TableKeep.cases.Address.make({ prefix: "" }))       // optional; Local otherwise
  .column("sku", { label: "SKU", cell: "Code" })            // cell: CellFor<Cells, Present<Row["sku"]>>
  .column("quantityOnHand", { format: inUom, formats: inItsUnit, opening: { rangeFilter: true } })
  .opening({ order: [/* PropertyOrdering */], quickFacets: ["category", "uom"], alwaysShown: ["name"] })
// table.definition: Result<Checked, NonEmptyReadonlyArray<DefinitionProblem>>, the derived list read from metadata
```

`.definition` is a `Result`: the builder's value is proved on the decoded side with
`S.decodeUnknownResult(S.toType(TableDefinition))` (`S.toType`, `Schema.ts:2565-2587`), so the schema's four checks
run, and then held by `checkDefinition`. It never calls the throwing `make` (`Schema.ts:229-239`). A test holds every
table's definition to success, as every table's `problems` is held empty today (`table/Table.ts:43-46`).

What the builder keeps checking at compile time: the attacks in `table/Table.types.ts:288-303` (a name the row lacks, a name twice, no names, names spread from a list whose length is
unknown, a table of some columns standing for another) and a derived name that is a field
(`table/Metadata.ts:345-351`). New: a cell name registered for the column's value (`CellFor`); a cell and a format
both (the option is `{ cell: N; format?: never } | { format: ValueFormat; cell?: never }`); an opening naming a
column the table does not show (`quickFacets: ReadonlyArray<Names[number]>`). Gone: the attacks on inline override
cells (`a3`, `t8`, `v2`, `optionalAsPresent`, `table/Table.types.ts:119-124, 151-153, 305-309`), since a cell is a
name; their concern moves to `CellFor` and `isValue`. The builder takes a cell by its registered name only, as the
definition decision answers ("A cell is referred to by a name registered in the kit ... The builder stays as the
typed way to write a definition"); a one-off cell is one line in the kit. A format's data type stays a run-time check,
as today (`table/Table.ts:124-150`), since `ValueFormat` is one type for every data type.

### Annotations: `definitionFromAnnotations(row, keep)`

The augmentation types each key only where it is read. `annotateKey` takes `Annotations.Key<T>` (`Schema.ts:752`);
`annotate` and `$I.annotate` take `Annotations.Declaration`, which extends `Bottom<T, TypeParameters>`
(`Schema.ts:19147, 19162, 19232`). Adding the keys to the base `Annotations` interface (`Schema.ts:19096`), as
`packages/foundation/modeling/vocabulary/src/Pointer.ts:179-188` does for its own marks, would also type them on
`Filter` (`:19310`) and on `annotate` of any field, where nothing reads them.

```ts
declare module "effect/Schema" {
  namespace Annotations {
    interface Key<T> {
      /** On a field: how the row's default table shows it. Read by definitionFromAnnotations. */
      readonly dataTableColumn?: ColumnAnnotation | undefined
    }
    interface Bottom<T, TypeParameters extends ReadonlyArray<Constraint>> {
      /** On a row's struct: its default table's columns in order, and how it opens. */
      readonly dataTable?: TableAnnotationOf<T> | undefined
    }
  }
}

/** The struct's part, its names typed by the row: a misspelt column does not compile. */
export interface TableAnnotationOf<T> {
  readonly columns: A.NonEmptyReadonlyArray<ColumnName<T>>
  readonly opening: TableOpening
}

/** A field's part: a ColumnDefinition without its property and label. */
export class ColumnAnnotation extends S.Opaque<ColumnAnnotation, { readonly brand: unique symbol }>()(
  S.Struct(pipe(ColumnDefinition.fields, Struct.omit(["property", "label"])))
    .pipe($I.annotate("ColumnAnnotation", { description: "How a row's default table shows one field." }))
) {}

/** The run-time proof of TableAnnotationOf<T>: names as PropertyApiName, checked against the row by the reader. */
export class TableAnnotation extends S.Opaque<TableAnnotation, { readonly brand: unique symbol }>()(
  S.Struct({ columns: S.NonEmptyArray(PropertyApiName), opening: TableOpening })
    .pipe($I.annotate("TableAnnotation", { description: "A row's default table." }))
) {}

export const definitionFromAnnotations: {
  (keep: TableKeep): <Sch extends S.Top & { readonly fields: S.Struct.Fields }>(row: Sch) =>
    Result.Result<TableDefinition, A.NonEmptyReadonlyArray<AnnotationProblem>>
  <Sch extends S.Top & { readonly fields: S.Struct.Fields }>(row: Sch, keep: TableKeep):
    Result.Result<TableDefinition, A.NonEmptyReadonlyArray<AnnotationProblem>>
} // dual(2)
```

Interface merging needs the same type parameters, names and constraints as Effect's declarations; `Constraint` is
Effect's own (`import type * as S` and `S.Constraint` if the augmentation cannot see it). Read, not compiled. Under
`Bottom`, `dataTable` is typed on every schema's `annotate`; on a schema that is not a struct `ColumnName<T>` is
whatever its keys are, and nothing reads it there.

How it reads, each step a refusal naming what it read:

- The struct's annotation: `S.resolveAnnotations(row)?.dataTable` (`Schema.ts:19001`). No cast: the result is typed
  `Annotations.Bottom<...>`. It reads the last check's annotations when the struct has checks
  (`internal/schema/annotations.ts:6-8`), so a `.check(...)` written after `$I.annotate` hides it. The reader refuses
  that as `TableAnnotationHidden` (the struct has checks, `row.ast.annotations` holds `dataTable`, the resolved
  annotations do not), and a test covers it. The value is then proved with `S.is(TableAnnotation)`; one that fails is
  `TableAnnotationNotRead`.
- Each field's annotation: `S.resolveAnnotationsKey(row.fields[name])?.dataTableColumn` (`Schema.ts:19015-19017`,
  which reads `ast.context.annotations`). The value under the key is a decoded `ColumnAnnotation` (its `width` an
  `Option`), so it is proved on the type side with `S.is(ColumnAnnotation)`, never decoded: `S.decodeUnknownResult`
  would read it as the encoded side, where an `Option` is not a number, and refuse every annotation that sets a width.
  One that fails is `AnnotationNotRead { field }`.
- A struct with no `dataTable` has no default table, and its fields' column annotations are ignored, not refused.
  Where `dataTable` is present, a field annotated but not in its `columns` is `AnnotatedNotListed { field }`: the
  only-the-fields-a-table-names decision makes the list the one place a column is chosen.
- An extended class does not inherit `dataTable`: `Class.extend` builds a new struct with only `{ identifier }`
  (`Schema.ts:17404`), while its fields keep their key annotations. So an extension restates `dataTable` in its own
  annotations, and a field schema reused in another struct carries its column annotation there harmlessly, since that
  struct's annotation decides.
- The label is not copied. The reader writes `label: None`, and the column shows the field's display name, from its
  `title` annotation (question 4 decides whether "SKU" shows as written).
- The key and title are not the reader's: they come from the metadata's derive options, as the key-and-title decision
  answers; `TableDefinition` no longer carries them.
- `keep` is the reader's second value, since a row's owner (a contract package) does not know where a screen keeps
  its state, and a derived property is not in `TableAnnotation`: the derived-value decision says "a fact about a row
  belongs with the row", so a row's owner adds it as a field. Both are set by a definition written with the builder.
- Order is the annotation's list, not field order.

One schema, two tables: the annotations give one, the default. A second (the picker the definition decision names) is
written with the builder over the same metadata and is its own definition value. "Annotations only" was the rejected
option of the definition decision for this reason.

## 5. Drift

Two things move under a definition: its own shape (our code) and the row it describes (the model). Every definition
today is written in code, so every drift is caught by a test that holds each table's definition to success.

| Change | What happens |
| --- | --- |
| A new optional part of the definition | a field with a decoding default; every earlier value still decodes |
| A case added to a union | additive; every earlier value decodes |
| A part renamed or removed | a second shape; the schema becomes a union of the two, the old decoded into the new (`S.decodeTo`) |
| A field of the row removed or renamed | `ColumnNotInRow`; the test fails |
| A field's type changed | `CellForAnotherType`, `FormatRefused`, `FilterKindNotFor`, `RangeFilterNotFor`, `ListedNotFor`, `OrderUnsortable` or `RemovalNotOffered`, each naming the column |
| A sibling a format reads removed | `FormatRefused` (`SiblingMissing`) |
| A field the adapter now refuses | the adapter's `UntypedField`, before any check |
| A derivation added or dropped on one side | `DerivedDiffers` |
| A definition for another row | `ForAnotherRow` |

## 6. What it does not do

| Not built | Where it would attach later |
| --- | --- |
| A store of definitions | A `TableDefinitions` `Context.Service` (`get(tableId)`, `put(tableId, definition)`, each an `Effect` with a tagged error) whose column is `TableDefinition.Encoded` JSON, and a reader of its own, below |
| A run-time pick of derivations | `Derivations.pick` over a stored definition's names: `DerivationNotRegistered`, `DerivationForAnotherRow` (the registration's source identifier against the row), and each source row guarded with `S.is(source)` before `get` |
| A saved-tables screen | The View menu folding the current view into a definition; the brief's No-gos exclude saved views now (`BRIEF.md:185`) |
| A builder started from an annotated default | Asked when a screen needs both over one row; no screen does |
| An expression language for derived values | A second kind of registration; needs its own decision, since derived values are named only |
| Display-only columns (Every type's Blanks) | They stay the screen's (`DerivedTables.bindings.tsx:116-123`); a definition describes properties |
| Page measurements and empty-state words | They stay with the page and the binding |
| Locale catalogs for labels | A union on `label` (section 2) |

The reader of a stored definition, for the day it is built. All-or-nothing decoding would lose a person's whole table
for one bad width. It decodes in two stages: an envelope with `columns: S.Array(S.Unknown)` and every other part as in
`TableDefinition`, with `{ onExcessProperty: "error", errors: "all" }`; then each column alone, a failure kept as
`ColumnNotRead { index: S.Int, property: S.OptionFromOptionalKey(PropertyApiName), issue: S.String }`, naming the
property where it decoded. "Each column once" then moves from the schema into the reader, so a stored duplicate is a
named problem rather than a lost table; the schema keeps its check for values written in code. The address codec
already reads this way (refuse the part, keep the rest: `table/TableAddress.rules.ts:1-6`, a missing column at
`:864-870`). Three questions go to Benjamin then, not now, since nothing can be stored before them:

1. A stored definition names a column its row no longer has. Recommended: the table opens without it and says so under
   the table; the stored value is unchanged until a save. Otherwise: refuse the whole stored table and open the
   default (a person loses every other choice); or a placeholder column "No longer in the data".
2. A stored cell the kit no longer has, or a format its column's type no longer admits. Recommended: that column is
   left out and said, as the refuse-naming-the-field decision says nothing is shown as a guess. Otherwise: drawn by its
   type with a note, which shows a guess.
3. A key this code does not know (a misspelling, a newer version's). Recommended: that column, or that part, refused
   and said. Otherwise: ignored, Effect's default, which loses the setting with no word.

## 7. The steps to build it

Each step ends with the experiment's own checks green (`bun run beep scratch check`, `bun run beep scratch test
data-table`, by whoever builds it; nothing was run for this report), and the screen unchanged until step 5, where it is
looked at on screen and the result written in `NOTE.md`.

1. The schemas. `table/TableDefinition.ts` (section 2's schemas with their `Encoded` namespaces, `DefinitionProblem`,
   `DefinitionNote`, `OpeningPart`). `table/TableView.ts`: `ColumnLayout`'s key annotations first (SF-1).
   `table/FormatChoice.ts`: `patterns` given a decoding default, its written-out `Encoded` made optional, key
   annotations first. `table/TableDefinition.property.test.ts`: generates only valid values, the round trip, the Items
   JSON of section 2 decodes, an unknown key and each of the four schema checks are `NotADefinition`.
2. Named cells. `table/NamedCell.ts`; `Kit<Cells>`, `cells`, `"~cells"` and `Kit.withCells` in `table/Kit.ts`, with
   `CellShapeRefused` and `CellNamedTwice` among the kit's problems. Under question 3's recommended answer: `ValueEntry`
   gains `words`, kept from `Entry.words` and guarded by the entry's `is` (`Kit.ts:297-326`); `table/Resolve.ts:305-315`
   takes words from the named cell, else the value type, else the floor; a named cell counts as a property-level cell
   in `nestedNotDrawn` (`:282`); `kit/CatalogValueTypes.data.ts` gains `Category` and `Dimensions` value types and
   `kit/ExperimentKit.data.ts` their entries, plus `Code`, `CommaList`, `VendorNames` (and `AddedBy` under question 2).
   Tests: every kit has no problems; `itemsWords` (`DataTable.data.tsx:327`) and `itemsSearch` (`:316`) unchanged for
   category; `table/Table.types.ts` gains attacks for an unknown name, `CommaList` on Vendors, `Code` on a number; a
   draw test that a `Sku` cell given plain text is a `Mismatch`.
3. Named derivations. `table/Derivation.ts` (`Derivation.of`, `Derivations.make`, `Derivations.pick`) beside
   `table/Derived.ts`, whose `Derived` gains `entries`; `ItemsDerived.data.ts` registers two and picks them;
   `Metadata.withDerived` records `metadata.derived`. Tests: every sample row's Active and Discontinued unchanged;
   `metadata.derived` equals the picked entries.
4. The check. `table/Definition.rules.ts` (`checkDefinition`, `decodeDefinition`, `Table.fromDefinition`).
   `table/Definition.test.ts`: one case per `DefinitionProblem` and the `NameIsAKey` note, each asserting the column it
   names, and one definition with three bad columns reporting three problems.
5. The builder emits, and tables are made from definitions. `table/Table.ts` (`cell` by name, `.keep`, `.opening`,
   `.definition`); `DataTable.data.tsx` and `EveryType.data.tsx` rewritten to it; `DerivedTables.bindings.tsx` reads
   plain headings, filter kinds, range filters, listed facets and the derived heading end from the definition;
   `DataTable.atoms.ts` initialises `itemsKeep` from the definition and computes listed and bounded requests from it;
   `web.main.tsx` drops its `initialValues`, and the tests that want `Local` set it through their registry. Tests:
   `DataTable.test.ts:233-254` unchanged (messy 155 rows, 1,937 shown, 388 blank; clean 25 rows, 312 shown, 63 blank;
   none missing, no mismatch), the oracle, totals and groups tests unchanged; every table's `.definition` succeeds.
   Looked at on screen against the "Today's" tab, the Category group heading among what is looked at.
6. Annotations. `table/TableAnnotations.ts` (the augmentation, `ColumnAnnotation`, `TableAnnotation`,
   `definitionFromAnnotations`). `EveryTypeRow` annotated; an annotated scratch row over `StoredItem.fields` in
   `source/` (the catalog's schema stays untouched, as the scratch-query decision keeps it). Under question 4's
   recommended answer, `table/Metadata.ts:198` keeps a written title as written. Tests: the annotations' table resolves
   the same labels, drawings and offers as the builder's for both tables, with SKU and UoM read as written; a field
   annotated and not listed is refused; a `.check` after `$I.annotate` is `TableAnnotationHidden`; a `dataTableColumn`
   key given through `annotate` rather than `annotateKey` does not compile.

The invariants the property tests hold:

| Invariant | Generator | Test |
| --- | --- | --- |
| Encode then decode is identity | `Arbitrary` of `TableDefinition` | `S.toEquivalence(TableDefinition)` of `decode(encode(d))` and `d` |
| A valid definition makes its table | `TableDefinition` values over the Every type metadata, each column with a fitting cell or an admitted format | `checkDefinition` succeeds; `Table.fromDefinition` resolves each column |
| The builder's two tables are what they were | the two written tables | each `.definition` succeeds; resolved columns equal today's (label, `from`, offers, format catalogue) |
| Annotations and builder agree | the two written tables | resolved labels, drawings and offers equal; the definitions themselves differ only in `label` (None against the written heading) |
| The check never throws, and every problem names something in the input | arbitrary definitions against the Every type metadata | each problem's column or property is in the input |

The first invariant's generator must produce unique column names and unique steps-aside places for the schema's
checks; if filtering proves slow, the schema supplies its own arbitrary (SF-7). Not tried. The second runs over the
run-time path, not the builder: `Once<Names>` turns a list whose length is not known into the sentence type "the
columns are named one by one, in the call" (`table/Table.ts:38-40`), and attack `f4` holds that
(`table/Table.types.ts:299-300`), so random subsets cannot go through the builder without a cast.

## 8. What moves at graduation

The schemas of section 2, `DefinitionProblem`, `DefinitionNote`, `ColumnAnnotation`, `TableAnnotation` and the
`declare module "effect/Schema"` augmentation go to a package of schemas only, with no React, so a contract package
(`packages/catalog/contract`) can annotate its row and view schemas by importing it. The kit, `NamedCell`, the
registries and `checkDefinition` (which needs the kit) stay on the web side. Which package and family is the brief's
deferred placement question; this design needs only the split, schemas below and table above. The augmentation is
global once the schemas package is in a program, as `Pointer.ts:175-178` notes of its own.

How it meets `@alchemy.run/domain` (research 05):

- A paged query's `definition.success` is the row schema; `Metadata.fromQuery` already reads it. Its struct's
  `dataTable` annotation is the query's default table. A held list (People, Result, Match) has a row schema and no
  block, so the annotation sits on the row, not on the block.
- Custom annotations do not cross the RPC: "custom AST metadata needs a shared import or an explicit metadata payload
  to cross the wire" (research 05). The browser imports the contract package, so the annotation is read where the
  schema is imported; a definition that must cross does so as `TableDefinition.Encoded`.
- When Items moves (alchemy-domain move 4, `ItemsPage`), its row carries `isActive` and `discontinuedOn`; the Items
  definition's `derived` empties and the two derivations go.

## 9. Questions for Benjamin

Since answered, on 2026-12-04, each as the recommended option; the questions are kept below as they were put.
How a table opens is part of its definition
([decision](../decisions/2026-12-04-how-a-table-opens-is-part-of-its-definition.md)); a named cell declares the
fields it reads ([decision](../decisions/2026-12-04-a-named-cell-declares-the-fields-it-reads.md)); a category's
words and a set of dimensions' text are value types of the catalog
([decision](../decisions/2026-12-04-categories-and-dimensions-read-as-the-catalog-says.md)); a field's title is
shown as written ([decision](../decisions/2026-12-04-a-fields-title-is-shown-as-written.md)).

One round, most consequential first. Each design part above holds under the recommended answer and says what changes
under the others.

1. Should the screen's per-column settings move into the definition: which headings are plain, filter kinds, range
   filters, listed facets, quick filters, columns always shown, the opening order?
   - Yes, as each column's and the table's opening (recommended). A definition is then the whole of a table, so one
     made from annotations opens as Items does today. No stored data is involved; nothing changes on screen.
   - No, they stay screen exports beside it. Less to build; a table made from annotations opens with every heading a
     menu, no quick filters and no opening order, a visible difference from today's Items. `ColumnOpening` keeps only
     width, steps aside and pin, and five `DefinitionProblem` cases go.
2. Added reads another field ("Jun 19 · Benjamin"). Under the decisions a property's cell may read its row (only an
   override reads the row; a format reads only a unit, currency or zone sibling). With cells now named, how does
   Added stay as it is?
   - A named cell registered with the fields it reads (recommended). `NamedCell.reading({ createdBy: S.String },
     schema, cell)`: its cell receives those fields beside the value, and the check refuses it where a field is
     missing or of another type (`CellReadsMissing`), naming both, as a format's sibling is. Added looks as today.
   - The view's row carries the line. Added becomes a derived text property; it then sorts and filters as text, not by
     day: sorted by Added, rows come in alphabetical order of "Jun 19 · Benjamin".
   - Two columns, Added and Added by. Each a plain field; the table no longer looks like today's.
   No stored data changes under any of them.
3. Category's words and Dimensions' text: said once by the catalog as value types, or as named cells on Items? The
   decision a-code-reads-in-its-owners-words allows either ("through its value type or a column's override").
   - Value types, said once by the catalog (recommended). The three-levels decision's reason: "a domain value is
     described where it is owned and never again", so every table that shows a category reads it alike. Costs a change
     to `Kit.ts` and `Resolve.ts` (words on a value type's entry, section 3); a Category group heading is drawn by the
     value type's cell, not as words alone, which is looked at in step 5.
   - Named cells `CategoryWords` and `DimensionsText` on Items. Nothing outside Items changes and the kit needs no
     words on value types; a second table showing a category repeats the registration.
   No stored data changes; sort, search and facets read the same words under both.
4. A field's `title` annotation: shown as written, or in sentence case? Today the adapter passes it through
   `defaultLabel` (`table/Metadata.ts:198`), so "SKU" shows "Sku" and "UoM" shows "Uo m". No field of either table
   has a title today, so no heading on screen changes now.
   - As written (recommended). An owner's title is its words; the table invents nothing, as a-code-reads-in-its-
     owners-words says of codes. The annotation reader writes no label, and a row annotated with `title: "SKU"`
     shows "SKU", as Items does.
   - In sentence case, as today. The reader must then copy each raw title into a written label to keep "SKU", and a
     table made by the builder with no label over the same row shows "Sku": two headings for one field.

Asked later, not now: the stored reader's three questions (section 6), and starting a builder from an annotated
default (when a screen needs it).

## 10. What the second reading changed

Two sceptics read the first version. Each fault was checked against the source; most were taken. Where one was taken
in a different form, or declined, the reason is the line quoted:

| Fault | What was done, and why |
| --- | --- |
| Make "each column once" a reader check so `ColumnNamedTwice` is reachable | Declined for now: the check stays in the schema and `ColumnNamedTwice` is dropped. The definition decision: "Nothing is stored in a database in the experiment"; the move belongs to the stored reader (section 6). |
| Build a two-stage lenient decode now | Recorded in section 6, not built, for the same line. Decoding now uses `errors: "all"` and `onExcessProperty: "error"`. |
| `HeadingSortsUnsortable` | Declined: Every type's Tags and Size headings are menus today (`DerivedTables.bindings.tsx:146-151`); refusing them changes that tab. |
| `QuickFilterWithoutFacet` | Declined: a quick facet is listed already (`DataTable.atoms.ts:119`, `A.union(itemsQuickFacets, itemsListedFacets)`). |
| `StepsAsideTwice` as a check problem | Taken as a schema check instead: it reads the definition alone (SF-10). |
| `Kit.cells` as a record `{ [N in keyof Cells]: NamedCell<Cells[N]> }` | Taken in another form: a covariant type-only member plus a `HashMap` of erased entries, since an invariant record could stop a kit with cells being a `Kit`. |
| Metadata carries the source row as a second type parameter for `.derive` | Superseded by the other sceptic's "one place": no `.derive`; `Derivations.pick` keeps today's `<Row extends Source>`. |
| The reader writes `label: None` versus the reader writes the raw title | Both readings kept apart by question 4: the reader writes None, and a title shows as written under the recommended answer. |
| The page may override a definition's keep (asked as a question) | Not asked: the definition decision puts "where the table's state is kept" in the definition, so Items' definition says the address and the page reads it. |
| `DerivedNotComputed` | Taken as `DerivedDiffers`, which the one-place design makes the only way the two can disagree. |
