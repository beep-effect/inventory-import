/**
 * Groups of held rows, pure: which columns may group rows (a list and a group of fields never may), the key one row
 * has at one level, and the tree of groups, nested in the order chosen, each with its count and subtotals. Every row
 * falls in exactly one group at each level, so the counts add up to the rows at every level.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GroupByKind } from "@beep/table-schema/Aggregation"
import { GroupingNotAllowed, allowedGroupings } from "@beep/table-schema/AggregationPolicy"
import { UnknownProperty } from "@beep/table-schema/FilterPolicy"
import type { GroupLevel, GroupPath } from "@beep/table-schema/Group"
import { GroupedValue } from "@beep/table-schema/Group"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyByName } from "@beep/table-schema/Property"
import { operandCodec } from "@beep/table-schema/PropertyBehavior"
import type { Refusal } from "@beep/table-schema/QueryRefused"
import type { ColumnTotal } from "@beep/table-schema/Totals"
import { GroupNode } from "@beep/table-schema/Totals"

import { sameInItsUnit } from "./Calculate.rules.ts"
import type { Held } from "./Facet.rules.ts"
import type { PropertyReader } from "./Metadata.rules.ts"
import { groupOrder, isBlankFor, sortable } from "./Order.rules.ts"

type Grouped<A> = Result.Result<A, A.NonEmptyReadonlyArray<Refusal>>

// -----------------------------------------------------------------------------
// Which columns group
// -----------------------------------------------------------------------------

/**
 * Whether a column may group rows: it offers the exact grouping, which the kit gives only where its data type's policy
 * row allows it, read by its tag (a list of text is a list, never its element: decision no-grouping-by-a-list-column).
 * The Group menu, a heading's "Group by", the address and the source all ask this.
 *
 * @category predicates
 */
export const groups = (column: { readonly groupings: ReadonlyArray<GroupByKind> }): boolean =>
  A.contains(column.groupings, "Exact")

/**
 * The names of the columns that may group rows, in the table's order.
 *
 * @category getters
 */
export const groupableColumns = (
  columns: ReadonlyArray<{
    readonly property: { readonly name: string }
    readonly groupings: ReadonlyArray<GroupByKind>
  }>
): ReadonlyArray<string> => A.map(A.filter(columns, groups), (column) => column.property.name)

// -----------------------------------------------------------------------------
// A row's key at one level
// -----------------------------------------------------------------------------

/**
 * A group's key as text: the value as the wire carries it, then its unit after a space ("10 BX"); Not set the empty
 * text, which no value has (an empty text is a blank). The view's closed groups and the address name a group this way.
 *
 * @category getters
 */
export const groupedValueText: (key: GroupedValue) => string = GroupedValue.match({
  Value: ({ value, unit }) => {
    const text = P.isString(value) ? value : String(value)
    return O.match(unit, { onNone: () => text, onSome: (found) => `${text} ${found}` })
  },
  NotSet: () => ""
})

/**
 * A group's path: the texts of every key above it, outermost first, then its own key's.
 *
 * @category getters
 */
export const pathOf: {
  /**
   * Data-last: the group's own key first, for a pipe from the keys above it.
   *
   * **Example** (A top-level Not set group)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { GroupedValue } from "@beep/table-schema/Group"
   * import { pathOf } from "@inventory/data-table/Group.rules"
   *
   * pipe([], pathOf(GroupedValue.cases.NotSet.make({}))) // => [""]
   * ```
   */
  (key: GroupedValue): (above: ReadonlyArray<string>) => GroupPath
  /**
   * Data-first: the keys above the group and its own key.
   *
   * **Example** (Not set under a group)
   *
   * ```ts
   * import { GroupedValue } from "@beep/table-schema/Group"
   * import { pathOf } from "@inventory/data-table/Group.rules"
   *
   * pathOf(["Bolts"], GroupedValue.cases.NotSet.make({})) // => ["Bolts", ""]
   * ```
   */
  (above: ReadonlyArray<string>, key: GroupedValue): GroupPath
} = dual(2, (above: ReadonlyArray<string>, key: GroupedValue): GroupPath => A.append(above, groupedValueText(key)))

// A sibling's text, as a format reads a unit: a present text that is not empty.
const textOf = (value: O.Option<unknown>): O.Option<string> =>
  O.flatMap(value, (found) => (P.isString(found) ? O.liftPredicate(found, Str.isNonEmpty) : O.none()))

