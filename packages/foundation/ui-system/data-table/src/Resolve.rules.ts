/**
 * Resolution: one column from a property, at three levels, most specific first: the screen's override of the
 * property, the value type's entry, the data type's floor.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import * as React from "react"

import type { GroupByKind, PropertyMetricKind } from "@beep/table-schema/Aggregation"
import { DecimalType, DoubleType, IntegerType, LongType } from "@beep/table-schema/DataType"
import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { ColumnAccess } from "@beep/table-schema/Edit"
import type { FormatChoice, FormatParameters } from "@beep/table-schema/FormatChoice"
import type { ValueTypeApiName } from "@beep/table-schema/Identifier"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { FilterInput, Offers } from "@beep/table-schema/Offers"
import { orderable } from "@beep/table-schema/OrderingPolicy"
import { PropertyDefinition, PropertyLabel, PropertyType } from "@beep/table-schema/Property"
import { isValueOf, propertyLabel } from "@beep/table-schema/PropertyBehavior"
import type { ValueFormat } from "@beep/table-schema/ValueFormat"

import type { ReaderSettings } from "./Formatted.rules.ts"
import { drawFormatted, drawTotalFormatted, printFormatted, rowContext } from "./Formatted.rules.ts"
import type { CellEntry, CellProps, Component, Kit, ValueEntry } from "./Kit.rules.ts"
import { Drawn } from "./Kit.rules.ts"
import { defaultLabel } from "./Label.rules.ts"
import type { ColumnName, Metadata, Present, PropertyDescription, PropertyReader } from "./Metadata.rules.ts"
import { isBlank } from "./Order.rules.ts"
import { Level } from "./values/Level.value.ts"
import { OffersLevel } from "./values/OffersLevel.value.ts"

/**
 * What an override may take away. It can never add an offer, so it can never offer what the policy forbids.
 *
 * @category models
 */
export interface Removals {
  readonly filters?: ReadonlyArray<FilterInput>
  readonly metrics?: ReadonlyArray<PropertyMetricKind>
  readonly groupings?: ReadonlyArray<GroupByKind>
}

// Only a property override's cell receives the row beside its value, and a value type's and the floor's cells receive
// the value alone, as the decision "only an override reads the row" says (its answer
// restated by the decision "a format may read the sibling it names", which superseded
// only its rejection of a sibling unit).
/**
 * What an override's cell receives: its value, its property, and the whole row, typed.
 *
 * @category models
 */
export interface OverrideCellProps<Row, A> extends CellProps<A> {
  readonly row: Row
}

/**
 * One property's override on one screen: a heading, a cell typed by the present value and the row, and offers
 * removed.
 *
 * @category models
 */
export interface Override<Row, A> {
  readonly label?: string
  readonly cell?: Component<OverrideCellProps<Row, A>>
  /**
   * A cell the kit registered under a name, as the kit holds it (`kit.cells`): the column's own cell, as an override's
   * is, drawing the table's value, and of the row only the fields it declares. A cell written here wins over it.
   */
  readonly named?: CellEntry
  /**
   * The owner's words for a fixed set of codes ("RawMaterials" reads "raw-materials"), used by the filter chip, the
   * facet list and the search box; the cell says them through its own override. Decision
   * a-code-reads-in-its-owners-words.
   */
  readonly words?: (value: A) => string
  /**
   * The column's own formatting rule, drawn when no format is chosen: a quantity in the unit its row names. A rule
   * that reads a sibling reads it as text from the same row, so the override needs no cell. An override gives a cell or
   * a format, never both (`TableProblem.CellAndFormat`).
   */
  readonly format?: ValueFormat
  /** What the column's parametric format choices may use: a currency, a unit, labels, a pattern, a zone (PF2). */
  readonly formats?: FormatParameters
  readonly without?: Removals
  /**
   * That the column's value may be changed in its cell. Not said, it reads: the one place a missing word is read, and
   * it can only take an authority away, never give one.
   */
  readonly edit?: true
}

export type ColumnProblem = Data.TaggedEnum<{
  /** The property names a value type the kit has on another data type: the floor drew it instead. */
  readonly ValueTypeOnOtherDataType: {
    readonly identity: ValueTypeApiName
    readonly entry: PropertyTypeKind
    readonly property: PropertyTypeKind
  }
  /**
   * The column holds a value its floor cell cannot draw as its own: a value with its own value type's entry below the
   * top (a vendor's unit cost), or a list or a group of fields inside a list or a group. That such a column is reported
   * here, its nested value type's identity kept, is decided
   * (the decision "a nested value keeps its identity and is reported"). PROVISIONAL:
   * how a nested value is drawn is not; that decision leaves it to the cells' step, and until then the floor draws it
   * as a count, never bare (its column problem says why), or as "not shown". Not asked yet.
   */
  readonly NestedNotDrawn: { readonly path: ReadonlyArray<string> }
}>

