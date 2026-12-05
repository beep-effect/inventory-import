/**
 * A table's definition, as data: the row it is for, where its state is kept, the properties it derives, its columns in
 * display order (each with its label, how it is drawn, the parameters its formats may use, what it takes away from
 * its type's offers and how it opens) and how the table opens. A cell and a derivation are named here, never written
 * inline: the kit and the derivations' registry hold what a name means. The problems a definition can have against
 * its row are data too, so a refusal can be shown and kept beside what it refused.
 *
 * Decision a-tables-definition-is-a-schema-with-the-builder-on-top, and how-a-table-opens-is-part-of-its-definition.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { GroupByKind, PropertyMetricKind } from "../core/Aggregation/Aggregation.model.ts"
import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { ObjectTypeApiName, PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "../core/Ordering/Ordering.model.ts"
import { Presence, PropertyType } from "../core/Property/Property.model.ts"
import { FormatViolation, ValueFormat } from "../core/ValueFormat/index.ts"
import { $I } from "../internal/identity.ts"
import { ConditionKind } from "./Condition.ts"
import { ColumnAccess } from "./Edit.ts"
import { FormatParameters } from "./FormatChoice.ts"
import { HeldRepresentation } from "./HeldRepresentation.ts"
import { FilterInput } from "./Offers.ts"
import { TableKeep } from "./TableAddress.ts"
import { ColumnLayout } from "./TableView.ts"

// -----------------------------------------------------------------------------
// Names
// -----------------------------------------------------------------------------

/**
 * The name a cell is registered under in a kit: "Code", "CommaList". PascalCase, as a registry's member reads.
 *
 * @category identifiers
 */
export const CellName = S.NonEmptyString.check(
  S.isPattern(/^[A-Z][A-Za-z0-9]*$/, { message: "Expected a cell's name in PascalCase" })
).pipe(S.brand("CellName"), $I.annotate("CellName", { description: "The name a cell is registered under in a kit." }))

/**
 * Runtime type of {@link CellName}.
 *
 * @category identifiers
 */
export type CellName = typeof CellName.Type

/**
 * Companion namespace for {@link CellName}.
 *
 * @category type-level
 */
export declare namespace CellName {
  /**
   * Encoded form of {@link CellName}.
   *
   * @category type-level
   */
  export type Encoded = string
}

/**
 * The name a derivation of a row is registered under: "ItemIsActive". PascalCase, as a registry's member reads.
 *
 * @category identifiers
 */
export const DerivationName = S.NonEmptyString.check(
  S.isPattern(/^[A-Z][A-Za-z0-9]*$/, { message: "Expected a derivation's name in PascalCase" })
).pipe(
  S.brand("DerivationName"),
  $I.annotate("DerivationName", { description: "The name a derivation of a row is registered under." })
)

/**
 * Runtime type of {@link DerivationName}.
 *
 * @category identifiers
 */
export type DerivationName = typeof DerivationName.Type

/**
 * Companion namespace for {@link DerivationName}.
 *
 * @category type-level
 */
export declare namespace DerivationName {
  /**
   * Encoded form of {@link DerivationName}.
   *
   * @category type-level
   */
  export type Encoded = string
}

// -----------------------------------------------------------------------------
// How a column is drawn
// -----------------------------------------------------------------------------

/**
 * How a column draws its values: by the kit's match for its type, by a registered cell, or by one format rule. Never
 * two: a cell and a format together cannot be written, in the builder or in JSON.
 *
 * @category models
 */
export const ColumnDrawing = S.TaggedUnion({
  ByType: {},
  Cell: { name: CellName.pipe(S.annotateKey({ description: "The registered cell that draws the column." })) },
  Format: { rule: ValueFormat.pipe(S.annotateKey({ description: "The rule every value is printed by." })) }
}).pipe($I.annotate("ColumnDrawing", { description: "How a column draws its values." }))

/**
 * Runtime type of {@link ColumnDrawing}.
 *
 * @category models
 */
export type ColumnDrawing = typeof ColumnDrawing.Type

