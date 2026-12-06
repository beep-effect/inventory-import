/**
 * How held rows are ordered and compared: one order and one equality per data type, text in the person's language,
 * and a sort over several keys with a blank last whichever way it runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import type * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import * as Formatters from "@beep/locale/Formatters"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import type { SharedValueKind } from "@beep/table-schema/DataTypeValues"
import type { PropertyOrdering } from "@beep/table-schema/Ordering"
import { orderable } from "@beep/table-schema/OrderingPolicy"
import { PropertyType } from "@beep/table-schema/Property"
import { isValue } from "@beep/table-schema/ValueBehavior"

import type { Metadata, PropertyReader } from "./Metadata.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { saidOf } from "./Said.rules.ts"

/**
 * Text in the person's language (decision text-sorts-in-the-persons-language): the reader's sort order from
 * `@beep/locale`, letters compared without case or accents, the digits in a name read as numbers, so "Item 2" comes
 * before "Item 10".
 *
 * **Example** (Order names as a person reads them)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { textOrder } from "./Order.rules.ts"
 *
 * A.sort(["Item 10", "item 2", "Árbol"], textOrder("en")) // => ["Árbol", "item 2", "Item 10"]
 * ```
 *
 * @category getters
 */
export const textOrder = (locale: LocaleTag): Order.Order<string> =>
  Formatters.make(Reader.make({ tag: locale, zone: DateTime.zoneMakeNamedUnsafe("UTC") })).sortOrder

// A sort puts No before Yes ascending, as a spreadsheet sorts FALSE before TRUE, and Yes first descending
// (decision a-yes-group-comes-first-and-a-sort-puts-no-first). Groups take the other order: `groupOrder`.
const booleanOrder: Order.Order<boolean> = Order.Boolean

/**
 * How one data type's decoded values are told apart: which values are its own, their order and their equality.
 *
 * @category models
 */
export interface Scalar {
  readonly is: P.Predicate<unknown>
  readonly order: Order.Order<unknown>
  readonly equals: Equivalence.Equivalence<unknown>
}

// A value that is not the data type's own never reaches `order` or `equals`: the interpreter reads it as a blank.
const scalar: {
  <A>(order: Order.Order<A>, equals: (self: A, that: A) => boolean): (is: P.Refinement<unknown, A>) => Scalar
  <A>(is: P.Refinement<unknown, A>, order: Order.Order<A>, equals: (self: A, that: A) => boolean): Scalar
} = dual(
  3,
  <A>(is: P.Refinement<unknown, A>, order: Order.Order<A>, equals: (self: A, that: A) => boolean): Scalar => ({
    is,
    order: Order.make((self, that) => (is(self) && is(that) ? order(self, that) : 0)),
    equals: (self, that) => is(self) && is(that) && equals(self, that)
  })
)

const same: {
  <A>(that: A): (self: A) => boolean
  <A>(self: A, that: A): boolean
} = dual(2, <A>(self: A, that: A): boolean => self === that)

// The order and equality of each scalar data type over its decoded values. A decimal is never read as a float, a long
// is a bigint, a day compares as its `YYYY-MM-DD` text, an instant by its time; text orders in the person's language
// and is equal only when it is the same text (a code).
const scalars = (locale: LocaleTag): { readonly [T in SharedValueKind]: Scalar } => ({
  Boolean: scalar(isValue.Boolean, booleanOrder, same),
  Byte: scalar(isValue.Byte, Order.Number, same),
  Short: scalar(isValue.Short, Order.Number, same),
  Integer: scalar(isValue.Integer, Order.Number, same),
  Long: scalar(isValue.Long, Order.BigInt, same),
  Float: scalar(isValue.Float, Order.Number, same),
  Double: scalar(isValue.Double, Order.Number, same),
  Decimal: scalar(isValue.Decimal, BigDecimal.Order, BigDecimal.Equivalence),
  String: scalar(isValue.String, textOrder(locale), same),
  Date: scalar(isValue.Date, Order.String, same),
  Timestamp: scalar(isValue.Timestamp, DateTime.Order, DateTime.Equivalence)
})

/**
 * The order and equality of a property type's values, or none for a type with no order of its own (a list, a group
 * of fields).
 *
 * @category getters
 */