/**
 * A problem the resolution found in a column. Every resolved column's list is tested to be empty.
 *
 * **Details**
 *
 * The value holds each case's constructor and the matchers.
 *
 * @category constructors
 */
export const ColumnProblem = Data.taggedEnum<ColumnProblem>()

/**
 * A column as the primitives read it: a plain value, its row type the only parameter. `from` says which level gave
 * the cell and which gave the offers.
 *
 * @category models
 */
export interface ResolvedColumn<Row> {
  readonly property: PropertyDescription
  readonly label: string
  /** Whether the column's value may be changed in its cell, as its definition says. */
  readonly access: ColumnAccess
  /**
   * Draws the row's value in its cell for a reader at a moment: their language, and the moment a relative time ("in 2
   * hours") is read from.
   */
  readonly draw: {
    /**
     * Data-last: the reader's settings first, for a pipe from the row.
     *
     * **Example** (An absent value of a required column is missing)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * pipe({ quantity: O.none() }, column.draw(reading))._tag // => "Missing"
     * ```
     */
    (reading: ReaderSettings): (row: Row) => Drawn
    /**
     * Data-first: the row and the reader's settings.
     *
     * **Example** (Draw a quantity in its cell)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.draw({ quantity: O.some(12) }, reading)._tag // => "Shown"
     * ```
     */
    (row: Row, reading: ReaderSettings): Drawn
  }
  /** The column's own formatting rule, when its override gives one: what `draw` prints with. */
  readonly format: O.Option<ValueFormat>
  /**
   * The rule Default reads as, where one is known: the column's own format, else, where no override's cell draws it,
   * the rule its value type's cell writes, else the floor's (`Entry.writes`). A choice of that rule is Default listed
   * twice.
   */
  readonly writes: O.Option<ValueFormat>
  /**
   * Draws the row's value through a chosen rule instead of the column's own drawing, for a reader at a moment: absence
   * and a value not of the column's type are said as `draw` says them; the rule's refusal is `Refused`.
   */
  readonly drawAs: {
    /**
     * Data-last: the rule and the reader's settings first, for a pipe from the row.
     *
     * **Example** (An absent value is said as the column says it)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * pipe({ quantity: O.none() }, column.drawAs(asANumber, reading))._tag // => "Missing"
     * ```
     */
    (rule: ValueFormat, reading: ReaderSettings): (row: Row) => Drawn
    /**
     * Data-first: the row, the rule and the reader's settings.
     *
     * **Example** (Draw a quantity as a number)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.drawAs({ quantity: O.some(1234) }, asANumber, reading)._tag // => "Shown"
     * ```
     */
    (row: Row, rule: ValueFormat, reading: ReaderSettings): Drawn
  }
  /**
   * The row's value printed by a rule for a reader at a moment, for the Format menu's preview: none when blank, not its
   * own, or refused.
   */
  readonly previewAs: {
    /**
     * Data-last: the rule and the reader's settings first, for a pipe from the row.
     *
     * **Example** (A blank value has no preview)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * pipe({ quantity: O.none() }, column.previewAs(asANumber, reading)) // => O.none()
     * ```
     */
    (rule: ValueFormat, reading: ReaderSettings): (row: Row) => O.Option<string>
    /**
     * Data-first: the row, the rule and the reader's settings.
     *
     * **Example** (Preview a quantity as a number)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.previewAs({ quantity: O.some(1234) }, asANumber, reading) // => O.some("1,234")
     * ```
     */
    (row: Row, rule: ValueFormat, reading: ReaderSettings): O.Option<string>
  }
  /**
   * Draws a total worked out over the column's rows, with no row, for a reader at a moment: through the rule given (the
   * chosen format, else the column's own) with every digit the value holds and its rows' one unit; with none, a value
   * of the column's own data type that its value type admits by its value type's cell, any other (an average of unit
   * costs with six decimals, a sum drawn as a whole number) by the floor of the data type it is drawn as.
   */
  readonly drawTotal: {
    /**
     * Data-last: what it is drawn as, the rule, the unit and the reader's settings first, for a total worked out later.
     *
     * **Example** (A sum drawn by the column's own floor)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.drawTotal("Integer", O.none(), O.none(), reading)(12)._tag // => "Shown"
     * ```
     */
    (
      as: PropertyTypeKind,
      rule: O.Option<ValueFormat>,
      unit: O.Option<string>,
      reading: ReaderSettings
    ): (value: unknown) => Drawn
    /**
     * Data-first: the total, what it is drawn as, the rule, the unit and the reader's settings.
     *
     * **Example** (An average of whole numbers is drawn as a double)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.drawTotal(12.5, "Double", O.none(), O.none(), reading)._tag // => "Shown"
     * ```
     */
    (
      value: unknown,
      as: PropertyTypeKind,
      rule: O.Option<ValueFormat>,
      unit: O.Option<string>,
      reading: ReaderSettings
    ): Drawn
  }
  /**
   * Draws one value the column holds, with no row, for a reader at a moment, as its cell would: a group's heading.
   * Through the rule given (the chosen format, else the column's own) with the unit given as the sibling it reads; with
   * none, by the cell `draw` uses, except that the column's own cell (written or named) is never called, since it may
   * read the row: its words stand in (a code reads in its owner's words), else the value type's cell or the floor's.
   * Blank and a value not of the column's own are said as `draw` says them.
   */
  readonly drawValue: {
    /**
     * Data-last: the rule, the unit and the reader's settings first, for a group heading's value.
     *
     * **Example** (A value not of the column's type is a mismatch)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.drawValue(O.none(), O.none(), reading)("12")._tag // => "Mismatch"
     * ```
     */
    (rule: O.Option<ValueFormat>, unit: O.Option<string>, reading: ReaderSettings): (value: unknown) => Drawn
    /**
     * Data-first: the value, the rule, the unit and the reader's settings.
     *
     * **Example** (Draw a heading's value through a rule)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as O from "effect/Option"
     * import { readerTags } from "@beep/locale/LocaleTag"
     * import { IntegerType } from "@beep/table-schema/DataType"
     * import { PropertyDefinition } from "@beep/table-schema/Property"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { readerSettings } from "@inventory/data-table/Formatted.rules"
     * import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
     * import { resolveReader } from "@inventory/data-table/Resolve.rules"
     * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
     *
     * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
     * const column: ResolvedColumn<{ readonly quantity: O.Option<number> }> = resolveReader(
     *   floorKit,
     *   {
     *     name: "quantity",
     *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
     *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
     *     reads: false
     *   },
     *   {}
     * )
     * column.drawValue(12, O.some(asANumber), O.none(), reading)._tag // => "Shown"
     * ```
     */
    (value: unknown, rule: O.Option<ValueFormat>, unit: O.Option<string>, reading: ReaderSettings): Drawn
  }
  /**
   * The column's format choices, its catalogue, which the Format menu lists and an address's choice is read against;
   * set by the table, which knows the column's siblings.
   */
  readonly formats: ReadonlyArray<FormatChoice>
  readonly filters: ReadonlyArray<FilterInput>
  readonly metrics: ReadonlyArray<PropertyMetricKind>
  readonly groupings: ReadonlyArray<GroupByKind>
  /**
   * The owner's words for a value: the screen's override's, else its named cell's, else its value type's, else the
   * floor's. A value that is not of the column's data type has no words (`None`): the cell says it as a mismatch.
   */
  readonly words: O.Option<(value: unknown) => O.Option<string>>
  /** Whether the column can be sorted: the ordering policy's verdict on its data type. */
  readonly sortable: boolean
  readonly from: { readonly cell: Level; readonly offers: Level }
  readonly problems: ReadonlyArray<ColumnProblem>
}