/**
 * Companion namespace for {@link ColumnDrawing}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace ColumnDrawing {
  /**
   * Drawn by the kit's match for the column's type.
   *
   * @category type-level
   */
  export type ByType = Extract<ColumnDrawing, { readonly _tag: "ByType" }>
  /**
   * Encoded forms of {@link ByType}.
   *
   * @category type-level
   */
  export namespace ByType {
    /**
     * Encoded form of {@link ByType}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ByType"
    }
  }
  /**
   * Drawn by a registered cell.
   *
   * @category type-level
   */
  export type Cell = Extract<ColumnDrawing, { readonly _tag: "Cell" }>
  /**
   * Encoded forms of {@link Cell}.
   *
   * @category type-level
   */
  export namespace Cell {
    /**
     * Encoded form of {@link Cell}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Cell"
      readonly name: CellName.Encoded
    }
  }
  /**
   * Drawn by one format rule.
   *
   * @category type-level
   */
  export type Format = Extract<ColumnDrawing, { readonly _tag: "Format" }>
  /**
   * Encoded forms of {@link Format}.
   *
   * @category type-level
   */
  export namespace Format {
    /**
     * Encoded form of {@link Format}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Format"
      readonly rule: ValueFormat.Encoded
    }
  }
  /**
   * Encoded form of {@link ColumnDrawing}.
   *
   * @category type-level
   */
  export type Encoded = ByType.Encoded | Cell.Encoded | Format.Encoded
}

// -----------------------------------------------------------------------------
// What a column removes and how it opens
// -----------------------------------------------------------------------------

/**
 * What a column takes away from what its type offers: filter inputs, metrics and groupings. Nothing is taken away when
 * not said, so a column offers what its value type or data type offers; a removal can only narrow, never add.
 *
 * @category models
 */
export class OfferRemovals extends S.Opaque<OfferRemovals, { readonly brand: unique symbol }>()(
  S.Struct({
    filters: S.Array(FilterInput.annotateKey({ description: "One filter input to remove." })).pipe(
      S.annotateKey({ description: "Filter inputs the column does not offer; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<FilterInput>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<FilterInput>>([]))
    ),
    metrics: S.Array(PropertyMetricKind.annotateKey({ description: "One metric to remove." })).pipe(
      S.annotateKey({ description: "Metrics the column does not offer; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyMetricKind>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyMetricKind>>([]))
    ),
    groupings: S.Array(GroupByKind.annotateKey({ description: "One grouping to remove." })).pipe(
      S.annotateKey({ description: "Groupings the column does not offer; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<GroupByKind>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<GroupByKind>>([]))
    )
  }).pipe($I.annotate("OfferRemovals", { description: "What a column takes away from what its type offers." }))
) {}

/**
 * Companion namespace for {@link OfferRemovals}.
 *
 * @category type-level
 */
export declare namespace OfferRemovals {
  /**
   * Encoded form of {@link OfferRemovals}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly filters?: ReadonlyArray<FilterInput.Encoded>
    readonly metrics?: ReadonlyArray<PropertyMetricKind.Encoded>
    readonly groupings?: ReadonlyArray<GroupByKind.Encoded>
  }
}

/**
 * How a column is laid out and offered when the table opens: `ColumnLayout`'s width, place in the steps-aside queue
 * and pin (the same fields, so their checks and words have one home), whether its heading is a plain label (Format
 * and Group by only, no sort and no Hide), the filter's kind where it is not the column's own, and whether its menus
 * list its values with counts. Whether the heading's menu sits at the end is not said here: it follows the column's
 * alignment.
 *
 * @category models
 */
export class ColumnOpening extends S.Opaque<ColumnOpening, { readonly brand: unique symbol }>()(
  S.Struct({
    ...pipe(ColumnLayout.fields, Struct.omit(["property"])),
    plainHeading: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the heading offers Format and Group by only; a menu when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    filterKind: ConditionKind.pipe(
      S.annotateKey({ description: "The filter's kind where it is not the column's own; its type's when not said." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    listed: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its menus list its values with counts; not when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("ColumnOpening", { description: "How a column is laid out and offered when the table opens." }))
) {}

/**
 * Companion namespace for {@link ColumnOpening}.
 *
 * @category type-level
 */
export declare namespace ColumnOpening {
  /**
   * Encoded form of {@link ColumnOpening}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly width?: number
    readonly stepsAside?: number
    readonly pin?: ColumnLayout.Encoded["pin"]
    readonly plainHeading?: boolean
    readonly filterKind?: ConditionKind.Encoded
    readonly listed?: boolean
  }
}

// -----------------------------------------------------------------------------
// A column, a derived property, the opening, the table
// -----------------------------------------------------------------------------

/**
 * One column of a table's definition: the property it shows, its heading (none: the field's own display name), whether
 * its value may be changed in its cell (always said: an authority is never a default), how it draws its values (by its type when not said), the parameters its Format menu's rules may use, what it takes away
 * from its type's offers, and how it opens.
 *
 * @category models
 */
export class ColumnDefinition extends S.Opaque<ColumnDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The property the column shows." })),
    label: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The column's heading; the field's own display name when not said." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    access: ColumnAccess.pipe(
      S.annotateKey({
        description: "Whether the column's value may be changed in its cell; always said, never assumed."
      })
    ),
    drawing: ColumnDrawing.pipe(
      S.annotateKey({ description: "How the column draws its values; by its type when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ColumnDrawing>(ColumnDrawing.cases.ByType.make({}))),
      S.withConstructorDefault(Effect.succeed<ColumnDrawing>(ColumnDrawing.cases.ByType.make({})))
    ),
    parameters: FormatParameters.pipe(
      S.withDecodingDefaultTypeKey(Effect.sync(() => FormatParameters.make({}))),
      S.withConstructorDefault(Effect.sync(() => FormatParameters.make({}))),
      S.annotateKey({ description: "What the Format menu's parametric rules may use; nothing when not said." })
    ),
    without: OfferRemovals.pipe(
      S.withDecodingDefaultTypeKey(Effect.sync(() => OfferRemovals.make({}))),
      S.withConstructorDefault(Effect.sync(() => OfferRemovals.make({}))),
      S.annotateKey({ description: "What the column takes away from its type's offers; nothing when not said." })
    ),
    opening: ColumnOpening.pipe(
      S.withDecodingDefaultTypeKey(Effect.sync(() => ColumnOpening.make({}))),
      S.withConstructorDefault(Effect.sync(() => ColumnOpening.make({}))),
      S.annotateKey({ description: "How the column is laid out and offered when the table opens." })
    )
  }).pipe($I.annotate("ColumnDefinition", { description: "One column of a table's definition." }))
) {}

/**
 * Companion namespace for {@link ColumnDefinition}.
 *
 * @category type-level
 */
export declare namespace ColumnDefinition {
  /**
   * Encoded form of {@link ColumnDefinition}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: PropertyApiName.Encoded
    readonly label?: string
    readonly access: ColumnAccess.Encoded
    readonly drawing?: ColumnDrawing.Encoded
    readonly parameters?: FormatParameters.Encoded
    readonly without?: OfferRemovals.Encoded
    readonly opening?: ColumnOpening.Encoded
  }
}

/**
 * A property a table adds to its row, computed from the row: the name it is a property under, and the registered
 * derivation that computes it. Its data type and presence are the registration's.
 *
 * @category models
 */
export class DerivedProperty extends S.Opaque<DerivedProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The name the derived value is a property under." })),
    derivation: DerivationName.pipe(S.annotateKey({ description: "The registered derivation that computes it." }))
  }).pipe($I.annotate("DerivedProperty", { description: "A property a table adds, computed from the row." }))
) {}

/**
 * Companion namespace for {@link DerivedProperty}.
 *
 * @category type-level
 */
export declare namespace DerivedProperty {
  /**
   * Encoded form of {@link DerivedProperty}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: PropertyApiName.Encoded
    readonly derivation: DerivationName.Encoded
  }
}

const eachSortPropertyOnce = S.makeFilter(
  (order: ReadonlyArray<PropertyOrdering>) => A.dedupe(A.map(order, (key) => key.property)).length === order.length,
  {
    description: "Each column appears at most once in the opening order.",
    message: "The opening sorts by a column twice",
    arbitraryConstraint: { uniqueBy: (key: PropertyOrdering) => key.property }
  }
)

/**
 * The rows' opening order, toolbar controls and always-shown columns. Each is empty when omitted.
 *
 * @category models
 */
export class TableOpening extends S.Opaque<TableOpening, { readonly brand: unique symbol }>()(
  S.Struct({
    order: S.Array(PropertyOrdering).pipe(
      S.check(eachSortPropertyOnce),
      S.annotateKey({ description: "The order the rows open in, first key first; the source's own when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyOrdering>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyOrdering>>([]))
    ),
    quickFacets: S.Array(PropertyApiName.annotateKey({ description: "A column with a quick filter." })).pipe(
      S.check(S.isUnique({ message: "A quick filter names a column twice" })),
      S.annotateKey({
        description: "The columns with a quick filter in the toolbar, in its order; none when not said."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyApiName>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyApiName>>([]))
    ),
    rangeFilters: S.Array(PropertyApiName.annotateKey({ description: "A column with a range control." })).pipe(
      S.check(S.isUnique({ message: "A range filter names a column twice" })),
      S.annotateKey({ description: "The columns with a range control, in toolbar order; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyApiName>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyApiName>>([]))
    ),
    alwaysShown: S.Array(PropertyApiName.annotateKey({ description: "A column kept visible." })).pipe(
      S.annotateKey({ description: "The columns that never step aside or hide; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyApiName>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyApiName>>([]))
    )
  }).pipe($I.annotate("TableOpening", { description: "How a table opens: its order, its quick filters." }))
) {}

/**
 * Companion namespace for {@link TableOpening}.
 *
 * @category type-level
 */
export declare namespace TableOpening {
  /**
   * Encoded form of {@link TableOpening}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly order?: ReadonlyArray<PropertyOrdering.Encoded>
    readonly quickFacets?: ReadonlyArray<PropertyApiName.Encoded>
    readonly rangeFilters?: ReadonlyArray<PropertyApiName.Encoded>
    readonly alwaysShown?: ReadonlyArray<PropertyApiName.Encoded>
  }
}

const eachColumnOnce = S.makeFilter(
  (columns: ReadonlyArray<ColumnDefinition>) =>
    A.dedupe(A.map(columns, (column) => column.property)).length === columns.length,
  {
    title: "Each column once",
    description: "A definition shows each property at most once.",
    message: "A definition shows a property twice",
    arbitraryConstraint: { uniqueBy: (column: ColumnDefinition) => column.property }
  }
)

const stepsAsideOnce = S.makeFilter(
  (columns: ReadonlyArray<ColumnDefinition>) => {
    const places = A.getSomes(A.map(columns, (column) => column.opening.stepsAside))
    return A.dedupe(places).length === places.length
  },
  {
    title: "One column a place",
    description: "No two columns take one place in the queue to step aside.",
    message: "Two columns take one place in the queue to step aside"
  }
)

const eachDerivedOnce = S.makeFilter(
  (derived: ReadonlyArray<DerivedProperty>) =>
    A.dedupe(A.map(derived, (entry) => entry.property)).length === derived.length,
  {
    title: "Each derived property once",
    description: "A definition derives each property at most once.",
    message: "A definition derives a property twice",
    arbitraryConstraint: { uniqueBy: (entry: DerivedProperty) => entry.property }
  }
)

const openingNamesColumns = S.makeFilter(
  (definition: {
    readonly columns: ReadonlyArray<{ readonly property: PropertyApiName }>
    readonly opening: {
      readonly order: ReadonlyArray<{ readonly property: PropertyApiName }>
      readonly quickFacets: ReadonlyArray<PropertyApiName>
      readonly rangeFilters: ReadonlyArray<PropertyApiName>
      readonly alwaysShown: ReadonlyArray<PropertyApiName>
    }
  }) => {
    const shown = A.map(definition.columns, (column) => column.property)
    const named = [
      ...A.map(definition.opening.order, (ordering) => ordering.property),
      ...definition.opening.quickFacets,
      ...definition.opening.rangeFilters,
      ...definition.opening.alwaysShown
    ]
    return A.every(named, (name) => A.contains(shown, name))
  },
  {
    title: "The opening names columns",
    description: "Every column the opening names (in its order, its quick filters, the always shown) is a column.",
    message: "The opening names a column the definition does not show"
  }
)

const alwaysShownDoesNotStepAside = S.makeFilter(
  ({ columns, opening }: { readonly columns: ReadonlyArray<ColumnDefinition>; readonly opening: TableOpening }) =>
    A.every(
      columns,
      (column) => !O.isSome(column.opening.stepsAside) || !A.contains(opening.alwaysShown, column.property)
    ),
  {
    title: "An always-shown column stays visible",
    description: "A column that stays visible has no place in the queue to step aside.",
    message: "An always-shown column cannot have a steps-aside place"
  }
)

/**
 * A table's definition: the row it is for, where its state is kept (in a component's own atoms when not said), the
 * properties it derives, its columns in display order (each property once, no two at one place in the steps-aside
 * queue), and how it opens (every name it says a column).
 *
 * @category models
 */
export class TableDefinition extends S.Opaque<TableDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    objectType: ObjectTypeApiName.pipe(S.annotateKey({ description: "The row the definition is for." })),
    keep: TableKeep.pipe(
      S.annotateKey({ description: "Where the table keeps its query and its view; its own atoms when not said." }),
      S.withDecodingDefaultTypeKey(Effect.sync((): TableKeep => TableKeep.cases.Local.make({}))),
      S.withConstructorDefault(Effect.sync((): TableKeep => TableKeep.cases.Local.make({})))
    ),
    derived: S.Array(DerivedProperty).pipe(
      S.check(eachDerivedOnce),
      S.annotateKey({ description: "The properties the table adds to its row, each once; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<DerivedProperty>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<DerivedProperty>>([]))
    ),
    columns: S.NonEmptyArray(ColumnDefinition).pipe(
      S.check(eachColumnOnce, stepsAsideOnce),
      S.annotateKey({ description: "The columns in display order, each property once." })
    ),
    opening: TableOpening.pipe(
      S.withDecodingDefaultTypeKey(Effect.sync(() => TableOpening.make({}))),
      S.withConstructorDefault(Effect.sync(() => TableOpening.make({}))),
      S.annotateKey({ description: "How the table opens; in the source's order with no quick filter when not said." })
    )
  })
    .check(openingNamesColumns, alwaysShownDoesNotStepAside)
    .pipe($I.annotate("TableDefinition", { description: "A table's definition: what it shows and how it opens." }))
) {}

/**
 * Companion namespace for {@link TableDefinition}.
 *
 * @category type-level
 */
export declare namespace TableDefinition {
  /**
   * Encoded form of {@link TableDefinition}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly objectType: ObjectTypeApiName.Encoded
    readonly keep?: TableKeep.Encoded
    readonly derived?: ReadonlyArray<DerivedProperty.Encoded>
    readonly columns: A.NonEmptyReadonlyArray<ColumnDefinition.Encoded>
    readonly opening?: TableOpening.Encoded
  }
}

// -----------------------------------------------------------------------------
// Every problem, as data
// -----------------------------------------------------------------------------

const column = PropertyApiName.pipe(S.annotateKey({ description: "The column the problem is on." }))
const cell = CellName.pipe(S.annotateKey({ description: "The cell the column names." }))
const dataType = PropertyTypeKind.pipe(S.annotateKey({ description: "The column's data type." }))

/**
 * One way a table's definition disagrees with its row or its kit. Every problem names what it is about, so a person
 * can act on it, and is a schema so it can be shown and kept beside what it refused.
 *
 * @category models
 */
export const DefinitionProblem = S.TaggedUnion({
  NotADefinition: {
    issue: S.String.pipe(S.annotateKey({ description: "Every decoding issue of the input, in Effect's words." }))
  },
  ForAnotherRow: {
    objectType: ObjectTypeApiName.pipe(S.annotateKey({ description: "The row the definition says it is for." })),
    row: ObjectTypeApiName.pipe(S.annotateKey({ description: "The row it was held against." }))
  },
  ColumnNotInRow: { column },
  DerivedDiffers: {
    property: PropertyApiName.pipe(S.annotateKey({ description: "The derived property the two disagree on." })),
    said: DerivationName.pipe(
      S.annotateKey({ description: "The derivation the definition names; none when it names none." }),
      S.OptionFromOptionalKey
    ),
    applied: DerivationName.pipe(
      S.annotateKey({ description: "The derivation the rows were given; none when they were given none." }),
      S.OptionFromOptionalKey
    )
  },
  FormatRefused: {
    column,
    violation: FormatViolation.pipe(S.annotateKey({ description: "How the column's format disagrees with it." }))
  },
  ParameterRefused: {
    column,
    violation: FormatViolation.pipe(S.annotateKey({ description: "How a parameter disagrees with the row." }))
  },
  CellNotRegistered: { column, cell },
  CellForAnotherType: {
    column,
    cell,
    registered: PropertyType.pipe(S.annotateKey({ description: "The type the cell is registered for." })),
    property: PropertyType.pipe(S.annotateKey({ description: "The column's own type." }))
  },
  CellReadsMissing: {
    column,
    cell,
    field: PropertyApiName.pipe(S.annotateKey({ description: "The field the cell reads that the row does not have." }))
  },
  CellReadIncompatible: {
    column,
    cell,
    field: PropertyApiName.pipe(S.annotateKey({ description: "The field that cannot satisfy the cell's read." })),
    expected: PropertyType.pipe(S.annotateKey({ description: "The type the cell reads." })),
    actual: PropertyType.pipe(S.annotateKey({ description: "The type the row has." })),
    expectedPresence: Presence.pipe(S.annotateKey({ description: "Whether the cell requires the field." })),
    actualPresence: Presence.pipe(S.annotateKey({ description: "Whether the row requires the field." })),
    path: S.Array(S.String.annotateKey({ description: "A field name or list element marker." })).pipe(
      S.annotateKey({ description: "The path inside the read field where the mismatch occurs." })
    ),
    expectedHeld: HeldRepresentation.pipe(S.annotateKey({ description: "How the cell expects the field to be held." })),
    actualHeld: HeldRepresentation.pipe(S.annotateKey({ description: "How the row holds the field, when known." }))
  },
  FilterKindNotFor: {
    column,
    kind: ConditionKind.pipe(S.annotateKey({ description: "The filter kind the column asks for." })),
    dataType
  },
  RangeFilterNotFor: { column, dataType },
  QuickFacetNotFor: { column, dataType },
  ListedNotFor: { column, dataType },
  OrderUnsortable: { column },
  RemovalNotOffered: {
    column,
    offer: S.String.pipe(S.annotateKey({ description: "The offer the column takes away that it was not offered." }))
  },
  DerivedDoesNotEdit: { column },
  KindDoesNotEdit: { column, dataType }
}).pipe($I.annotate("DefinitionProblem", { description: "One way a table's definition disagrees with its row." }))

/**
 * Runtime type of {@link DefinitionProblem}.
 *
 * @category models
 */
export type DefinitionProblem = typeof DefinitionProblem.Type

/**
 * Companion namespace for {@link DefinitionProblem}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace DefinitionProblem {
  /**
   * The input is not a definition: every decoding issue.
   *
   * @category type-level
   */
  export type NotADefinition = Extract<DefinitionProblem, { readonly _tag: "NotADefinition" }>
  /**
   * Encoded forms of {@link NotADefinition}.
   *
   * @category type-level
   */
  export namespace NotADefinition {
    /**
     * Encoded form of {@link NotADefinition}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "NotADefinition"
      readonly issue: string
    }
  }
  /**
   * The definition is for another row.
   *
   * @category type-level
   */
  export type ForAnotherRow = Extract<DefinitionProblem, { readonly _tag: "ForAnotherRow" }>
  /**
   * Encoded forms of {@link ForAnotherRow}.
   *
   * @category type-level
   */
  export namespace ForAnotherRow {
    /**
     * Encoded form of {@link ForAnotherRow}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ForAnotherRow"
      readonly objectType: ObjectTypeApiName.Encoded
      readonly row: ObjectTypeApiName.Encoded
    }
  }
  /**
   * A column names a field the row does not have.
   *
   * @category type-level
   */
  export type ColumnNotInRow = Extract<DefinitionProblem, { readonly _tag: "ColumnNotInRow" }>
  /**
   * Encoded forms of {@link ColumnNotInRow}.
   *
   * @category type-level
   */
  export namespace ColumnNotInRow {
    /**
     * Encoded form of {@link ColumnNotInRow}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ColumnNotInRow"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * The definition and the rows disagree on how a property is derived.
   *
   * @category type-level
   */
  export type DerivedDiffers = Extract<DefinitionProblem, { readonly _tag: "DerivedDiffers" }>
  /**
   * Encoded forms of {@link DerivedDiffers}.
   *
   * @category type-level
   */
  export namespace DerivedDiffers {
    /**
     * Encoded form of {@link DerivedDiffers}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "DerivedDiffers"
      readonly property: PropertyApiName.Encoded
      readonly said?: DerivationName.Encoded
      readonly applied?: DerivationName.Encoded
    }
  }
  /**
   * A column's format is refused for its property.
   *
   * @category type-level
   */
  export type FormatRefused = Extract<DefinitionProblem, { readonly _tag: "FormatRefused" }>
  /**
   * Encoded forms of {@link FormatRefused}.
   *
   * @category type-level
   */
  export namespace FormatRefused {
    /**
     * Encoded form of {@link FormatRefused}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "FormatRefused"
      readonly column: PropertyApiName.Encoded
      readonly violation: FormatViolation.Encoded
    }
  }
  /**
   * A column's format parameter is refused for its row.
   *
   * @category type-level
   */
  export type ParameterRefused = Extract<DefinitionProblem, { readonly _tag: "ParameterRefused" }>
  /**
   * Encoded forms of {@link ParameterRefused}.
   *
   * @category type-level
   */
  export namespace ParameterRefused {
    /**
     * Encoded form of {@link ParameterRefused}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ParameterRefused"
      readonly column: PropertyApiName.Encoded
      readonly violation: FormatViolation.Encoded
    }
  }
  /**
   * A column names a cell the kit does not hold.
   *
   * @category type-level
   */
  export type CellNotRegistered = Extract<DefinitionProblem, { readonly _tag: "CellNotRegistered" }>
  /**
   * Encoded forms of {@link CellNotRegistered}.
   *
   * @category type-level
   */
  export namespace CellNotRegistered {
    /**
     * Encoded form of {@link CellNotRegistered}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "CellNotRegistered"
      readonly column: PropertyApiName.Encoded
      readonly cell: CellName.Encoded
    }
  }
  /**
   * A column names a cell registered for another type.
   *
   * @category type-level
   */
  export type CellForAnotherType = Extract<DefinitionProblem, { readonly _tag: "CellForAnotherType" }>
  /**
   * Encoded forms of {@link CellForAnotherType}.
   *
   * @category type-level
   */
  export namespace CellForAnotherType {
    /**
     * Encoded form of {@link CellForAnotherType}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "CellForAnotherType"
      readonly column: PropertyApiName.Encoded
      readonly cell: CellName.Encoded
      readonly registered: PropertyType.Encoded
      readonly property: PropertyType.Encoded
    }
  }
  /**
   * A column's cell reads a field the row does not have.
   *
   * @category type-level
   */
  export type CellReadsMissing = Extract<DefinitionProblem, { readonly _tag: "CellReadsMissing" }>
  /**
   * Encoded forms of {@link CellReadsMissing}.
   *
   * @category type-level
   */
  export namespace CellReadsMissing {
    /**
     * Encoded form of {@link CellReadsMissing}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "CellReadsMissing"
      readonly column: PropertyApiName.Encoded
      readonly cell: CellName.Encoded
      readonly field: PropertyApiName.Encoded
    }
  }
  /** A field of the row cannot satisfy a cell's declared read. */
  export type CellReadIncompatible = Extract<DefinitionProblem, { readonly _tag: "CellReadIncompatible" }>
  /** Encoded forms of {@link CellReadIncompatible}. */
  export namespace CellReadIncompatible {
    /** Encoded form of {@link CellReadIncompatible}. */
    export interface Encoded {
      readonly _tag: "CellReadIncompatible"
      readonly column: PropertyApiName.Encoded
      readonly cell: CellName.Encoded
      readonly field: PropertyApiName.Encoded
      readonly expected: PropertyType.Encoded
      readonly actual: PropertyType.Encoded
      readonly expectedPresence: Presence.Encoded
      readonly actualPresence: Presence.Encoded
      readonly path: ReadonlyArray<string>
      readonly expectedHeld: HeldRepresentation.Encoded
      readonly actualHeld: HeldRepresentation.Encoded
    }
  }
  /**
   * A column asks for a filter kind its type does not admit.
   *
   * @category type-level
   */
  export type FilterKindNotFor = Extract<DefinitionProblem, { readonly _tag: "FilterKindNotFor" }>
  /**
   * Encoded forms of {@link FilterKindNotFor}.
   *
   * @category type-level
   */
  export namespace FilterKindNotFor {
    /**
     * Encoded form of {@link FilterKindNotFor}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "FilterKindNotFor"
      readonly column: PropertyApiName.Encoded
      readonly kind: ConditionKind.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * A column asks for a range filter its type does not admit.
   *
   * @category type-level
   */
  export type RangeFilterNotFor = Extract<DefinitionProblem, { readonly _tag: "RangeFilterNotFor" }>
  /**
   * Encoded forms of {@link RangeFilterNotFor}.
   *
   * @category type-level
   */
  export namespace RangeFilterNotFor {
    /**
     * Encoded form of {@link RangeFilterNotFor}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "RangeFilterNotFor"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /** The opening requests a quick facet the column does not offer. */
  export type QuickFacetNotFor = Extract<DefinitionProblem, { readonly _tag: "QuickFacetNotFor" }>
  /** Encoded forms of {@link QuickFacetNotFor}. */
  export namespace QuickFacetNotFor {
    /** Encoded form of {@link QuickFacetNotFor}. */
    export interface Encoded {
      readonly _tag: "QuickFacetNotFor"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * A column asks for its values listed where its type cannot list them.
   *
   * @category type-level
   */
  export type ListedNotFor = Extract<DefinitionProblem, { readonly _tag: "ListedNotFor" }>
  /**
   * Encoded forms of {@link ListedNotFor}.
   *
   * @category type-level
   */
  export namespace ListedNotFor {
    /**
     * Encoded form of {@link ListedNotFor}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ListedNotFor"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * The opening's order sorts a column that does not sort.
   *
   * @category type-level
   */
  export type OrderUnsortable = Extract<DefinitionProblem, { readonly _tag: "OrderUnsortable" }>
  /**
   * Encoded forms of {@link OrderUnsortable}.
   *
   * @category type-level
   */
  export namespace OrderUnsortable {
    /**
     * Encoded form of {@link OrderUnsortable}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "OrderUnsortable"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * A column takes away an offer it was not offered.
   *
   * @category type-level
   */
  export type RemovalNotOffered = Extract<DefinitionProblem, { readonly _tag: "RemovalNotOffered" }>
  /**
   * Encoded forms of {@link RemovalNotOffered}.
   *
   * @category type-level
   */
  export namespace RemovalNotOffered {
    /**
     * Encoded form of {@link RemovalNotOffered}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "RemovalNotOffered"
      readonly column: PropertyApiName.Encoded
      readonly offer: string
    }
  }
  /**
   * A column marked to edit shows a derived property: a value worked out from others never edits.
   *
   * @category type-level
   */
  export type DerivedDoesNotEdit = Extract<DefinitionProblem, { readonly _tag: "DerivedDoesNotEdit" }>
  /**
   * Encoded forms of {@link DerivedDoesNotEdit}.
   *
   * @category type-level
   */
  export namespace DerivedDoesNotEdit {
    /**
     * Encoded form of {@link DerivedDoesNotEdit}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "DerivedDoesNotEdit"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * A column marked to edit holds a data type the editing policy gives no editor.
   *
   * @category type-level
   */
  export type KindDoesNotEdit = Extract<DefinitionProblem, { readonly _tag: "KindDoesNotEdit" }>
  /**
   * Encoded forms of {@link KindDoesNotEdit}.
   *
   * @category type-level
   */
  export namespace KindDoesNotEdit {
    /**
     * Encoded form of {@link KindDoesNotEdit}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "KindDoesNotEdit"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * Encoded form of {@link DefinitionProblem}.
   *
   * @category type-level
   */
  export type Encoded =
    | NotADefinition.Encoded
    | ForAnotherRow.Encoded
    | ColumnNotInRow.Encoded
    | DerivedDiffers.Encoded
    | FormatRefused.Encoded
    | ParameterRefused.Encoded
    | CellNotRegistered.Encoded
    | CellForAnotherType.Encoded
    | CellReadsMissing.Encoded
    | CellReadIncompatible.Encoded
    | FilterKindNotFor.Encoded
    | RangeFilterNotFor.Encoded
    | QuickFacetNotFor.Encoded
    | ListedNotFor.Encoded
    | OrderUnsortable.Encoded
    | RemovalNotOffered.Encoded
    | DerivedDoesNotEdit.Encoded
    | KindDoesNotEdit.Encoded
}

/**
 * Something a definition does that is said, not refused: the column is made and the thing is said. A column named as
 * one of the address's own keys ("sort", "group") is the one case today.
 *
 * @category models
 */
export const DefinitionNote = S.TaggedUnion({
  NameIsAKey: {
    column: PropertyApiName.pipe(S.annotateKey({ description: "The column whose name is one of the address's keys." }))
  }
}).pipe($I.annotate("DefinitionNote", { description: "Something a definition does that is said, not refused." }))

/**
 * Runtime type of {@link DefinitionNote}.
 *
 * @category models
 */
export type DefinitionNote = typeof DefinitionNote.Type

/**
 * Companion namespace for {@link DefinitionNote}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace DefinitionNote {
  /**
   * A column is named as one of the address's own keys.
   *
   * @category type-level
   */
  export type NameIsAKey = Extract<DefinitionNote, { readonly _tag: "NameIsAKey" }>
  /**
   * Encoded forms of {@link NameIsAKey}.
   *
   * @category type-level
   */
  export namespace NameIsAKey {
    /**
     * Encoded form of {@link NameIsAKey}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "NameIsAKey"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * Encoded form of {@link DefinitionNote}.
   *
   * @category type-level
   */
  export type Encoded = NameIsAKey.Encoded
}
