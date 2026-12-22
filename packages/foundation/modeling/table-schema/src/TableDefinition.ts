/**
 * A table's definition, as data: the row it is for, where its state is kept, the properties it derives, its columns in
 * display order (each with its label, how it is drawn, the parameters its formats may use, what it takes away from
 * its type's offers and how it opens) and how the table opens. A cell and a derivation are named here, never written
 * inline: the kit and the derivations' registry hold what a name means. The problems a definition can have against
 * its row are data too, so a refusal can be shown and kept beside what it refused.
 *
 * **Details**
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

import { GroupByKind, PropertyMetricKind } from "./Aggregation.ts"
import { ConditionKind } from "./Condition.ts"
import { PropertyTypeKind } from "./DataTypeValues.ts"
import { ColumnAccess } from "./Edit.ts"
import { FormatParameters } from "./FormatChoice.ts"
import { HeldRepresentation } from "./HeldRepresentation.ts"
import { ObjectTypeApiName, PropertyApiName } from "./Identifier.ts"
import { FilterInput } from "./Offers.ts"
import { PropertyOrdering } from "./Ordering.ts"
import { Presence, PropertyType } from "./Property.ts"
import { TableKeep } from "./TableAddress.ts"
import { ColumnLayout, ColumnPin } from "./TableView.ts"
import { ValueFormat } from "./ValueFormat.ts"
import { FormatViolation } from "./ValueFormatPolicy.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Names
// -----------------------------------------------------------------------------

/**
 * The name a cell is registered under in a kit.
 *
 * **Details**
 *
 * "Code", "CommaList". PascalCase, as a registry's member reads.
 *
 * @see {@link CellName.Encoded} for the cell name supplied as a string
 * @category models
 */
export const CellName = S.NonEmptyString.check(
  S.isPattern(/^[A-Z][A-Za-z0-9]*$/, { expected: "a cell's name in PascalCase" })
).pipe(S.brand("CellName"), $I.annotate("CellName", { description: "The name a cell is registered under in a kit." }))

export type CellName = typeof CellName.Type

