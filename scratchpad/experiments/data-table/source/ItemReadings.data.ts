/**
 * How the Items table reads what is typed into the boxes of the columns it edits: by the import's own readers, in the
 * sentences Items' form says today, so a cell cannot store what a file could not. The form's sentences are restated
 * here word for word: its module is not among the package's exports, and the Items page stays as it is.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { EditValue } from "@beep/table-schema/Edit"

import { maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { readCount, readDate, readUnitCost } from "@inventory/catalog-domain/Review/CellReading.rules"
import { cellValue, isBlank } from "@inventory/catalog-domain/Review/CellRules.rules"

import { catalogDayOf } from "../kit/CatalogValueTypes.data.ts"
import type { ColumnReading, ReadColumn } from "../table/EditReading.rules.ts"
import { belowZeroSentence, ownReading } from "../table/EditReading.rules.ts"

/**
 * The sentences Items' form says of a box it cannot read, as it says them.
 *
 * @category data
 */
export const itemFormWords = {
  nameEmpty: "Name is empty. Every item needs a name.",
  nameTooLong: `Name is longer than ${maxNameLength} characters. Shorten it.`,
  costUnread: "Unit cost is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50.",
  quantityEmpty: "Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is none.",
  quantityUnread: "Quantity on hand is not a whole number. Write it as digits, for example 120.",
  reorderUnread: "Reorder point is not a whole number. Write it as digits, or leave it empty.",
  receivedUnread: "First received is not a date. Write it as year, month and day: 2026-03-04."
} as const

const said: {
  (sentence: string): <A>(found: O.Option<A>) => Result.Result<A, string>
  <A>(found: O.Option<A>, sentence: string): Result.Result<A, string>
} = dual(2, <A>(found: O.Option<A>, sentence: string): Result.Result<A, string> =>
  O.match(found, { onNone: () => Result.fail(sentence), onSome: Result.succeed })
)

// A count read as plain digits; a whole number below 0 refused in its own words, naming the column; anything else in
// the column's own sentence.
const countOf: {
  (text: string, unread: string): (column: ReadColumn) => Result.Result<number, string>
  (column: ReadColumn, text: string, unread: string): Result.Result<number, string>
} = dual(3, (column: ReadColumn, text: string, unread: string): Result.Result<number, string> => {
  const trimmed = cellValue(text)
  const belowZero = Str.startsWith("-")(trimmed) && O.exists(readCount(Str.slice(1)(trimmed)), (count) => count > 0)
  return belowZero ? Result.fail(belowZeroSentence(column)) : said(readCount(trimmed), unread)
})

const integerOf = (value: EditValue) => (EditValue.guards.Integer(value) ? O.some(value.value) : O.none())

/**
 * The Items table's readings of a column, by the property it shows: the name trimmed by its own rule, the cost from its
 * digits, the two counts as plain digits only and never below 0, the day received as year, month and day.
 *
 * @category data
 */
export const itemReadings = (column: ReadColumn): Readonly<Record<string, ColumnReading>> => ({
  name: ownReading({
    read: (text) => {
      const name = cellValue(text)
      return Str.isEmpty(name)
        ? Result.fail(itemFormWords.nameEmpty)
        : name.length > maxNameLength
          ? Result.fail(itemFormWords.nameTooLong)
          : Result.succeed(name)
    },
    show: (name: string) => name,
    as: (value) => EditValue.cases.String.make({ value }),
    from: (value) => (EditValue.guards.String(value) ? O.some(value.value) : O.none()),
    emptyReadsBlank: false
  }),
  unitCost: ownReading({
    read: (text) => said(readUnitCost(text), itemFormWords.costUnread),
    show: costDigits,
    as: (value) => EditValue.cases.Decimal.make({ value }),
    from: (value) => (EditValue.guards.Decimal(value) ? O.some(value.value) : O.none()),
    emptyReadsBlank: false
  }),
  quantityOnHand: ownReading({
    read: (text) =>
      isBlank(text) ? Result.fail(itemFormWords.quantityEmpty) : countOf(column, text, itemFormWords.quantityUnread),
    show: (quantity: number) => `${quantity}`,
    as: (value) => EditValue.cases.Integer.make({ value }),
    from: integerOf,
    emptyReadsBlank: false
  }),
  reorderPoint: ownReading({
    read: (text) => countOf(column, text, itemFormWords.reorderUnread),
    show: (count: number) => `${count}`,
    as: (value) => EditValue.cases.Integer.make({ value }),
    from: integerOf,
    emptyReadsBlank: true
  }),
  firstReceivedOn: ownReading({
    read: (text) => readDate(text).pipe(O.flatMap(catalogDayOf), said(itemFormWords.receivedUnread)),
    show: (day: string) => day,
    as: (value) => EditValue.cases.Date.make({ value }),
    from: (value) => (EditValue.guards.Date(value) ? O.some(value.value) : O.none()),
    emptyReadsBlank: true
  })
})

/**
 * The Items table's own reading of one column, where it names one.
 *
 * @category getters
 */
export const itemReadingOf = (column: ReadColumn): O.Option<ColumnReading> =>
  R.get(itemReadings(column), column.property.name)