// The first place inside a column's type that the floor's list or fields cell cannot draw as its own, by path.
const nestedNotDrawn: {
  (type: PropertyType, path: ReadonlyArray<string>): (kit: Kit) => O.Option<ReadonlyArray<string>>
  (kit: Kit, type: PropertyType, path: ReadonlyArray<string>): O.Option<ReadonlyArray<string>>
} = dual(3, (kit: Kit, type: PropertyType, path: ReadonlyArray<string>): O.Option<ReadonlyArray<string>> => {
  const entryOf = (identity: O.Option<ValueTypeApiName>) =>
    O.flatMap(identity, (found) => HashMap.get(kit.byValueType, found))
  const container = PropertyType.isAnyOf(["Array", "Struct"])
  return PropertyType.guards.Array(type)
    ? type.elementValueTypeApiName.pipe(entryOf, O.isSome) || container(type.elementType)
      ? O.some(A.append(path, "[]"))
      : nestedNotDrawn(kit, type.elementType, A.append(path, "[]"))
    : PropertyType.guards.Struct(type)
      ? A.findFirst(type.fields, (field) => {
          const at = A.append(path, field.apiName)
          return field.valueTypeApiName.pipe(entryOf, O.isSome) || container(field.dataType)
            ? O.some(at)
            : nestedNotDrawn(kit, field.dataType, at)
        })
      : O.none()
})

