/**
 * Resolution: one column from a property, at three levels, most specific first: the screen's override of the
 * property, the value type's entry, the data type's floor.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import * as React from "react"

import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { GroupByKind, PropertyMetricKind } from "../core/Aggregation/Aggregation.model.ts"
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { ValueTypeApiName } from "../core/Identifier/Identifier.model.ts"
import { isValueOf } from "../core/Property/Property.behavior.ts"
import type { PropertyType } from "../core/Property/Property.model.ts"
import type { CellProps, Component, Kit } from "./Kit.ts"
import { Drawn } from "./Kit.ts"
import { defaultLabel } from "./Label.rules.ts"
import type { ColumnName, Metadata, Present, PropertyDescription, PropertyReader } from "./Metadata.ts"
import type { FilterInput } from "./Offers.ts"

const $I = $ScratchpadId.create("experiments/data-table/table/Resolve")

/**
 * The three levels of the match, most specific first.
 *
 * @category models
 * @since 0.0.0
 */
export const Level = LiteralKit(["Property", "ValueType", "DataType"]).pipe(
  $I.annoteSchema("Level", { description: "Which level of the match gave a part of a column." })
)

/**
 * Runtime type of {@link Level}.
 *
 * @category models
 * @since 0.0.0
 */
export type Level = typeof Level.Type

/**
 * Companion namespace for {@link Level}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Level {
  /**
   * Encoded form of {@link Level}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof Level.Encoded
}

/**
 * What an override may take away. It can never add an offer, so it can never offer what the policy forbids.
 *
 * @category models
 * @since 0.0.0
 */
export interface Removals {
  readonly filters?: ReadonlyArray<FilterInput>
  readonly metrics?: ReadonlyArray<PropertyMetricKind>
  readonly groupings?: ReadonlyArray<GroupByKind>
}

// PROVISIONAL (asked of Benjamin): an override's cell receives the row as well as its value, so one screen can draw a
// quantity with the unit beside it in the row ("3,911 BX"). A value type's and the floor's cells stay row-free: they
// are said once for every row that holds the value. A different answer changes this interface and `resolveReader`.
/**
 * What an override's cell receives: its value, its property, and the whole row, typed.
 *
 * @category models
 * @since 0.0.0
 */
export interface OverrideCellProps<Row, A> extends CellProps<A> {
  readonly row: Row
}

/**
 * One property's override on one screen: a heading, a cell typed by the present value and the row, and offers
 * removed.
 *
 * @category models
 * @since 0.0.0
 */
export interface Override<Row, A> {
  readonly label?: string
  readonly cell?: Component<OverrideCellProps<Row, A>>
  readonly without?: Removals
}

/**
 * A problem the resolution found in a column. Every resolved column's list is tested to be empty.
 *
 * @category models
 * @since 0.0.0
 */
export type ColumnProblem = Data.TaggedEnum<{
  /** The property names a value type the kit has on another data type: the floor drew it instead. */
  ValueTypeOnOtherDataType: {
    readonly identity: ValueTypeApiName
    readonly entry: PropertyTypeKind
    readonly property: PropertyTypeKind
  }
  /**
   * PROVISIONAL (asked of Benjamin): the column holds a value its floor cell cannot draw as its own: a value with its
   * own value type's entry below the top (a vendor's unit cost), or a list or a group of fields inside a list or a
   * group (drawn as a count, or as "not shown"). Said here until it is decided how a nested value reads.
   */
  NestedNotDrawn: { readonly path: ReadonlyArray<string> }
}>

/**
 * Constructors and matchers of {@link ColumnProblem}.
 *
 * @category constructors
 * @since 0.0.0
 */
export const ColumnProblem = Data.taggedEnum<ColumnProblem>()

/**
 * A column as the primitives read it: a plain value, its row type the only parameter. `from` says which level gave
 * the cell and which gave the offers.
 *
 * @category models
 * @since 0.0.0
 */
export interface ResolvedColumn<Row> {
  readonly property: PropertyDescription
  readonly label: string
  readonly draw: (row: Row) => Drawn
  readonly filters: ReadonlyArray<FilterInput>
  readonly metrics: ReadonlyArray<PropertyMetricKind>
  readonly groupings: ReadonlyArray<GroupByKind>
  readonly from: { readonly cell: Level; readonly offers: Level }
  readonly problems: ReadonlyArray<ColumnProblem>
}