export const sortable: {
  /**
   * Data-last: the person's language first, for a pipe from the property type.
   *
   * **Example** (A list has no order of its own)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { ArrayType } from "@beep/table-schema/Property"
   * import { sortable } from "@inventory/data-table/Order.rules"
   *
   * pipe(ArrayType.make({ elementType: StringType.make({}) }), sortable("en"), O.isNone) // => true
   * ```
   */
  (locale: LocaleTag): (type: PropertyType) => O.Option<Scalar>
  /**
   * Data-first: the property type and the person's language.
   *
   * **Example** (Whole numbers are equal by value)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { sortable } from "@inventory/data-table/Order.rules"
   *
   * O.map(sortable(IntegerType.make({}), "en"), (scalar) => scalar.equals(2, 2)) // => O.some(true)
   * ```
   */
  (type: PropertyType, locale: LocaleTag): O.Option<Scalar>
} = dual(2, (type: PropertyType, locale: LocaleTag): O.Option<Scalar> =>
  PropertyType.guards.Array(type) || PropertyType.guards.Struct(type) || !orderable[type.type]
    ? O.none()
    : O.some(scalars(locale)[type.type])
)

/**
 * The order of a property type's values, or none for a type a sort cannot key on (a list, a group of fields).
 *
 * @category getters
 */
export const valueOrder: {
  /**
   * Data-last: the person's language first, for a pipe from the property type.
   *
   * **Example** (Whole numbers in ascending order)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { valueOrder } from "@inventory/data-table/Order.rules"
   *
   * pipe(IntegerType.make({}), valueOrder("en"), O.map((order) => order(1, 2))) // => O.some(-1)
   * ```
   */
  (locale: LocaleTag): (type: PropertyType) => O.Option<Order.Order<unknown>>
  /**
   * Data-first: the property type and the person's language.
   *
   * **Example** (No sort on a list)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { ArrayType } from "@beep/table-schema/Property"
   * import { valueOrder } from "@inventory/data-table/Order.rules"
   *
   * O.isNone(valueOrder(ArrayType.make({ elementType: StringType.make({}) }), "en")) // => true
   * ```
   */
  (type: PropertyType, locale: LocaleTag): O.Option<Order.Order<unknown>>
} = dual(2, (type: PropertyType, locale: LocaleTag): O.Option<Order.Order<unknown>> =>
  O.map(sortable(type, locale), (found) => found.order)
)

// A blank is a missing value (a missing key, null or `None`, which the reader removes), an empty text or an empty list
// (decision a-blank-is-missing-empty-text-or-an-empty-list), as the Items page's SQL reads one (`IS NULL OR = ''`):
// a row with no tags is blank under Tags. Text of only spaces is not blank. What a blank does is decided apart: it
// sorts last both ways, "is not" keeps it, a calculation skips it.
/**
 * Whether a value a row holds is blank: absent, empty text or an empty list.
 *
 * @category predicates
 */
export const isBlank = (value: O.Option<unknown>): boolean =>
  O.match(value, {
    onNone: () => true,
    onSome: (present) =>
      (P.isString(present) && Str.isEmpty(present)) || (A.isArray(present) && A.isReadonlyArrayEmpty(present))
  })

// A value that is not its column's own (it fails the data type's guard: 21.5 in a whole-number column, a decimal held
// as text) is said in its cell as a mismatch and read as blank by the whole interpreter (decision
// a-value-not-its-columns-own-is-said-in-its-cell-and-read-as-blank): no comparison matches it, the sort puts it last
// both ways, and "is not set" keeps it, so the row stays visible and counted.
/**
 * Whether a value a row holds is blank for a column whose own values `is` admits: blank as {@link isBlank} says, or
 * not one of the column's own values.
 *
 * @category predicates
 */
export const isBlankFor =
  (is: P.Predicate<unknown>) =>
  (value: O.Option<unknown>): boolean =>
    isBlank(value) || O.exists(value, (present) => !is(present))

// One sort key over rows: its value read and held to the data type (anything else reads as a blank), a blank after
// every value in both directions (decision a-blank-sorts-last-both-ways), the value order flipped for `Desc` only.
const keyOrder: {
  (order: Order.Order<unknown>, descending: boolean): <Row>(read: (row: Row) => O.Option<unknown>) => Order.Order<Row>
  <Row>(read: (row: Row) => O.Option<unknown>, order: Order.Order<unknown>, descending: boolean): Order.Order<Row>
} = dual(
  3,
  <Row>(read: (row: Row) => O.Option<unknown>, order: Order.Order<unknown>, descending: boolean): Order.Order<Row> =>
    Order.make((self, that) => {
      const left = read(self)
      const right = read(that)
      return O.isNone(left)
        ? O.isNone(right)
          ? 0
          : 1
        : O.isNone(right)
          ? -1
          : descending
            ? order(right.value, left.value)
            : order(left.value, right.value)
    })
)