export declare namespace CellName {
  /**
   * `CellName` on the wire.
   *
   * @see {@link CellName} for the schema that checks the cell name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The name a derivation of a row is registered under.
 *
 * **Details**
 *
 * "ItemIsActive". PascalCase, as a registry's member reads.
 *
 * @see {@link DerivationName.Encoded} for the derivation name supplied as a string
 * @category models
 */
export const DerivationName = S.NonEmptyString.check(
  S.isPattern(/^[A-Z][A-Za-z0-9]*$/, { expected: "a derivation's name in PascalCase" })
).pipe(
  S.brand("DerivationName"),
  $I.annotate("DerivationName", { description: "The name a derivation of a row is registered under." })
)

export type DerivationName = typeof DerivationName.Type

export declare namespace DerivationName {
  /**
   * `DerivationName` on the wire.
   *
   * @see {@link DerivationName} for the schema that checks the derivation name supplied as a string
   * @category models
   */
  export type Encoded = string
}

// -----------------------------------------------------------------------------
// How a column is drawn
// -----------------------------------------------------------------------------

/**
 * How a column draws its values.
 *
 * **Details**
 *
 * By the kit's match for its type, by a registered cell ({@link CellName}), or by one {@link ValueFormat} rule. Never two: a cell and a format together cannot be written, in the builder or in JSON.
 *
 * @see {@link ColumnDrawing.Encoded} for the input alternatives including `ByType.Encoded` and `Cell.Encoded`
 * @category models
 */
export const ColumnDrawing = S.TaggedUnion({
  ByType: {},
  Cell: { name: CellName.pipe(S.annotateKey({ description: "The registered cell that draws the column." })) },
  Format: { rule: ValueFormat.pipe(S.annotateKey({ description: "The rule every value is printed by." })) }
}).pipe($I.annotate("ColumnDrawing", { description: "How a column draws its values." }))

export type ColumnDrawing = typeof ColumnDrawing.Type

export declare namespace ColumnDrawing {
  /**
   * Drawn by the kit's match for the column's type.
   *
   * @category models
   */
  export type ByType = Extract<ColumnDrawing, { readonly _tag: "ByType" }>
  /**
   * Encoded forms of {@link ByType}.
   *
   * @category models
   */
  export namespace ByType {
    /**
     * `ColumnDrawing.ByType` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ByType"
    }
  }
  /**
   * Drawn by a registered cell.
   *
   * @category models
   */
  export type Cell = Extract<ColumnDrawing, { readonly _tag: "Cell" }>
  /**
   * Encoded forms of {@link Cell}.
   *
   * @category models
   */
  export namespace Cell {
    /**
     * `ColumnDrawing.Cell` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Cell"
      readonly name: CellName.Encoded
    }
  }
  /**
   * Drawn by one format rule.
   *
   * @category models
   */
  export type Format = Extract<ColumnDrawing, { readonly _tag: "Format" }>
  /**
   * Encoded forms of {@link Format}.
   *
   * @category models
   */
  export namespace Format {
    /**
     * `ColumnDrawing.Format` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Format"
      readonly rule: ValueFormat.Encoded
    }
  }
  /**
   * `ColumnDrawing` on the wire.
   *
   * @see {@link ColumnDrawing} for the schema that distinguishes the cases including `ByType.Encoded` and `Cell.Encoded`
   * @category models
   */
  export type Encoded = ByType.Encoded | Cell.Encoded | Format.Encoded
}

// -----------------------------------------------------------------------------
// What a column removes and how it opens
// -----------------------------------------------------------------------------

/**
 * What a column takes away from what its type offers.
 *
 * **Details**
 *
 * The column may exclude a {@link FilterInput}, a {@link PropertyMetricKind} or a {@link GroupByKind}. Nothing is taken away when not said, so a column offers what its value type or data type offers; a removal can only narrow, never add.
 *
 * @see {@link OfferRemovals.Encoded} for fields such as `filters` and `metrics`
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

export declare namespace OfferRemovals {
  /**
   * `OfferRemovals` on the wire.
   *
   * @see {@link OfferRemovals} for the schema that checks fields such as `filters` and `metrics`
   * @category models
   */
  export interface Encoded {
    readonly filters?: ReadonlyArray<FilterInput.Encoded>
    readonly metrics?: ReadonlyArray<PropertyMetricKind.Encoded>
    readonly groupings?: ReadonlyArray<GroupByKind.Encoded>
  }
}

/**
 * How a column is laid out and offered when the table opens.
 *
 * **Details**
 *
 * {@link ColumnLayout} supplies the width, place in the steps-aside queue and pin (the same fields, so their checks and words have one home), whether its heading is a plain label (Format and Group by only, no sort and no Hide), the filter's {@link ConditionKind} where it is not the column's own, and whether its menus list its values with counts. Whether the heading's menu sits at the end is not said here: it follows the column's alignment.
 *
 * @see {@link ColumnOpening.Encoded} for fields such as `width` and `stepsAside`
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

export declare namespace ColumnOpening {
  /**
   * `ColumnOpening` on the wire.
   *
   * @see {@link ColumnOpening} for the schema that checks fields such as `width` and `stepsAside`
   * @category models
   */
  export interface Encoded {
    readonly width?: number
    readonly stepsAside?: number
    readonly pin?: ColumnPin.Encoded
    readonly plainHeading?: boolean
    readonly filterKind?: ConditionKind.Encoded
    readonly listed?: boolean
  }
}

// -----------------------------------------------------------------------------
// A column, a derived property, the opening, the table
// -----------------------------------------------------------------------------

/**
 * One column of a table's definition.
 *
 * **Details**
 *
 * The property it shows, its heading (none: the field's own display name), and how it opens ({@link ColumnOpening}). {@link ColumnAccess} must explicitly allow or deny edits. {@link ColumnDrawing} defaults to the property's type. {@link FormatParameters} governs the Format menu, and {@link OfferRemovals} narrows the choices.
 *
 * @see {@link ColumnDefinition.Encoded} for fields such as `property` and `label`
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

export declare namespace ColumnDefinition {
  /**
   * `ColumnDefinition` on the wire.
   *
   * @see {@link ColumnDefinition} for the schema that checks fields such as `property` and `label`
   * @category models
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
 * A property a table adds, computed from the row.
 *
 * **Details**
 *
 * A property a table adds to its row, computed from the row: the name it is a property under, and the {@link DerivationName} that identifies the registered computation. Its data type and presence are the registration's.
 *
 * @see {@link DerivedProperty.Encoded} for the `property` and `derivation` fields
 * @category models
 */
export class DerivedProperty extends S.Opaque<DerivedProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The name the derived value is a property under." })),
    derivation: DerivationName.pipe(S.annotateKey({ description: "The registered derivation that computes it." }))
  }).pipe($I.annotate("DerivedProperty", { description: "A property a table adds, computed from the row." }))
) {}