const removing: {
  <N extends string>(removed: ReadonlyArray<N> | undefined): (names: ReadonlyArray<N>) => Array<N>
  <N extends string>(names: ReadonlyArray<N>, removed: ReadonlyArray<N> | undefined): Array<N>
} = dual(2, <N extends string>(names: ReadonlyArray<N>, removed: ReadonlyArray<N> | undefined): Array<N> =>
  A.filter(names, (name) => !O.exists(O.fromUndefinedOr(removed), A.contains(name)))
)

// The data types a total is drawn as when it is not the column's own (a sum of bytes is a whole number, an average a
// decimal, a sum of floats a double): the floor's cell of that type holds the value to it.
const drawnAs = (as: PropertyTypeKind): O.Option<PropertyType> =>
  PropertyTypeKind.matchOrElse(
    as,
    {
      Integer: () => O.some(IntegerType.make({})),
      Long: () => O.some(LongType.make({})),
      Decimal: () => O.some(DecimalType.make({})),
      Double: () => O.some(DoubleType.make({}))
    },
    () => O.none()
  )

const entryFor: {
  (definition: PropertyDefinition): (kit: Kit) => O.Option<ValueEntry>
  (kit: Kit, definition: PropertyDefinition): O.Option<ValueEntry>
} = dual(2, (kit: Kit, definition: PropertyDefinition): O.Option<ValueEntry> =>
  O.flatMap(definition.valueTypeApiName, (identity) => HashMap.get(kit.byValueType, identity))
)

const matchingType: {
  (tag: PropertyTypeKind): (entry: O.Option<ValueEntry>) => O.Option<ValueEntry>
  (entry: O.Option<ValueEntry>, tag: PropertyTypeKind): O.Option<ValueEntry>
} = dual(2, (entry: O.Option<ValueEntry>, tag: PropertyTypeKind): O.Option<ValueEntry> =>
  O.filter(entry, (found) => found.type.dataType === tag)
)

// Which level gives the offers: the value type's entry where it says them, else the floor's for the data type.
const offersLevelOf = (entry: O.Option<ValueEntry>): OffersLevel =>
  entry.pipe(
    O.flatMap((found) => found.offers),
    O.match({
      onSome: (offers) => OffersLevel.cases.FromValueType.make({ offers }),
      onNone: () => OffersLevel.cases.FromDataType.make({})
    })
  )

const offersFrom: {
  (tag: PropertyTypeKind, level: OffersLevel): (kit: Kit) => Offers
  (kit: Kit, tag: PropertyTypeKind, level: OffersLevel): Offers
} = dual(3, (kit: Kit, tag: PropertyTypeKind, level: OffersLevel): Offers =>
  OffersLevel.match(level, {
    FromValueType: ({ offers }) => offers,
    FromDataType: () => kit.offersByDataType(tag)
  })
)

// What is wrong with a column before any row is drawn: a value type's entry made for another data type, and a nested
// value the floor cannot draw.
const columnProblems: {
  (
    property: PropertyDescription,
    found: O.Option<ValueEntry>,
    drawsItself: boolean
  ): (kit: Kit) => ReadonlyArray<ColumnProblem>
  (
    kit: Kit,
    property: PropertyDescription,
    found: O.Option<ValueEntry>,
    drawsItself: boolean
  ): ReadonlyArray<ColumnProblem>
} = dual(
  4,
  (
    kit: Kit,
    property: PropertyDescription,
    found: O.Option<ValueEntry>,
    drawsItself: boolean
  ): ReadonlyArray<ColumnProblem> => {
    const tag = property.definition.dataType.type
    return A.appendAll(
      O.match(found, {
        onNone: (): ReadonlyArray<ColumnProblem> => [],
        onSome: (entry) =>
          entry.type.dataType === tag
            ? []
            : property.definition.valueTypeApiName.pipe(
                O.toArray,
                A.map((identity) =>
                  ColumnProblem.ValueTypeOnOtherDataType({ identity, entry: entry.type.dataType, property: tag })
                )
              )
      }),
      // A nested value the floor cannot draw is a problem only when the floor draws it: a property's own cell, written
      // or named, draws the whole value itself.
      !drawsItself
        ? nestedNotDrawn(kit, property.definition.dataType, [property.name]).pipe(
            O.toArray,
            A.map((path) => ColumnProblem.NestedNotDrawn({ path }))
          )
        : []
    )
  }
)