/**
 * The owner's words for a column of codes, as the sort reads them: the property, and the words of one of its values
 * (none for a value that is not one of its codes).
 *
 * @category models
 */
export interface CodeWords {
  readonly property: string
  readonly say: (value: unknown) => O.Option<string>
}

/**
 * How the sort reads text: the person's language, and the words of each column of codes.
 *
 * @category models
 */
export interface OrderReading {
  readonly locale: LocaleTag
  readonly words?: ReadonlyArray<CodeWords> | undefined
}

/**
 * The words the sort reads for a table's columns of codes: every named column that gives its owner's words.
 *
 * @category constructors
 */
export const codeWordsOf = <Row>(table: {
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
}): ReadonlyArray<CodeWords> =>
  A.flatMap(table.columns, (column) =>
    O.match(column.words, {
      onNone: A.empty<CodeWords>,
      onSome: (say) => A.of({ property: column.property.name, say })
    })
  )

/**
 * The order of one column's values: a column of codes (text) by the words shown, compared as other text in the
 * person's language (decision a-code-sorts-by-the-words-shown), a code with no words by its stored value; any other
 * column in its own order, whatever words it is given (a number, a yes or no, a day). The sort, the facets' lists and
 * the groups all read it, so a list of values and the rows sort alike.
 *
 * @category combinators
 */