export declare namespace DerivedProperty {
  /**
   * `DerivedProperty` on the wire.
   *
   * @see {@link DerivedProperty} for the schema that checks the `property` and `derivation` fields
   * @category models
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
    expected: "an opening that sorts by each column at most once",
    arbitraryConstraint: { uniqueBy: (key: PropertyOrdering) => key.property }
  }
)

/**
 * How a table opens: its order, its quick filters.
 *
 * **Details**
 *
 * The rows' opening order (a sequence of {@link PropertyOrdering} keys), toolbar controls and always-shown columns. Each is empty when omitted.
 *
 * @see {@link TableOpening.Encoded} for fields such as `order` and `quickFacets`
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
      S.check(S.isUnique({ expected: "quick filters that name each column at most once" })),
      S.annotateKey({
        description: "The columns with a quick filter in the toolbar, in its order; none when not said."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyApiName>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyApiName>>([]))
    ),
    rangeFilters: S.Array(PropertyApiName.annotateKey({ description: "A column with a range control." })).pipe(
      S.check(S.isUnique({ expected: "range filters that name each column at most once" })),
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

export declare namespace TableOpening {
  /**
   * `TableOpening` on the wire.
   *
   * @see {@link TableOpening} for the schema that checks fields such as `order` and `quickFacets`
   * @category models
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
    expected: "a definition that shows each property at most once",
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
    expected: "columns that each take their own place in the queue to step aside"
  }
)

const eachDerivedOnce = S.makeFilter(
  (derived: ReadonlyArray<DerivedProperty>) =>
    A.dedupe(A.map(derived, (entry) => entry.property)).length === derived.length,
  {
    title: "Each derived property once",
    description: "A definition derives each property at most once.",
    expected: "a definition that derives each property at most once",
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
    expected: "an opening that names only columns the definition shows"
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
    expected: "an always-shown column with no steps-aside place"
  }
)

/**
 * A table's definition: what it shows and how it opens.
 *
 * **Details**
 *
 * A table's definition: the row it is for, where its state is kept ({@link TableKeep} defaults to the component's own atoms), the properties it derives ({@link DerivedProperty}), its columns in display order ({@link ColumnDefinition}) and its initial settings ({@link TableOpening}). Each property occurs once, each place in the steps-aside queue belongs to one column, and every opening setting names an existing column.
 *
 * @see {@link TableDefinition.Encoded} for fields such as `objectType` and `keep`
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

export declare namespace TableDefinition {
  /**
   * `TableDefinition` on the wire.
   *
   * @see {@link TableDefinition} for the schema that checks fields such as `objectType` and `keep`
   * @category models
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
 * One way a table's definition disagrees with its row.
 *
 * **Details**
 *
 * A {@link TableDefinition} can also disagree with its kit. A rejected format carries a {@link FormatViolation}.
 * Each problem names its subject and can be stored beside the rejected definition.
 *
 * @see {@link DefinitionProblem.Encoded} for the input alternatives including `NotADefinition.Encoded` and `ForAnotherRow.Encoded`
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

export type DefinitionProblem = typeof DefinitionProblem.Type

export declare namespace DefinitionProblem {
  /**
   * The input is not a definition: every decoding issue.
   *
   * @category models
   */
  export type NotADefinition = Extract<DefinitionProblem, { readonly _tag: "NotADefinition" }>
  /**
   * Encoded forms of {@link NotADefinition}.
   *
   * @category models
   */
  export namespace NotADefinition {
    /**
     * `DefinitionProblem.NotADefinition` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotADefinition"
      readonly issue: string
    }
  }
  /**
   * The definition is for another row.
   *
   * @category models
   */
  export type ForAnotherRow = Extract<DefinitionProblem, { readonly _tag: "ForAnotherRow" }>
  /**
   * Encoded forms of {@link ForAnotherRow}.
   *
   * @category models
   */
  export namespace ForAnotherRow {
    /**
     * `DefinitionProblem.ForAnotherRow` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type ColumnNotInRow = Extract<DefinitionProblem, { readonly _tag: "ColumnNotInRow" }>
  /**
   * Encoded forms of {@link ColumnNotInRow}.
   *
   * @category models
   */
  export namespace ColumnNotInRow {
    /**
     * `DefinitionProblem.ColumnNotInRow` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ColumnNotInRow"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * The definition and the rows disagree on how a property is derived.
   *
   * @category models
   */
  export type DerivedDiffers = Extract<DefinitionProblem, { readonly _tag: "DerivedDiffers" }>
  /**
   * Encoded forms of {@link DerivedDiffers}.
   *
   * @category models
   */
  export namespace DerivedDiffers {
    /**
     * `DefinitionProblem.DerivedDiffers` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type FormatRefused = Extract<DefinitionProblem, { readonly _tag: "FormatRefused" }>
  /**
   * Encoded forms of {@link FormatRefused}.
   *
   * @category models
   */
  export namespace FormatRefused {
    /**
     * `DefinitionProblem.FormatRefused` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type ParameterRefused = Extract<DefinitionProblem, { readonly _tag: "ParameterRefused" }>
  /**
   * Encoded forms of {@link ParameterRefused}.
   *
   * @category models
   */
  export namespace ParameterRefused {
    /**
     * `DefinitionProblem.ParameterRefused` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type CellNotRegistered = Extract<DefinitionProblem, { readonly _tag: "CellNotRegistered" }>
  /**
   * Encoded forms of {@link CellNotRegistered}.
   *
   * @category models
   */
  export namespace CellNotRegistered {
    /**
     * `DefinitionProblem.CellNotRegistered` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type CellForAnotherType = Extract<DefinitionProblem, { readonly _tag: "CellForAnotherType" }>
  /**
   * Encoded forms of {@link CellForAnotherType}.
   *
   * @category models
   */
  export namespace CellForAnotherType {
    /**
     * `DefinitionProblem.CellForAnotherType` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type CellReadsMissing = Extract<DefinitionProblem, { readonly _tag: "CellReadsMissing" }>
  /**
   * Encoded forms of {@link CellReadsMissing}.
   *
   * @category models
   */
  export namespace CellReadsMissing {
    /**
     * `DefinitionProblem.CellReadsMissing` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CellReadsMissing"
      readonly column: PropertyApiName.Encoded
      readonly cell: CellName.Encoded
      readonly field: PropertyApiName.Encoded
    }
  }
  /**
   * A field of the row cannot satisfy a cell's declared read.
   *
   * @category models
   */
  export type CellReadIncompatible = Extract<DefinitionProblem, { readonly _tag: "CellReadIncompatible" }>
  /**
   * The wire form of the `CellReadIncompatible` case.
   *
   * @category models
   */
  export namespace CellReadIncompatible {
    /**
     * `DefinitionProblem.CellReadIncompatible` on the wire.
     *
     * @category models
     */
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
   * @category models
   */
  export type FilterKindNotFor = Extract<DefinitionProblem, { readonly _tag: "FilterKindNotFor" }>
  /**
   * Encoded forms of {@link FilterKindNotFor}.
   *
   * @category models
   */
  export namespace FilterKindNotFor {
    /**
     * `DefinitionProblem.FilterKindNotFor` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type RangeFilterNotFor = Extract<DefinitionProblem, { readonly _tag: "RangeFilterNotFor" }>
  /**
   * Encoded forms of {@link RangeFilterNotFor}.
   *
   * @category models
   */
  export namespace RangeFilterNotFor {
    /**
     * `DefinitionProblem.RangeFilterNotFor` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RangeFilterNotFor"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * The opening requests a quick facet the column does not offer.
   *
   * @category models
   */
  export type QuickFacetNotFor = Extract<DefinitionProblem, { readonly _tag: "QuickFacetNotFor" }>
  /**
   * The wire form of the `QuickFacetNotFor` case.
   *
   * @category models
   */
  export namespace QuickFacetNotFor {
    /**
     * `DefinitionProblem.QuickFacetNotFor` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "QuickFacetNotFor"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * A column asks for its values listed where its type cannot list them.
   *
   * @category models
   */
  export type ListedNotFor = Extract<DefinitionProblem, { readonly _tag: "ListedNotFor" }>
  /**
   * Encoded forms of {@link ListedNotFor}.
   *
   * @category models
   */
  export namespace ListedNotFor {
    /**
     * `DefinitionProblem.ListedNotFor` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type OrderUnsortable = Extract<DefinitionProblem, { readonly _tag: "OrderUnsortable" }>
  /**
   * Encoded forms of {@link OrderUnsortable}.
   *
   * @category models
   */
  export namespace OrderUnsortable {
    /**
     * `DefinitionProblem.OrderUnsortable` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OrderUnsortable"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * A column takes away an offer it was not offered.
   *
   * @category models
   */
  export type RemovalNotOffered = Extract<DefinitionProblem, { readonly _tag: "RemovalNotOffered" }>
  /**
   * Encoded forms of {@link RemovalNotOffered}.
   *
   * @category models
   */
  export namespace RemovalNotOffered {
    /**
     * `DefinitionProblem.RemovalNotOffered` on the wire.
     *
     * @category models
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
   * @category models
   */
  export type DerivedDoesNotEdit = Extract<DefinitionProblem, { readonly _tag: "DerivedDoesNotEdit" }>
  /**
   * Encoded forms of {@link DerivedDoesNotEdit}.
   *
   * @category models
   */
  export namespace DerivedDoesNotEdit {
    /**
     * `DefinitionProblem.DerivedDoesNotEdit` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DerivedDoesNotEdit"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * A column marked to edit holds a data type the editing policy gives no editor.
   *
   * @category models
   */
  export type KindDoesNotEdit = Extract<DefinitionProblem, { readonly _tag: "KindDoesNotEdit" }>
  /**
   * Encoded forms of {@link KindDoesNotEdit}.
   *
   * @category models
   */
  export namespace KindDoesNotEdit {
    /**
     * `DefinitionProblem.KindDoesNotEdit` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "KindDoesNotEdit"
      readonly column: PropertyApiName.Encoded
      readonly dataType: PropertyTypeKind.Encoded
    }
  }
  /**
   * `DefinitionProblem` on the wire.
   *
   * @see {@link DefinitionProblem} for the schema that distinguishes the cases including `NotADefinition.Encoded` and `ForAnotherRow.Encoded`
   * @category models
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
 * Something a definition does that is said, not refused.
 *
 * **Details**
 *
 * A {@link DefinitionProblem} prevents construction. A note lets the column be built and records a warning. A column named as one of the address's own keys ("sort", "group") is the one case today.
 *
 * @see {@link DefinitionNote.Encoded} for the `NameIsAKey.Encoded` input for DefinitionNote
 * @category models
 */
export const DefinitionNote = S.TaggedUnion({
  NameIsAKey: {
    column: PropertyApiName.pipe(S.annotateKey({ description: "The column whose name is one of the address's keys." }))
  }
}).pipe($I.annotate("DefinitionNote", { description: "Something a definition does that is said, not refused." }))

export type DefinitionNote = typeof DefinitionNote.Type

export declare namespace DefinitionNote {
  /**
   * A column is named as one of the address's own keys.
   *
   * @category models
   */
  export type NameIsAKey = Extract<DefinitionNote, { readonly _tag: "NameIsAKey" }>
  /**
   * Encoded forms of {@link NameIsAKey}.
   *
   * @category models
   */
  export namespace NameIsAKey {
    /**
     * `DefinitionNote.NameIsAKey` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NameIsAKey"
      readonly column: PropertyApiName.Encoded
    }
  }
  /**
   * `DefinitionNote` on the wire.
   *
   * @see {@link DefinitionNote} for the schema that checks the `NameIsAKey.Encoded` input for DefinitionNote
   * @category models
   */
  export type Encoded = NameIsAKey.Encoded
}