// The offers a column keeps of those it inherits, once its override took away what it removes.
const remaining: {
  (without: Removals | undefined): (offers: Offers) => Offers
  (offers: Offers, without: Removals | undefined): Offers
} = dual(2, (offers: Offers, without: Removals | undefined): Offers => ({
  filters: removing(offers.filters, without?.filters),
  metrics: removing(offers.metrics, without?.metrics),
  groupings: removing(offers.groupings, without?.groupings)
}))

// The level a column inherits its cell and offers from: its value type's where its entry gives offers, else its data
// type's floor.
const inheritedLevel = (level: OffersLevel): Level =>
  OffersLevel.match(level, {
    FromValueType: () => Level.Enum.ValueType,
    FromDataType: () => Level.Enum.DataType
  })

// The levels a column's cell and offers come from: the property's own where it draws itself, has a format or takes
// offers away, else the level it inherits.
const levelsOf: {
  (
    drawsItself: boolean,
    format: O.Option<ValueFormat>,
    without: Removals | undefined
  ): (inherited: OffersLevel) => ResolvedColumn<unknown>["from"]
  (
    inherited: OffersLevel,
    drawsItself: boolean,
    format: O.Option<ValueFormat>,
    without: Removals | undefined
  ): ResolvedColumn<unknown>["from"]
} = dual(
  4,
  (
    inherited: OffersLevel,
    drawsItself: boolean,
    format: O.Option<ValueFormat>,
    without: Removals | undefined
  ): ResolvedColumn<unknown>["from"] => ({
    // A value type made known without an entry is drawn by the floor's cell (through its schema's guard).
    cell: drawsItself || O.isSome(format) ? Level.Enum.Property : inheritedLevel(inherited),
    offers: O.isSome(O.fromUndefinedOr(without)) ? Level.Enum.Property : inheritedLevel(inherited)
  })
)

/**
 * The offers a property inherits before a column takes any of them away.
 *
 * @category getters
 */
export const inheritedOffers: {
  /**
   * Data-last: the property's definition first, for a pipe from the kit.
   *
   * **Example** (A whole number offers a range)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { inheritedOffers } from "@inventory/data-table/Resolve.rules"
   *
   * const offers = pipe(floorKit, inheritedOffers(PropertyDefinition.make({ dataType: IntegerType.make({}) })))
   * A.contains(offers.filters, "Range") // => true
   * ```
   */
  (definition: PropertyDefinition): (kit: Kit) => Offers
  /**
   * Data-first: the kit and the property's definition.
   *
   * **Example** (A text offers a text search)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { inheritedOffers } from "@inventory/data-table/Resolve.rules"
   *
   * const offers = inheritedOffers(floorKit, PropertyDefinition.make({ dataType: StringType.make({}) }))
   * A.contains(offers.filters, "Text") // => true
   * ```
   */
  (kit: Kit, definition: PropertyDefinition): Offers
} = dual(2, (kit: Kit, definition: PropertyDefinition): Offers => {
  const tag = definition.dataType.type
  return offersFrom(kit, tag, entryFor(kit, definition).pipe(matchingType(tag), offersLevelOf))
})

/**
 * Resolves one column. Total: every path ends in a `Drawn`, and the floor is a record over every data type, so
 * nothing is left unhandled. Lazy: a draw calls only the level that won. Generic in `A`, so an override's cell is
 * called with exactly what the reader gives.
 *
 * **Details**
 *
 * An absent value is `Blank` where the property may be absent, and `Missing` where it is required. A present value
 * the interpreter reads as blank (an empty text or an empty list, `isBlank`) is `Blank` too, so a card leaves its line
 * off as today's cards leave off a value the item does not have. Any other present value
 * is held to the property's data type all the way down before any cell receives it, an override's cell too: what
 * fails is a `Mismatch`, never drawn as if it fitted.
 *
 * @category constructors
 */
