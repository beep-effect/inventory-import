/**
 * How a cell writes its value: money and decimals read from their digits, never through a float, whole numbers with
 * thousands separators, which columns line up on the right, and the sentence for a value a column could not show.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { englishUnitedStates, numberFormatter } from "@beep/locale/Formatters"

import { NumericKind, PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { PropertyType } from "../core/Property/Property.model.ts"
import { defaultLabel } from "../table/Label.rules.ts"
import { cellWords } from "./CellWords.data.ts"
import { countWithNoun } from "./CountPhrase.catalog.ts"

// Up to four decimals, as a unit cost has: nothing is rounded. A decimal string is formatted exactly (Intl's
// NumberFormat v3 string support: Node 22 and current browsers).
const money = numberFormatter(englishUnitedStates, {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
})

// Twenty decimals at most: a whole number shows whole, and a float keeps the digits it has.
const plain = numberFormatter(englishUnitedStates, { maximumFractionDigits: 20 })

/**
 * A facet's item count, grouped for the reader's current locale.
 *
 * @category formatting
 */
export const formatFacetCount = numberFormatter(undefined, {})

const lowerCaseText = S.decodeOption(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase())))

// "Not a valid unit cost": the label in lower case, as a sentence says it.
const notValidSentence = (label: string): string =>
  O.match(lowerCaseText(label), { onNone: () => `Not a valid ${label}`, onSome: (lower) => `Not a valid ${lower}` })

const numericText = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i

// What Intl formats exactly as written: a decimal's own digits.
const isNumericText = (text: string): text is `${number}` => numericText.test(text)

// A decimal's digits through a format, or the digits as they are when they are not plain decimal text.
const throughDigits =
  (format: ReturnType<typeof numberFormatter>) =>
  (value: BigDecimal.BigDecimal): string => {
    const digits = BigDecimal.format(value)
    return isNumericText(digits) ? format(digits) : digits
  }

// Money with every decimal a total holds: a median between two costs keeps the fifth decimal its halving gave.
const moneyTotal = numberFormatter(englishUnitedStates, {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 20
})

/**
 * A total of money in US dollars, read from the decimal's digits with every decimal it holds: "$0.00015".
 *
 * @category formatting
 */
export const formatMoneyTotal = throughDigits(moneyTotal)

/**
 * Money in US dollars, read from the decimal's digits: "$874.07", "$1.005", "$12.33".
 *
 * @category formatting
 */
export const formatMoney = throughDigits(money)

/**
 * A number with thousands separators: "1,234,567". It never rounds: a float keeps its decimals.
 *
 * @category formatting
 */
export const formatWhole = (value: number | bigint): string => plain(value)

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
export const shortestFloat = (value: number): number => {
  for (let digits = 1; digits <= 17; digits++) {
    const candidate = Number(value.toPrecision(digits))
    if (Math.fround(candidate) === value) return candidate
  }
  return value
}

/**
 * A single-precision number with thousands separators, in its fewest digits: "1.1", not "1.100000023841858".
 *
 * @category formatting
 */
export const formatFloat = (value: number): string => plain(shortestFloat(value))

/**
 * A decimal with thousands separators, read from its digits.
 *
 * @category formatting
 */
export const formatDecimal = throughDigits(plain)

const isNumeric = S.is(NumericKind)

/**
 * Whether a column of this data type lines up on the right: every numeric kind does.
 *
 * @category predicates
 */
export const alignsRight = (dataType: PropertyType): boolean => isNumeric(dataType.type)

const isKind = S.is(PropertyTypeKind)

/**
 * What a cell says of a value its column could not show. `expected` is a data type, or a value type's identity.
 *
 * @category formatting
 */
export const mismatchSentence = (expected: string): string =>
  isKind(expected)
    ? `Not ${cellWords.kinds[expected]}`
    : // A value type's identity is "<package>/<Name>" ("@inventory/catalog-contract/UnitCost"): its last part names it.
      pipe(expected, Str.split("/"), A.lastNonEmpty, defaultLabel, notValidSentence)

/**
 * A count of items: "1 item", "3 items".
 *
 * @category formatting
 */
export const itemCountSentence = (count: number): string =>
  countWithNoun({ count, text: formatWhole(count), one: cellWords.item, many: cellWords.items })
