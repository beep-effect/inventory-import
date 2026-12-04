/**
 * How a cell writes its value: money and decimals read from their digits, never through a float, whole numbers with
 * thousands separators, which columns line up on the right, and the sentence for a value a column could not show.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { NumericKind, PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { PropertyType } from "../core/Property/Property.model.ts"
import { defaultLabel } from "../table/Label.rules.ts"
import { cellWords } from "./CellWords.data.ts"

// Up to four decimals, as a unit cost has: nothing is rounded. A decimal string is formatted exactly (Intl's
// NumberFormat v3 string support: Node 22 and current browsers).
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
})

// Twenty decimals at most: a whole number shows whole, and a float keeps the digits it has.
const plain = new Intl.NumberFormat("en-US", { maximumFractionDigits: 20 })

const numericText = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i

// What Intl formats exactly as written: a decimal's own digits.
const isNumericText = (text: string): text is `${number}` => numericText.test(text)

// A decimal's digits through a format, or the digits as they are when they are not plain decimal text.
const throughDigits = (format: Intl.NumberFormat, value: BigDecimal.BigDecimal): string => {
  const digits = BigDecimal.format(value)
  return isNumericText(digits) ? format.format(digits) : digits
}

/**
 * Money in US dollars, read from the decimal's digits: "$874.07", "$1.005", "$12.33".
 *
 * @category formatting
 * @since 0.0.0
 */
export const formatMoney = (value: BigDecimal.BigDecimal): string => throughDigits(money, value)

/**
 * A number with thousands separators: "1,234,567". It never rounds: a float keeps its decimals.
 *
 * @category formatting
 * @since 0.0.0
 */
export const formatWhole = (value: number | bigint): string => plain.format(value)

/**
 * A decimal with thousands separators, read from its digits.
 *
 * @category formatting
 * @since 0.0.0
 */
export const formatDecimal = (value: BigDecimal.BigDecimal): string => throughDigits(plain, value)

const isNumeric = S.is(NumericKind)

/**
 * Whether a column of this data type lines up on the right: every numeric kind does.
 *
 * @category predicates
 * @since 0.0.0
 */
export const alignsRight = (dataType: PropertyType): boolean => isNumeric(dataType.type)

const isKind = S.is(PropertyTypeKind)

/**
 * What a cell says of a value its column could not show. `expected` is a data type, or a value type's identity.
 *
 * @category formatting
 * @since 0.0.0
 */
export const mismatchSentence = (expected: string): string =>
  isKind(expected)
    ? `Not ${cellWords.kinds[expected]}`
    : // A value type's identity may be a full path ("@beep/.../UnitCost"): its last part names it.
      `Not a valid ${pipe(expected, Str.split("/"), A.lastNonEmpty, defaultLabel, Str.toLowerCase)}`

/**
 * A count of items: "1 item", "3 items".
 *
 * @category formatting
 * @since 0.0.0
 */
export const itemCountSentence = (count: number): string =>
  `${formatWhole(count)} ${count === 1 ? cellWords.item : cellWords.items}`