export const resolveReader: {
  /**
   * Data-last: the reader and the override first, for a pipe from the kit.
   *
   * **Example** (The screen's label wins)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const reader = {
   *   name: "name",
   *   definition: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   get: (row: { readonly name: O.Option<string> }) => row.name,
   *   value: (row: { readonly name: O.Option<string> }) => row.name,
   *   reads: false
   * }
   * pipe(floorKit, resolveReader(reader, { label: "Item" })).label // => "Item"
   * ```
   */
  <Row, A>(reader: PropertyReader<Row, A>, override: Override<Row, A>): (kit: Kit) => ResolvedColumn<Row>
  /**
   * Data-first: the kit, the reader and the override.
   *
   * **Example** (A required value that is absent is Missing)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { readerSettings } from "@inventory/data-table/Formatted.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
   * const reader = {
   *   name: "name",
   *   definition: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   get: (row: { readonly name: O.Option<string> }) => row.name,
   *   value: (row: { readonly name: O.Option<string> }) => row.name,
   *   reads: false
   * }
   * resolveReader(floorKit, reader, {}).draw({ name: O.none() }, reading)._tag // => "Missing"
   * ```
   */
  <Row, A>(kit: Kit, reader: PropertyReader<Row, A>, override: Override<Row, A>): ResolvedColumn<Row>
} = dual(3, <Row, A>(kit: Kit, reader: PropertyReader<Row, A>, override: Override<Row, A>): ResolvedColumn<Row> => {
  const property: PropertyDescription = { name: reader.name, definition: reader.definition }
  const cell = O.fromUndefinedOr(override.cell)
  const named = O.fromUndefinedOr(override.named)
  // The column's own cell, written on the screen or named in the kit: the property level, which reads its row.
  const drawsItself = O.isSome(cell) || O.isSome(named)
  const tag = property.definition.dataType.type
  const found = entryFor(kit, property.definition)
  const byType = matchingType(found, tag)
  const problems = columnProblems(kit, property, found, drawsItself)
  const offersLevel = offersLevelOf(byType)
  const kept = remaining(offersFrom(kit, tag, offersLevel), override.without)
  const required = property.definition.presence === "Required"
  // The column's own values: of its data type, and one of its codes where the property lists them (a literal union
  // such as the category). The reader gives `A` only for such a value, so a value this admits is read as `A`; a typed
  // operand that is not a code ("Foo", "raw-materials") is not, and gets no owner's words.
  const ofItsType = isValueOf(property.definition.dataType)
  // A list of codes holds codes only.
  const isCode: {
    (value: unknown): (codes: ReadonlyArray<string>) => boolean
    (codes: ReadonlyArray<string>, value: unknown): boolean
  } = dual(2, (codes: ReadonlyArray<string>, value: unknown): boolean =>
    A.isArray(value) ? A.every(value, (element) => isCode(codes, element)) : A.some(codes, (code) => code === value)
  )
  const isOwn = (value: unknown): boolean =>
    ofItsType(value) &&
    O.match(property.definition.options, { onNone: () => true, onSome: (codes) => isCode(codes, value) })
  // The table's value is the row's own only where no value type reads it: there an own value is an `A`. A property read
  // through its value type has no table value that is an `A` (a Day is not the instant held), so the screen's words,
  // typed by what the row holds, never receive one.
  const isHeld: P.Refinement<unknown, A> = (value): value is A => !reader.reads && isOwn(value)
  // A named cell's and a value type's words are said of the table's value, each behind its own schema's guard.
  const ofOwn =
    (say: (value: unknown) => O.Option<string>) =>
    (value: unknown): O.Option<string> =>
      isOwn(value) ? say(value) : O.none()
  // The screen's words, else the named cell's, else the value type's (a category's), else the floor's where its data
  // type says a value in words (a yes or no).
  const words = O.firstSomeOf([
    O.map(
      O.fromUndefinedOr(override.words),
      (say) =>
        (value: unknown): O.Option<string> =>
          isHeld(value) ? O.some(say(value)) : O.none()
    ),
    named.pipe(
      O.flatMap((entry) => entry.words),
      O.map(ofOwn)
    ),
    byType.pipe(
      O.flatMap((entry) => entry.words),
      O.map(ofOwn)
    ),
    kit.wordsByDataType(tag)
  ])
  const format = O.fromUndefinedOr(override.format)
  // Absence and a blank value are said alike whatever draws the value. The value is the table's (`value`): a held value
  // its value type reads (a catalog day held as an instant) is drawn as what it reads as.
  const present: {
    (drawValue: (value: unknown) => Drawn): (row: Row) => Drawn
    (row: Row, drawValue: (value: unknown) => Drawn): Drawn
  } = dual(2, (row: Row, drawValue: (value: unknown) => Drawn): Drawn =>
    O.match(reader.value(row), {
      onNone: () => (required ? Drawn.Missing() : Drawn.Blank()),
      onSome: (value) => (isBlank(O.some(value)) ? Drawn.Blank() : drawValue(value))
    })
  )
  const drawAs: {
    (rule: ValueFormat, reading: ReaderSettings): (row: Row) => Drawn
    (row: Row, rule: ValueFormat, reading: ReaderSettings): Drawn
  } = dual(3, (row: Row, rule: ValueFormat, reading: ReaderSettings): Drawn =>
    present(row, (value) =>
      isOwn(value) ? drawFormatted({ tag, value }, rule, rowContext(row, reading)) : Drawn.Mismatch({ expected: tag })
    )
  )
  const previewAs: {
    (rule: ValueFormat, reading: ReaderSettings): (row: Row) => O.Option<string>
    (row: Row, rule: ValueFormat, reading: ReaderSettings): O.Option<string>
  } = dual(3, (row: Row, rule: ValueFormat, reading: ReaderSettings): O.Option<string> =>
    reader.value(row).pipe(
      O.filter((value) => !isBlank(O.some(value)) && isOwn(value)),
      O.flatMap((value) => Result.getSuccess(printFormatted({ tag, value }, rule, rowContext(row, reading))))
    )
  )
  // An override's cell reads the row as it is held (`get`), once the table's reading of it is of the column's type; a
  // named cell draws the table's value, and reads of the row only the fields it declares.
  const draw: {
    (reading: ReaderSettings): (row: Row) => Drawn
    (row: Row, reading: ReaderSettings): Drawn
  } = dual(2, (row: Row, reading: ReaderSettings): Drawn =>
    O.match(cell, {
      onSome: (own) =>
        present(row, (value) =>
          isOwn(value)
            ? O.match(reader.get(row), {
                onNone: () => Drawn.Mismatch({ expected: tag }),
                onSome: (held) =>
                  Drawn.Shown({
                    element: React.createElement(own, { value: held, property, row, formatters: reading.formatters })
                  })
              })
            : Drawn.Mismatch({ expected: tag })
        ),
      onNone: () =>
        O.match(named, {
          onSome: (entry) =>
            present(row, (value) =>
              isOwn(value) ? entry.draw(value, property, row, reading.formatters) : Drawn.Mismatch({ expected: tag })
            ),
          onNone: () =>
            O.match(format, {
              onSome: (rule) => drawAs(row, rule, reading),
              onNone: () =>
                present(row, (value) =>
                  O.match(byType, {
                    onNone: () => kit.drawByDataType(tag, value, property, reading.formatters),
                    onSome: (entry) => entry.draw(value, property, kit.byDataType, reading.formatters)
                  })
                )
            })
        })
    })
  )
  const drawTotal: {
    (
      as: PropertyTypeKind,
      rule: O.Option<ValueFormat>,
      unit: O.Option<string>,
      reading: ReaderSettings
    ): (value: unknown) => Drawn
    (
      value: unknown,
      as: PropertyTypeKind,
      rule: O.Option<ValueFormat>,
      unit: O.Option<string>,
      reading: ReaderSettings
    ): Drawn
  } = dual(
    5,
    (
      value: unknown,
      as: PropertyTypeKind,
      rule: O.Option<ValueFormat>,
      unit: O.Option<string>,
      reading: ReaderSettings
    ): Drawn =>
      rule.pipe(
        O.orElse(() => format),
        O.match({
          onSome: (found) => drawTotalFormatted({ tag: as, value }, found, unit, reading),
          onNone: () => {
            // The column read as the data type the total is drawn as, its name and label kept.
            const floor = () =>
              kit.drawByDataType(
                as,
                value,
                as === tag
                  ? property
                  : O.match(drawnAs(as), {
                      onNone: () => property,
                      onSome: (dataType) => ({
                        name: property.name,
                        definition: PropertyDefinition.make(Struct.assign(property.definition, { dataType }))
                      })
                    }),
                reading.formatters
              )
            return as !== tag
              ? floor()
              : O.match(byType, {
                  onNone: floor,
                  onSome: (entry) => {
                    const drawn = entry.draw(value, property, kit.byDataType, reading.formatters)
                    if (!Drawn.$is("Mismatch")(drawn)) return drawn
                    // A total its value type refuses: the entry's total cell, else the floor.
                    const total = entry.drawTotal(value, property, reading.formatters)
                    return Drawn.$is("Mismatch")(total) ? floor() : total
                  }
                })
          }
        })
      )
  )
  const drawValue: {
    (rule: O.Option<ValueFormat>, unit: O.Option<string>, reading: ReaderSettings): (value: unknown) => Drawn
    (value: unknown, rule: O.Option<ValueFormat>, unit: O.Option<string>, reading: ReaderSettings): Drawn
  } = dual(4, (value: unknown, rule: O.Option<ValueFormat>, unit: O.Option<string>, reading: ReaderSettings): Drawn =>
    isBlank(O.some(value))
      ? Drawn.Blank()
      : !isOwn(value)
        ? Drawn.Mismatch({ expected: tag })
        : rule.pipe(
            O.orElse(() => format),
            O.match({
              onSome: (found) => drawFormatted({ tag, value }, found, { ...reading, sibling: () => unit }),
              onNone: () => {
                // The cell the column draws with when no override's cell does: the same as `draw`.
                const ownCell = () =>
                  O.match(byType, {
                    onNone: () => kit.drawByDataType(tag, value, property, reading.formatters),
                    onSome: (entry) => entry.draw(value, property, kit.byDataType, reading.formatters)
                  })
                // The column's own cell may read the row, so its words stand in for it (a code reads in its owner's words).
                return !drawsItself
                  ? ownCell()
                  : words.pipe(
                      O.flatMap((say) => say(value)),
                      O.match({
                        onSome: (text) => Drawn.Shown({ element: React.createElement(React.Fragment, null, text) }),
                        onNone: ownCell
                      })
                    )
              }
            })
          )
  )
  return {
    property,
    // The screen's label, else the property's title, else a label made from its name.
    ...O.match(O.fromUndefinedOr(override.label), {
      onNone: () => ({
        label: PropertyLabel.match(propertyLabel(property.definition, PropertyApiName.make(property.name)), {
          Titled: ({ title }) => title,
          Named: ({ name }) => defaultLabel(name)
        })
      }),
      onSome: (label) => ({ label })
    }),
    access: override.edit === true ? ColumnAccess.Enum.Edits : ColumnAccess.Enum.Reads,
    draw,
    format,
    writes: drawsItself
      ? O.none()
      : O.orElse(format, () =>
          O.match(byType, {
            onNone: () => kit.writesByDataType(tag),
            onSome: (entry) => (O.isSome(entry.offers) ? entry.writes : kit.writesByDataType(tag))
          })
        ),
    drawAs,
    previewAs,
    drawTotal,
    drawValue,
    formats: [],
    filters: kept.filters,
    metrics: kept.metrics,
    groupings: kept.groupings,
    words,
    sortable: orderable[tag],
    from: levelsOf(offersLevel, drawsItself, format, override.without),
    problems
  }
})

