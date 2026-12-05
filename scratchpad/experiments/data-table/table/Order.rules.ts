/**
 * How held rows are ordered and compared: one order and one equality per data type, text in the person's language,
 * and a sort over several keys with a blank last whichever way it runs.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"

import type { SharedValueKind } from "../core/DataType/DataType.values.ts"
import { orderable } from "../core/Ordering/Ordering.policy.ts"
import type { PropertyOrdering } from "../core/Ordering/Ordering.model.ts"
import { PropertyType } from "../core/Property/Property.model.ts"
import { isValue } from "../core/Value/Value.behavior.ts"
import type { Metadata, PropertyReader } from "./Metadata.ts"
import type { ResolvedColumn } from "./Resolve.ts"

/**
 * Text in the person's language (decision text-sorts-in-the-persons-language): one collator, letters compared without
 * case or accents (base sensitivity), the digits in a name read as numbers, so "Item 2" comes before "Item 10". The
 * one function that builds it.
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
 * @category rules
 */
export const textOrder = (locale: string): Order.Order<string> => {
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true })
  return Order.make((self, that) => Num.sign(collator.compare(self, that)))
}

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
  readonly equals: (self: unknown, that: unknown) => boolean
}

// A value that is not the data type's own never reaches `order` or `equals`: the interpreter reads it as a blank.
const scalar = <A>(
  is: P.Refinement<unknown, A>,
  order: Order.Order<A>,
  equals: (self: A, that: A) => boolean
): Scalar => ({
  is,
  order: Order.make((self, that) => (is(self) && is(that) ? order(self, that) : 0)),
  equals: (self, that) => is(self) && is(that) && equals(self, that)
})

const same = <A>(self: A, that: A): boolean => self === that

