/**
 * How an item's money and counts read on screen, from their digits and never through a float: the Items table, the
 * editor, the review's columns and the review's sentences that compare Items with the file all say a cost, a count
 * and a total the same way. Text that is not what the field expects comes back as it is, so the person sees what is
 * wrong with it. Moved here from catalog-web so the review's sentences can say values as Items shows them.
 *
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

/** Regex captures of a decimal cell: the whole text, required whole digits and optional fractional digits. */
const AmountParts = S.Tuple([
  S.String.annotateKey({ description: "The whole matched amount" }),
  S.String.annotateKey({ description: "Whole digits, guaranteed by the reader's expression" }),
  S.OptionFromUndefinedOr(S.String).annotateKey({
    description: "Fractional digits when the amount contains a decimal point"
  })
])
  .annotate({ description: "A money cell's regex captures; no decimal point means no fractional digits" })
  .pipe(
    withStatics((schema) => ({
      decodeUnknownOption: S.decodeUnknownOption(schema)
    }))
  )

/**
 * A money text written from a cell's digits: `pattern` reads a plain amount out of the trimmed text, and `money`
 * writes its whole and fractional digits. Text that is not a plain amount stays as it is.
 */
const amountText =
  ({
    pattern,
    money
  }: {
    readonly pattern: RegExp
    readonly money: (digits: { readonly whole: string; readonly fractional: O.Option<string> }) => string
  }) =>
  (text: string): string =>
    O.match(AmountParts.decodeUnknownOption(pattern.exec(Str.trim(text))), {
      onNone: () => text,
      onSome: ([, whole, fractional]) => money({ whole, fractional })
    })

/**
 * A unit cost as money, from its digits and never through a float: at least two decimals, at most the four an item
 * may have. Text that is not a plain amount stays as it is.
 *
 * **Example** (Padding a unit cost to two decimal places)
 *
 * ```ts
 * import { costText } from "@inventory/catalog-domain/Review/ValueText.rules"
 *
 * costText("4.5")
 * // => "$4.50"
 * ```
 *
 * **Example** (Keeping fractional cents in a unit cost)
 *
 * ```ts
 * import { costText } from "@inventory/catalog-domain/Review/ValueText.rules"
 *
 * costText("1234.0125")
 * // => "$1,234.0125"
 * ```
 *
 * **Example** (Keeping a cost marked TBD)
 *
 * ```ts
 * import { costText } from "@inventory/catalog-domain/Review/ValueText.rules"
 *
 * costText("TBD")
 * // => "TBD"
 * ```
 *
 * @category formatting
 */
export const costText = amountText({
  pattern: /^(\d+)(?:\.(\d{1,4}))?$/,
  money: ({ whole, fractional }) => {
    const dollars = pipe(whole, Str.replace(/^0+(?=\d)/, ""), Str.replace(/\B(?=(\d{3})+$)/g, ","))
    return O.match(fractional, {
      onNone: () => `$${dollars}.00`,
      onSome: (digits) => `$${dollars}.${Str.padEnd(2, "0")(Str.replace(/0+$/, "")(digits))}`
    })
  }
})

/**
 * A whole-number count with thousands separators, as the Items table shows a quantity. Text that is not a plain whole
 * number stays as it is, so the person sees what is wrong with it.
 *
 * **Example** (Adding a thousands separator to a count)
 *
 * ```ts
 * import { countText } from "@inventory/catalog-domain/Review/ValueText.rules"
 *
 * countText("3911")
 * // => "3,911"
 * ```
 *
 * **Example** (Keeping a fractional count)
 *
 * ```ts
 * import { countText } from "@inventory/catalog-domain/Review/ValueText.rules"
 *
 * countText("12.5")
 * // => "12.5"
 * ```
 *
 * @category formatting
 */
export const countText = (text: string): string => {
  const trimmed = Str.trim(text)
  return /^\d+$/.test(trimmed)
    ? pipe(trimmed, Str.replace(/^0+(?=\d)/, ""), Str.replace(/\B(?=(\d{3})+$)/g, ","))
    : text
}

/**
 * A sum of money to the cent, rounded half up from its digits and never through a float: a stock value, which is a
 * total and not a price. Text that is not a plain amount stays as it is.
 *
 * **Example** (Rounding a currency total to cents)
 *
 * ```ts
 * import { totalText } from "@inventory/catalog-domain/Review/ValueText.rules"
 *
 * totalText("40259038.2675")
 * // => "$40,259,038.27"
 * ```
 *
 * @category formatting
 */
export const totalText = amountText({
  pattern: /^(\d+)(?:\.(\d+))?$/,
  money: ({ whole, fractional }) => {
    const cents = O.match(fractional, {
      onNone: () => BigInt(whole) * 100n,
      onSome: (fractional) => {
        const decimals = Str.padEnd(3, "0")(fractional)
        return BigInt(`${whole}${Str.slice(0, 2)(decimals)}`) + (Number(decimals[2]) >= 5 ? 1n : 0n)
      }
    })
    const digits = Str.padStart(3, "0")(cents.toString())
    return `$${Str.replace(/\B(?=(\d{3})+$)/g, ",")(Str.slice(0, -2)(digits))}.${Str.slice(-2)(digits)}`
  }
})