/**
 * How one level reads a row: its own value (none when blank, as a calculation reads it), the unit beside it, and the
 * order its groups come in.
 *
 * @category models
 */
export interface LevelReader<Row> {
  readonly property: PropertyApiName
  readonly valueOf: (row: Row) => O.Option<unknown>
  readonly unitOf: (row: Row) => O.Option<string>
  readonly equals: Equivalence.Equivalence<unknown>
  readonly order: Order.Order<unknown>
  readonly encode: (value: unknown) => O.Option<GroupedValue>
}

const readerOf: {
  (name: string): <Row>(held: Held<Row>) => O.Option<PropertyReader<Row, unknown>>
  <Row>(held: Held<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(held: Held<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(held.metadata.ordered, (reader) => reader.name === name)
)

const unknownProperty = (property: PropertyApiName): A.NonEmptyReadonlyArray<Refusal> =>
  A.of(UnknownProperty.make({ property: PropertyByName.make({ apiName: property }), operator: "IsNull" }))

/**
 * How one level reads the held rows, or why the rows cannot be grouped by its column: a column the table does not
 * have, or one whose data type's policy row allows no grouping (a list, a group of fields: `GroupingNotAllowed`).
 *
 * **Details**
 *
 * A value that is not the column's own (R30) is blank, so it falls in Not set and the counts still add up. The groups
 * come in the order of the column's groups (`groupOrder`: a code by the words shown, a yes or no with Yes first), Not set
 * last.
 *
 * @category constructors
 */
export const levelReader: {
  /**
   * Data-last: the level first, for a pipe from the held rows.
   *
   * **Example** (A column the table does not have is refused)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { GroupLevel } from "@beep/table-schema/Group"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { levelReader } from "@inventory/data-table/Group.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const level = GroupLevel.make({ property: PropertyApiName.make("colour") })
   * Result.map(metadata, (found) =>
   *   Result.isFailure(pipe({ rows: [], metadata: found, options: { locale: readerTags.english, search: [] } }, levelReader(level)))
   * ) // => Result.succeed(true)
   * ```
   */
  (level: GroupLevel): <Row>(held: Held<Row>) => Grouped<LevelReader<Row>>
  /**
   * Data-first: the held rows and the level.
   *
   * **Example** (Read the rows by their unit)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { GroupLevel } from "@beep/table-schema/Group"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { levelReader } from "@inventory/data-table/Group.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const level = GroupLevel.make({ property: PropertyApiName.make("unit") })
   * const reader = Result.flatMap(metadata, (found) =>
   *   levelReader({ rows: [], metadata: found, options: { locale: readerTags.english, search: [] } }, level)
   * )
   * pipe(reader, Result.getSuccess, O.map((found) => found.property)) // => O.some("unit")
   * ```
   */
  <Row>(held: Held<Row>, level: GroupLevel): Grouped<LevelReader<Row>>
} = dual(2, <Row>(held: Held<Row>, level: GroupLevel): Grouped<LevelReader<Row>> =>
  O.match(readerOf(held, level.property), {
    onNone: () => Result.fail(unknownProperty(level.property)),
    onSome: (reader) => {
      const type = reader.definition.dataType
      const allowed: ReadonlyArray<GroupByKind> = allowedGroupings[type.type]
      const scalar = sortable(type, held.options.locale)
      if (!A.contains(allowed, "Exact") || O.isNone(scalar)) {
        return Result.fail(
          A.of(
            GroupingNotAllowed.make({
              grouping: "Exact",
              property: PropertyByName.make({ apiName: level.property }),
              propertyType: type.type,
              allowed
            })
          )
        )
      }
      const unitReader = O.flatMap(level.unit, (unit) => readerOf(held, unit))
      if (O.isSome(level.unit) && O.isNone(unitReader)) return Result.fail(unknownProperty(level.unit.value))
      const blank = isBlankFor(scalar.value.is)
      const encode = S.encodeUnknownOption(operandCodec(type))
      return Result.succeed({
        property: level.property,
        valueOf: (row: Row) => {
          const value = reader.value(row)
          return blank(value) ? O.none() : value
        },
        unitOf: (row: Row) => O.flatMap(unitReader, (sibling) => textOf(sibling.value(row))),
        equals: scalar.value.equals,
        order: groupOrder(scalar.value.order, level.property, type, held.options),
        // One text for equal decimals (1.5 and 1.50 are one group, named once).
        encode: (value: unknown) =>
          O.map(encode(BigDecimal.isBigDecimal(value) ? BigDecimal.normalize(value) : value), (operand) =>
            GroupedValue.cases.Value.make({ value: operand, unit: O.none() })
          )
      })
    }
  })
)

// -----------------------------------------------------------------------------
// The tree
// -----------------------------------------------------------------------------

interface Bucket<Row> {
  readonly value: O.Option<unknown>
  readonly unit: O.Option<string>
  readonly rows: ReadonlyArray<Row>
}

// Grouping by a column whose own format reads a unit from a sibling keys on the value and its unit together
// (the decision "a quantity groups by its value and unit", `sameInItsUnit` in `Calculate.rules.ts`, which
// Distinct reads too), so 10 EA and 10 BX are two groups, each a quantity in one unit, and their subtotals add like
// with like.
const sameBucket: {
  <Row>(bucket: Bucket<Row>, value: O.Option<unknown>, unit: O.Option<string>): (level: LevelReader<Row>) => boolean
  <Row>(level: LevelReader<Row>, bucket: Bucket<Row>, value: O.Option<unknown>, unit: O.Option<string>): boolean
} = dual(
  4,
  <Row>(level: LevelReader<Row>, bucket: Bucket<Row>, value: O.Option<unknown>, unit: O.Option<string>): boolean =>
    O.isNone(bucket.value)
      ? O.isNone(value)
      : O.isSome(value) &&
        sameInItsUnit(level.equals)({ value: bucket.value.value, unit: bucket.unit }, { value: value.value, unit })
)

// The rows of one level in buckets, each row in exactly one, the rows of a bucket in the order given.
const bucketsOf: {
  <Row>(rows: ReadonlyArray<Row>): (level: LevelReader<Row>) => ReadonlyArray<Bucket<Row>>
  <Row>(level: LevelReader<Row>, rows: ReadonlyArray<Row>): ReadonlyArray<Bucket<Row>>
} = dual(2, <Row>(level: LevelReader<Row>, rows: ReadonlyArray<Row>): ReadonlyArray<Bucket<Row>> =>
  A.reduce(rows, A.empty<Bucket<Row>>(), (buckets: ReadonlyArray<Bucket<Row>>, row): ReadonlyArray<Bucket<Row>> => {
    const value = level.valueOf(row)
    const unit = O.isSome(value) ? level.unitOf(row) : O.none<string>()
    return O.match(
      A.findFirstIndex(buckets, (bucket) => sameBucket(level, bucket, value, unit)),
      {
        onNone: (): ReadonlyArray<Bucket<Row>> => A.append(buckets, { value, unit, rows: A.of(row) }),
        onSome: (at) =>
          A.map(buckets, (bucket, index): Bucket<Row> =>
            index === at ? { ...bucket, rows: A.append(bucket.rows, row) } : bucket
          )
      }
    )
  })
)

// The column's order, then the unit's text; Not set after every value.
const bucketOrder = <Row>(level: LevelReader<Row>): Order.Order<Bucket<Row>> =>
  Order.combine(
    Order.mapInput(O.makeOrder(level.order), (bucket: Bucket<Row>) => bucket.value),
    Order.mapInput(O.makeOrder(Str.Order), (bucket: Bucket<Row>) => bucket.unit)
  )

const notSetLast = <Row>(level: LevelReader<Row>): Order.Order<Bucket<Row>> =>
  Order.combine(
    Order.mapInput(Order.Boolean, (bucket: Bucket<Row>) => O.isNone(bucket.value)),
    bucketOrder(level)
  )

const keyOf: {
  <Row>(bucket: Bucket<Row>): (level: LevelReader<Row>) => GroupedValue
  <Row>(level: LevelReader<Row>, bucket: Bucket<Row>): GroupedValue
} = dual(2, <Row>(level: LevelReader<Row>, bucket: Bucket<Row>): GroupedValue =>
  O.match(bucket.value, {
    onNone: () => GroupedValue.cases.NotSet.make({}),
    onSome: (value) =>
      O.match(level.encode(value), {
        onNone: () => GroupedValue.cases.NotSet.make({}),
        onSome: (key) =>
          GroupedValue.guards.Value(key) ? GroupedValue.cases.Value.make({ ...key, unit: bucket.unit }) : key
      })
  })
)

const collect = <A>(results: ReadonlyArray<Grouped<A>>): Grouped<ReadonlyArray<A>> => {
  const refused = A.flatten(A.getFailures(results))
  return A.isReadonlyArrayNonEmpty(refused) ? Result.fail(refused) : Result.succeed(A.getSuccesses(results))
}

/**
 * The groups of rows by each level in turn, outermost first: at each level a group for each value its rows hold (and
 * each unit beside it, PG1), Not set for the blank ones, in the order of the column's groups (`groupOrder`) with Not
 * set last; inside a group the next level's groups, or at the last level its rows' keys in the order given. Each group
 * carries its count and its subtotals, worked out by `subtotalsOf` over its rows. No level gives no groups.
 *
 * @category getters
 */
export const groupTree: {
  /**
   * Data-last: the levels, the subtotals and the row's key first, for a pipe from the rows.
   *
   * **Example** (No level gives no groups)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { groupTree } from "@inventory/data-table/Group.rules"
   *
   * const rows = [{ sku: "A" }, { sku: "B" }]
   * pipe(rows, groupTree([], () => Result.succeed([]), (row: { readonly sku: string }) => row.sku)) // => Result.succeed([])
   * ```
   */
  <Row>(
    levels: ReadonlyArray<LevelReader<Row>>,
    subtotalsOf: (rows: ReadonlyArray<Row>) => Grouped<ReadonlyArray<ColumnTotal>>,
    keyOfRow: (row: Row) => string
  ): (rows: ReadonlyArray<Row>) => Grouped<ReadonlyArray<GroupNode>>
  /**
   * Data-first: the rows, the levels, the subtotals and the row's key.
   *
   * **Example** (Group the rows by their unit)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { GroupLevel } from "@beep/table-schema/Group"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { groupTree, levelReader } from "@inventory/data-table/Group.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const rows = [
   *   { sku: "A", unit: "EA" },
   *   { sku: "B", unit: "EA" },
   *   { sku: "C", unit: "BX" }
   * ]
   * const level = GroupLevel.make({ property: PropertyApiName.make("unit") })
   * const tree = Result.flatMap(metadata, (found) =>
   *   Result.flatMap(levelReader({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, level), (reader) =>
   *     groupTree(rows, [reader], () => Result.succeed([]), (row) => row.sku)
   *   )
   * )
   * pipe(tree, Result.getSuccess, O.map(A.map((group) => group.count))) // => O.some([1, 2])
   * ```
   */
  <Row>(
    rows: ReadonlyArray<Row>,
    levels: ReadonlyArray<LevelReader<Row>>,
    subtotalsOf: (rows: ReadonlyArray<Row>) => Grouped<ReadonlyArray<ColumnTotal>>,
    keyOfRow: (row: Row) => string
  ): Grouped<ReadonlyArray<GroupNode>>
} = dual(
  4,
  <Row>(
    rows: ReadonlyArray<Row>,
    levels: ReadonlyArray<LevelReader<Row>>,
    subtotalsOf: (rows: ReadonlyArray<Row>) => Grouped<ReadonlyArray<ColumnTotal>>,
    keyOfRow: (row: Row) => string
  ): Grouped<ReadonlyArray<GroupNode>> => {
    const inner = A.drop(levels, 1)
    return O.match(A.head(levels), {
      onNone: (): Grouped<ReadonlyArray<GroupNode>> => Result.succeed([]),
      onSome: (level) => {
        const buckets = A.sort(bucketsOf(level, rows), notSetLast(level))
        return collect(
          A.map(buckets, (bucket) =>
            Result.flatMap(
              A.isReadonlyArrayNonEmpty(inner)
                ? groupTree(bucket.rows, inner, subtotalsOf, keyOfRow)
                : Result.succeed(A.empty<GroupNode>()),
              (children) =>
                Result.map(subtotalsOf(bucket.rows), (subtotals) =>
                  GroupNode.make({
                    property: level.property,
                    key: keyOf(level, bucket),
                    count: bucket.rows.length,
                    subtotals,
                    groups: children,
                    rows: A.isReadonlyArrayNonEmpty(inner) ? [] : A.map(bucket.rows, keyOfRow)
                  })
                )
            )
          )
        )
      }
    })
  }
)