export const shownOrder: {
  /**
   * Data-last: the column's name, type and reading first, for a pipe from the type's own order.
   *
   * **Example** (A number keeps its own order)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { shownOrder, valueOrder } from "@inventory/data-table/Order.rules"
   *
   * const quantity = IntegerType.make({})
   * O.map(valueOrder(quantity, "en"), (own) => pipe(own, shownOrder("qty", quantity, { locale: "en" }))(2, 1)) // => O.some(1)
   * ```
   */
  (name: string, type: PropertyType, reading: OrderReading): (own: Order.Order<unknown>) => Order.Order<unknown>
  /**
   * Data-first: the type's own order and the column's name, type and reading.
   *
   * **Example** (Text with no words sorts as text)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { shownOrder, valueOrder } from "@inventory/data-table/Order.rules"
   *
   * const name = StringType.make({})
   * O.map(valueOrder(name, "en"), (own) => shownOrder(own, "name", name, { locale: "en" })("bolt", "nut")) // => O.some(-1)
   * ```
   */
  (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown>
} = dual(
  4,
  (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown> =>
    O.match(
      O.fromUndefinedOr(reading.words).pipe(
        O.filter(() => PropertyType.guards.String(type)),
        O.flatMap(A.findFirst((entry) => entry.property === name))
      ),
      {
        onNone: () => own,
        onSome: (entry) =>
          Order.mapInput(
            textOrder(reading.locale),
            (value: unknown) => saidOf({ words: O.some(entry.say) }, value).text
          )
      }
    )
)

/**
 * The order of one column's groups: a yes or no puts the Yes group first (decision
 * a-yes-group-comes-first-and-a-sort-puts-no-first), though its sort puts No first; any other column's groups come in
 * the order the column sorts by ({@link shownOrder}). Not set follows every group whatever the order.
 *
 * **Example** (Group a yes or no with Yes first)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { BooleanType } from "@beep/table-schema/DataType"
 * import { groupOrder, valueOrder } from "./Order.rules.ts"
 *
 * const type = BooleanType.make({})
 * const own = O.getOrThrow(valueOrder(type, "en"))
 * A.sort([false, true], groupOrder(own, "isActive", type, { locale: "en" })) // => [true, false]
 * ```
 *
 * @category combinators
 */
export const groupOrder: {
  /**
   * Data-last: the column's name, type and reading first, for a pipe from the type's own order.
   *
   * **Example** (The Yes group comes first)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { BooleanType } from "@beep/table-schema/DataType"
   * import { groupOrder, valueOrder } from "@inventory/data-table/Order.rules"
   *
   * const tracked = BooleanType.make({})
   * O.map(valueOrder(tracked, "en"), (own) => pipe(own, groupOrder("lotTracked", tracked, { locale: "en" }))(true, false)) // => O.some(-1)
   * ```
   */
  (name: string, type: PropertyType, reading: OrderReading): (own: Order.Order<unknown>) => Order.Order<unknown>
  /**
   * Data-first: the type's own order and the column's name, type and reading.
   *
   * **Example** (Number groups come in the column's order)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { groupOrder, valueOrder } from "@inventory/data-table/Order.rules"
   *
   * const quantity = IntegerType.make({})
   * O.map(valueOrder(quantity, "en"), (own) => groupOrder(own, "qty", quantity, { locale: "en" })(1, 2)) // => O.some(-1)
   * ```
   */
  (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown>
} = dual(
  4,
  (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown> =>
    PropertyType.guards.Boolean(type) ? Order.flip(own) : shownOrder(own, name, type, reading)
)

const readerOf: {
  (name: string): <Row>(metadata: Metadata<Row>) => O.Option<PropertyReader<Row, unknown>>
  <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name)
)

/**
 * The order of rows by a list of sort keys, the first deciding and each later one breaking ties. A column of codes is
 * ordered by its owner's words. A key on a property the metadata does not have, or of a type that cannot sort, is
 * left out here: `checkOrdering` refuses it first. No key keeps every row where it was.
 *
 * @category getters
 */
export const orderFor: {
  /**
   * Data-last: the sort keys and the reading first, for a pipe from the metadata.
   *
   * **Example** (Sort by the stock code)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { orderFor } from "@inventory/data-table/Order.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const rows = [
   *   { sku: "B", name: "Washers" },
   *   { sku: "A", name: "Bolt" }
   * ]
   * const bySku = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.map((found) => pipe(found, orderFor(bySku, { locale: "en" }))),
   *   O.map((order) => A.join(A.map(A.sort(rows, order), (row) => row.sku), ","))
   * ) // => O.some("A,B")
   * ```
   */
  (orderBy: ReadonlyArray<PropertyOrdering>, reading: OrderReading): <Row>(metadata: Metadata<Row>) => Order.Order<Row>
  /**
   * Data-first: the metadata, the sort keys and the reading.
   *
   * **Example** (Descending puts the last name first)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { orderFor } from "@inventory/data-table/Order.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const rows = [
   *   { sku: "A", name: "Bolt" },
   *   { sku: "B", name: "Washers" }
   * ]
   * const byName = [PropertyOrdering.make({ property: PropertyApiName.make("name"), direction: O.some("Desc") })]
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.map((found) => orderFor(found, byName, { locale: "en" })),
   *   O.map((order) => A.join(A.map(A.sort(rows, order), (row) => row.sku), ","))
   * ) // => O.some("B,A")
   * ```
   */
  <Row>(metadata: Metadata<Row>, orderBy: ReadonlyArray<PropertyOrdering>, reading: OrderReading): Order.Order<Row>
} = dual(
  3,
  <Row>(metadata: Metadata<Row>, orderBy: ReadonlyArray<PropertyOrdering>, reading: OrderReading): Order.Order<Row> =>
    Order.combineAll(
      A.flatMap(orderBy, (key) =>
        O.match(readerOf(metadata, key.property), {
          onNone: A.empty<Order.Order<Row>>,
          onSome: (reader) =>
            O.match(sortable(reader.definition.dataType, reading.locale), {
              onNone: A.empty<Order.Order<Row>>,
              onSome: (found) => {
                const read = (row: Row) => O.filter(reader.value(row), (value) => !isBlankFor(found.is)(O.some(value)))
                return A.of(
                  keyOrder(
                    read,
                    shownOrder(found.order, key.property, reader.definition.dataType, reading),
                    O.contains(key.direction, "Desc")
                  )
                )
              }
            })
        })
      )
    )
)

/**
 * Sorts rows by an order, keeping rows that compare equal in the order they had (a stable sort).
 *
 * @category combinators
 */
export const sortRows: {
  /**
   * Data-last: the order first, for a pipe from the rows.
   *
   * **Example** (Numbers in ascending order)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Order from "effect/Order"
   * import { sortRows } from "@inventory/data-table/Order.rules"
   *
   * pipe([3, 1, 2], sortRows(Order.Number)) // => [1, 2, 3]
   * ```
   */
  <Row>(order: Order.Order<Row>): (rows: ReadonlyArray<Row>) => ReadonlyArray<Row>
  /**
   * Data-first: the rows and the order.
   *
   * **Example** (Text in ascending order)
   *
   * ```ts
   * import * as Order from "effect/Order"
   * import { sortRows } from "@inventory/data-table/Order.rules"
   *
   * sortRows(["nut", "bolt"], Order.String) // => ["bolt", "nut"]
   * ```
   */
  <Row>(rows: ReadonlyArray<Row>, order: Order.Order<Row>): ReadonlyArray<Row>
} = dual(2, <Row>(rows: ReadonlyArray<Row>, order: Order.Order<Row>): ReadonlyArray<Row> => A.sort(rows, order))