// The order and equality of each scalar data type over its decoded values. A decimal is never read as a float, a long
// is a bigint, a day compares as its `YYYY-MM-DD` text, an instant by its time; text orders in the person's language
// and is equal only when it is the same text (a code).
const scalars = (locale: string): { readonly [T in SharedValueKind]: Scalar } => ({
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
 * @category rules
 */
export const sortable: {
  (locale: string): (type: PropertyType) => O.Option<Scalar>
  (type: PropertyType, locale: string): O.Option<Scalar>
} = dual(
  2,
  (type: PropertyType, locale: string): O.Option<Scalar> =>
    PropertyType.guards.Array(type) || PropertyType.guards.Struct(type) || !orderable[type.type]
      ? O.none()
      : O.some(scalars(locale)[type.type])
)

/**
 * The order of a property type's values, or none for a type a sort cannot key on (a list, a group of fields).
 *
 * @category rules
 */
export const valueOrder: {
  (locale: string): (type: PropertyType) => O.Option<Order.Order<unknown>>
  (type: PropertyType, locale: string): O.Option<Order.Order<unknown>>
} = dual(
  2,
  (type: PropertyType, locale: string): O.Option<Order.Order<unknown>> =>
    O.map(sortable(type, locale), (found) => found.order)
)

// PROVISIONAL R5, not asked: the decisions on blanks (decisions/2026-12-04-a-blank-sorts-last-both-ways.md,
// decisions/2026-12-04-is-not-keeps-a-row-with-a-blank.md, decisions/2026-12-04-a-calculation-skips-blank-values.md)
// say what a blank does, not what one is; only the last counts a row with no tags among them. It assumes a blank is a
// missing key, null, `None` (the reader removes those), an empty text or an empty list, following the Items page's SQL
// (`IS NULL OR = ''`) and slice 1's cell, which draws an empty tag list as "Not set".
/**
 * Whether a value a row holds is blank: absent, empty text or an empty list.
 *
 * @category predicates
 */
export const isBlank = (value: O.Option<unknown>): boolean =>
  O.match(value, {
    onNone: () => true,
    onSome: (present) => (P.isString(present) && present === "") || (A.isArray(present) && present.length === 0)
  })

// PROVISIONAL R30, said in slice 2 to be asked of Benjamin and answered by no decision (the packet's open questions do
// not list it): it assumes a value that is not its column's own (it fails the data type's guard: 21.5 in a
// whole-number column, a decimal held as text) is read as blank by the whole interpreter: no comparison matches it,
// the sort puts it last both ways, and "is not set" keeps it, so it is never in no filter at all. Its cell says it as
// a mismatch. The other answer, refusing the rows or marking them apart, changes this function only.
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
const keyOrder = <Row>(
  read: (row: Row) => O.Option<unknown>,
  order: Order.Order<unknown>,
  descending: boolean
): Order.Order<Row> =>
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
  readonly locale: string
  readonly words?: ReadonlyArray<CodeWords> | undefined
}

/**
 * The words the sort reads for a table's columns of codes: every named column that gives its owner's words.
 *
 * @category constructors
 */
export const codeWordsOf = <Row>(table: { readonly columns: ReadonlyArray<ResolvedColumn<Row>> }): ReadonlyArray<CodeWords> =>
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
 * @category rules
 */
export const byWords: {
  (name: string, type: PropertyType, reading: OrderReading): (own: Order.Order<unknown>) => Order.Order<unknown>
  (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown>
} = dual(4, (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown> =>
  O.match(
    A.findFirst(PropertyType.guards.String(type) ? (reading.words ?? []) : [], (entry) => entry.property === name),
    {
      onNone: () => own,
      onSome: (entry) =>
        Order.mapInput(textOrder(reading.locale), (value: unknown) =>
          O.getOrElse(entry.say(value), () => (P.isString(value) ? value : String(value)))
        )
    }
  )
)

/**
 * The order of one column's groups: a yes or no puts the Yes group first (decision
 * a-yes-group-comes-first-and-a-sort-puts-no-first), though its sort puts No first; any other column's groups come in
 * the order the column sorts by ({@link byWords}). Not set follows every group whatever the order.
 *
 * **Example** (Group a yes or no with Yes first)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { BooleanType } from "../core/DataType/DataType.model.ts"
 * import { groupOrder, valueOrder } from "./Order.rules.ts"
 *
 * const type = BooleanType.make({})
 * const own = O.getOrThrow(valueOrder(type, "en"))
 * A.sort([false, true], groupOrder(own, "isActive", type, { locale: "en" })) // => [true, false]
 * ```
 *
 * @category rules
 */
export const groupOrder: {
  (name: string, type: PropertyType, reading: OrderReading): (own: Order.Order<unknown>) => Order.Order<unknown>
  (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown>
} = dual(4, (own: Order.Order<unknown>, name: string, type: PropertyType, reading: OrderReading): Order.Order<unknown> =>
  PropertyType.guards.Boolean(type) ? Order.flip(own) : byWords(own, name, type, reading)
)

const readerOf = <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name)

/**
 * The order of rows by a list of sort keys, the first deciding and each later one breaking ties. A column of codes is
 * ordered by its owner's words. A key on a property the metadata does not have, or of a type that cannot sort, is
 * left out here: `checkOrdering` refuses it first. No key keeps every row where it was.
 *
 * @category rules
 */
export const orderFor: {
  (orderBy: ReadonlyArray<PropertyOrdering>, reading: OrderReading): <Row>(metadata: Metadata<Row>) => Order.Order<Row>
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
                keyOrder(read, byWords(found.order, key.property, reader.definition.dataType, reading), O.getOrElse(key.direction, () => "Asc") === "Desc")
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
 * @category rules
 */
export const sortRows: {
  <Row>(order: Order.Order<Row>): (rows: ReadonlyArray<Row>) => ReadonlyArray<Row>
  <Row>(rows: ReadonlyArray<Row>, order: Order.Order<Row>): ReadonlyArray<Row>
} = dual(2, <Row>(rows: ReadonlyArray<Row>, order: Order.Order<Row>): ReadonlyArray<Row> => A.sort(rows, order))
