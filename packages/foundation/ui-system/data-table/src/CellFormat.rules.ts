/**
 * How a cell writes its value: money and decimals read from their digits, never through a float, whole numbers with
 * thousands separators, which columns line up on the right, and the sentence for a value a column could not show.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as English from "@beep/locale/English"
import { Currency, NumberOptions, NumberStyle } from "@beep/locale/Formatters"
import { NumericKind, PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import type { PropertyType } from "@beep/table-schema/Property"

import { cellWords } from "./CellWords.data.ts"
import { countedBook } from "./Counted.data.ts"
import { defaultLabel } from "./Label.rules.ts"
import { readLowerCased } from "./Text.rules.ts"
import { Counted } from "./values/Counted.value.ts"
import { Said } from "./values/Said.value.ts"

// Every cell of the app is written in English.
const english = English.formatters

// Up to four decimals, as a unit cost has: nothing is rounded.
const money = NumberOptions.make({
  style: NumberStyle.cases.Currency.make({ code: Currency.Enum.USD }),
  minimumFractionDigits: O.some(2),
  maximumFractionDigits: O.some(4)
})

// Twenty decimals at most: a whole number shows whole, and a decimal keeps the digits it has.
const plain = NumberOptions.make({ maximumFractionDigits: O.some(20) })

// A decimal's digits through a format, read from its digits, or the digits as they are where the format refuses.
const throughDigits: {
  (value: BigDecimal.BigDecimal): (options: NumberOptions) => string
  (options: NumberOptions, value: BigDecimal.BigDecimal): string
} = dual(
  2,
  (options: NumberOptions, value: BigDecimal.BigDecimal): string =>
    english.number(value, options).pipe(
      O.match({
        onNone: () => Said.cases.AsWritten.make({ text: BigDecimal.format(value) }),
        onSome: (text) => Said.cases.InWords.make({ text })
      })
    ).text
)

/**
 * A total of money in US dollars, read from the decimal's digits with every decimal it holds: "$0.00015".
 *
 * @category formatting
 */
export const formatMoneyTotal = (value: BigDecimal.BigDecimal): string => english.money(value, Currency.Enum.USD)

/**
 * Money in US dollars, read from the decimal's digits: "$874.07", "$1.005", "$12.33".
 *
 * @category formatting
 */
export const formatMoney = (value: BigDecimal.BigDecimal): string => throughDigits(money, value)

/**
 * A number with thousands separators: "1,234,567". It never rounds: a float keeps its decimals.
 *
 * @category formatting
 */
export const formatWhole = (value: number | bigint): string =>
  P.isBigInt(value) ? throughDigits(plain, BigDecimal.fromBigInt(value)) : english.count(value)

/**
 * A calculation's count (Count, Filled, Distinct) as the totals row and a group's subtotal say it: "1,204".
 *
 * @category formatting
 */
// PT5, not asked: a count is a number of rows, not a value of the column, so it is drawn as a plain whole number with
// thousands separators, never in the column's format: 155, not $155.00 nor 155 EA.
export const formatCount = (count: number): string => formatWhole(count)

/**
 * The fewest digits that read back as the same single-precision number: 1.100000023841858 held in a float is the 1.1
 * that was typed. A number that is not a float's own keeps its digits.
 *
 * @category formatting
 */
export const shortestFloat = (value: number): number =>
  // From 17 digits down to 1, each that reads back as the float replaces the longer one found before it.
  A.reduceRight(A.range(1, 17), value, (shortest, digits) => {
    const candidate = Number(value.toPrecision(digits))
    return Math.fround(candidate) === value ? candidate : shortest
  })

/**
 * A single-precision number with thousands separators, in its fewest digits: "1.1", not "1.100000023841858".
 *
 * @category formatting
 */
export const formatFloat = (value: number): string => english.count(shortestFloat(value))

/**
 * A decimal with thousands separators, read from its digits.
 *
 * @category formatting
 */
export const formatDecimal = (value: BigDecimal.BigDecimal): string => throughDigits(plain, value)

const isNumeric = S.is(NumericKind)

/**
 * Whether a column of this data type lines up on the right: every numeric kind does.
 *
 * @category predicates
 */
export const alignsRight = (dataType: PropertyType): boolean => isNumeric(dataType.type)

const isKind = S.is(PropertyTypeKind)

// "Not a valid unit cost": the name read in lower case inside the sentence.
const validSentence = (named: string): string =>
  O.match(readLowerCased(named), {
    onNone: () => `Not a valid ${named}`,
    onSome: (lower) => `Not a valid ${lower}`
  })

/**
 * What a cell says of a value its column could not show. `expected` is a data type, or a value type's identity.
 *
 * @category formatting
 */
export const mismatchSentence = (expected: string): string =>
  isKind(expected)
    ? `Not ${cellWords.kinds[expected]}`
    : // A value type's identity is "<package>/<Name>" ("@inventory/catalog-contract/UnitCost"): its last part names it.
      validSentence(pipe(expected, Str.split("/"), A.lastNonEmpty, defaultLabel))

/**
 * A count of items: "1 item", "3 items".
 *
 * @category formatting
 */
export const itemCountSentence = (count: number): string =>
  English.words.say(Counted.cases.Items.make({ count }), countedBook)