// The first place inside a column's type that the floor's list or fields cell cannot draw as its own, by path.
const nestedNotDrawn = (kit: Kit, type: PropertyType, path: ReadonlyArray<string>): O.Option<ReadonlyArray<string>> => {
  const entryOf = (identity: O.Option<ValueTypeApiName>) =>
    O.flatMap(identity, (found) => HashMap.get(kit.byValueType, found))
  const container = (inner: PropertyType) => inner.type === "Array" || inner.type === "Struct"
  return type.type === "Array"
    ? type.elementValueTypeApiName.pipe(entryOf, O.isSome) || container(type.elementType)
      ? O.some(A.append(path, "[]"))
      : nestedNotDrawn(kit, type.elementType, A.append(path, "[]"))
    : type.type === "Struct"
      ? A.findFirst(type.fields, (field) => {
          const at = A.append(path, field.apiName)
          return field.valueTypeApiName.pipe(entryOf, O.isSome) || container(field.dataType)
            ? O.some(at)
            : nestedNotDrawn(kit, field.dataType, at)
        })
      : O.none()
}

const removing = <N extends string>(names: ReadonlyArray<N>, removed: ReadonlyArray<N> | undefined): Array<N> => {
  const gone = O.getOrElse(O.fromUndefinedOr(removed), (): ReadonlyArray<N> => [])
  return A.filter(names, (name) => !A.contains(gone, name))
}

/**
 * Resolves one column. Total: every path ends in a `Drawn`, and the floor is a record over every data type, so
 * nothing is left unhandled. Lazy: a draw calls only the level that won. Generic in `A`, so an override's cell is
 * called with exactly what the reader gives.
 *
 * **Details**
 *
 * An absent value is `Blank` where the property may be absent, and `Missing` where it is required. A present value
 * is held to the property's data type all the way down before any cell receives it, an override's cell too: what
 * fails is a `Mismatch`, never drawn as if it fitted.
 *
 * @category constructors
 */
export const resolveReader: {
  <Row, A>(reader: PropertyReader<Row, A>, override: Override<Row, A>): (kit: Kit) => ResolvedColumn<Row>
  <Row, A>(kit: Kit, reader: PropertyReader<Row, A>, override: Override<Row, A>): ResolvedColumn<Row>
} = dual(3, <Row, A>(kit: Kit, reader: PropertyReader<Row, A>, override: Override<Row, A>): ResolvedColumn<Row> => {
  const property: PropertyDescription = { name: reader.name, definition: reader.definition }
  const tag = property.definition.dataType.type
  const found = O.flatMap(property.definition.valueTypeApiName, (identity) => HashMap.get(kit.byValueType, identity))
  const byType = O.filter(found, (entry) => entry.type.dataType === tag)
  const problems = A.appendAll(
    O.match(found, {
      onNone: (): ReadonlyArray<ColumnProblem> => [],
      onSome: (entry) =>
        entry.type.dataType === tag
          ? []
          : A.map(O.toArray(property.definition.valueTypeApiName), (identity) =>
              ColumnProblem.ValueTypeOnOtherDataType({ identity, entry: entry.type.dataType, property: tag })
            )
    }),
    A.map(O.toArray(nestedNotDrawn(kit, property.definition.dataType, [property.name])), (path) =>
      ColumnProblem.NestedNotDrawn({ path })
    )
  )
  const typeOffers = O.flatMap(byType, (entry) => entry.offers)
  const lower = O.getOrElse(typeOffers, () => kit.offersByDataType(tag))
  const cell = override.cell
  const required = property.definition.presence === "Required"
  const ofItsType = isValueOf(property.definition.dataType)
  const draw = (row: Row): Drawn =>
    O.match(reader.get(row), {
      onNone: () => (required ? Drawn.Missing() : Drawn.Blank()),
      onSome: (value) =>
        cell !== undefined
          ? ofItsType(value)
            ? Drawn.Shown({ element: React.createElement(cell, { value, property, row }) })
            : Drawn.Mismatch({ expected: tag })
          : O.match(byType, {
              onNone: () => kit.drawByDataType(tag, value, property),
              onSome: (entry) => entry.draw(value, property, kit.byDataType)
            })
    })
  return {
    property,
    label: O.getOrElse(O.fromUndefinedOr(override.label), () =>
      O.getOrElse(property.definition.displayName, () => defaultLabel(property.name))
    ),
    draw,
    filters: removing(lower.filters, override.without?.filters),
    metrics: removing(lower.metrics, override.without?.metrics),
    groupings: removing(lower.groupings, override.without?.groupings),
    from: {
      // A value type made known without an entry is drawn by the floor's cell (through its schema's guard).
      cell: cell !== undefined ? "Property" : O.isSome(typeOffers) ? "ValueType" : "DataType",
      offers: override.without !== undefined ? "Property" : O.isSome(typeOffers) ? "ValueType" : "DataType"
    },
    problems
  }
})

/**
 * Resolves one named property of a metadata value, its override typed by `Row[K]` with absence removed.
 *
 * @category constructors
 * @since 0.0.0
 */
export const resolve: {
  <Row, K extends ColumnName<Row>>(
    metadata: Metadata<Row>,
    name: K,
    override: Override<Row, Present<Row[K]>>
  ): (kit: Kit) => ResolvedColumn<Row>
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