/**
 * Resolves one named property of a metadata value, its override typed by `Row[K]` with absence removed.
 *
 * @category constructors
 */
export const resolve: {
  /**
   * Data-last: the metadata, the property's name and the override first, for a pipe from the kit.
   *
   * **Example** (Give a column the screen's label)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { resolve } from "@inventory/data-table/Resolve.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) => pipe(floorKit, resolve(found, "sku", { label: "Code" })).label) // => Result.succeed("Code")
   * ```
   */
  <Row, K extends ColumnName<Row>>(
    metadata: Metadata<Row>,
    name: K,
    override: Override<Row, Present<Row[K]>>
  ): (kit: Kit) => ResolvedColumn<Row>
  /**
   * Data-first: the kit, the metadata, the property's name and the override.
   *
   * **Example** (A label made from the property's name)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { resolve } from "@inventory/data-table/Resolve.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) => resolve(floorKit, found, "name", {}).label) // => Result.succeed("Name")
   * ```
   */
  <Row, K extends ColumnName<Row>>(
    kit: Kit,
    metadata: Metadata<Row>,
    name: K,
    override: Override<Row, Present<Row[K]>>
  ): ResolvedColumn<Row>
} = dual(
  4,
  <Row, K extends ColumnName<Row>>(
    kit: Kit,
    metadata: Metadata<Row>,
    name: K,
    override: Override<Row, Present<Row[K]>>
  ): ResolvedColumn<Row> => resolveReader(kit, metadata.properties[name], override)
)
