/**
 * The formatters a reader's full language tag builds: counts, money from exact digits, days and moments in the
 * reader's time zone, lists, plural categories and the order of words.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { LocaleTag } from "./LocaleTag.schema.ts"
import type { Reader } from "./Reader.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A currency money is shown in
 *
 * @category models
 */
// literal-case: ISO currency code
export const Currency = LiteralKit(["USD"]).pipe(
  $I.annotate("Currency", { description: "A currency money is shown in" })
)
export type Currency = typeof Currency.Type
export declare namespace Currency {
  /**
   * The currency codes the money formatter accepts.
   *
   * @category models
   */
  export type Encoded = "USD"
}

/**
 * The plural category a language puts a number in
 *
 * @category models
 */
// literal-case: plural categories returned by Intl.PluralRules
export const PluralCategory = LiteralKit(["zero", "one", "two", "few", "many", "other"]).pipe(
  $I.annotate("PluralCategory", { description: "The plural category a language puts a number in" })
)
export type PluralCategory = typeof PluralCategory.Type
export declare namespace PluralCategory {
  /**
   * The plural category names produced by the reader's locale.
   *
   * @category models
   */
  export type Encoded = "zero" | "one" | "two" | "few" | "many" | "other"
}

/**
 * How a reader's numbers, money, dates, lists and words are written, built from their full language tag.
 *
 * @category models
 */
export interface Formatters {
  /** Who the formatters are for. */
  readonly reader: Reader
  /** A count, with the language's grouping; a fraction is written with its digits, never rounded to a whole. */
  readonly count: (n: number) => string
  /** An amount of money, with every digit it holds and at least cents. */
  readonly money: {
    /**
     * Data-last. Capture a currency before formatting its amounts.
     *
     * **Example** (Format prices in dollars and cents)
     *
     * ```ts
     * import * as BigDecimal from "effect/BigDecimal"
     *
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     *
     *
     * const dollars = formatters.money("USD")
     *
     * dollars(BigDecimal.make(123450n, 2))
     * // => "$1,234.50"
     * dollars(BigDecimal.make(2n, 0))
     * // => "$2.00"
     * ```
     */
    (currency: Currency): (amount: BigDecimal.BigDecimal) => string
    /**
     * Data-first. Format the amount with its currency in one call.
     *
     * **Example** (Preserve digits beyond cents)
     *
     * ```ts
     * import * as BigDecimal from "effect/BigDecimal"
     *
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     *
     *
     * formatters.money(BigDecimal.make(1005n, 3), "USD")
     * // => "$1.005"
     * ```
     */
    (amount: BigDecimal.BigDecimal, currency: Currency): string
  }
  /** The day of an instant, in the reader's time zone. */
  readonly day: (at: DateTime.Utc) => string
  /** The day and time of an instant, in the reader's time zone. */
  readonly moment: (at: DateTime.Utc) => string
  /** Words joined as the language joins a list with "and". */
  readonly list: (items: ReadonlyArray<string>) => string
  /** The plural category the language puts a number in. */
  readonly pluralCategory: (n: number) => PluralCategory
  /** The order the language sorts words in. */
  readonly order: Order.Order<string>
}

/**
 * United States English, for readers that request the regional form.
 *
 * @category models
 */
export const englishUnitedStates = "en-US"

/**
 * United Kingdom English, for readers that request the regional form.
 *
 * @category models
 */
export const englishUnitedKingdom = "en-GB"

type NumberInput = number | bigint | Intl.StringNumericLiteral
type NumberFormatter = (value: NumberInput) => string
type DateParts = ReadonlyArray<Intl.DateTimeFormatPart>

/**
 * A reusable number formatter for native numbers, whole numbers and exact decimal text.
 *
 * **Details**
 *
 * Passing an undefined tag uses Intl's default language.
 *
 * @category constructors
 */
export const numberFormatter: {
  /**
   * Data-last.
   *
   * **Example** (Reuse currency options)
   *
   * ```ts
   * import { englishUnitedStates, numberFormatter } from "@beep/locale/Formatters"
   *
   * numberFormatter({ style: "currency", currency: "USD" })(englishUnitedStates)("1.25")
   * ```
   */
  (options: Intl.NumberFormatOptions): (tag: string | undefined) => NumberFormatter
  /**
   * Data-first.
   *
   * **Example** (Format whole units)
   *
   * ```ts
   * import { englishUnitedStates, numberFormatter } from "@beep/locale/Formatters"
   *
   * numberFormatter(englishUnitedStates, { maximumFractionDigits: 0 })(1234)
   * ```
   */
  (tag: string | undefined, options: Intl.NumberFormatOptions): NumberFormatter
} = dual(
  2,
  (tag: string | undefined, options: Intl.NumberFormatOptions): NumberFormatter =>
    new Intl.NumberFormat(tag, options).format
)

/**
 * Formatting that accepts the display options of an individual value or column.
 *
 * @category models
 */
export interface ValueFormatters {
  /** Exact decimal text printed with the column's number, currency, or unit options. */
  readonly number: {
    /**
     * Data-last.
     *
     * **Example** (Reuse the options for decimal digits)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.number({ maximumFractionDigits: 2 })("1234.5")
     * ```
     */
    (options: Intl.NumberFormatOptions): (digits: Intl.StringNumericLiteral) => Result.Result<string, unknown>
    /**
     * Data-first.
     *
     * **Example** (Format decimal digits directly)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.number("1234.5", { maximumFractionDigits: 2 })
     * ```
     */
    (digits: Intl.StringNumericLiteral, options: Intl.NumberFormatOptions): Result.Result<string, unknown>
  }
  /** An instant printed with the column's date, time and zone options. */
  readonly dateTime: {
    /**
     * Data-last.
     *
     * **Example** (Reuse the options for an instant)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.dateTime({ year: "numeric", timeZone: "UTC" })(0)
     * ```
     */
    (options: Intl.DateTimeFormatOptions): (millis: number) => Result.Result<string, unknown>
    /**
     * Data-first.
     *
     * **Example** (Format an instant directly)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.dateTime(0, { year: "numeric", timeZone: "UTC" })
     * ```
     */
    (millis: number, options: Intl.DateTimeFormatOptions): Result.Result<string, unknown>
  }
  /** The date and time components of an instant in the requested zone. */
  readonly dateTimeParts: {
    /**
     * Data-last.
     *
     * **Example** (Reuse the options for calendar parts)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.dateTimeParts({ month: "short", timeZone: "UTC" })(0)
     * ```
     */
    (options: Intl.DateTimeFormatOptions): (millis: number) => Result.Result<DateParts, unknown>
    /**
     * Data-first.
     *
     * **Example** (Format calendar parts directly)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.dateTimeParts(0, { month: "short", timeZone: "UTC" })
     * ```
     */
    (millis: number, options: Intl.DateTimeFormatOptions): Result.Result<DateParts, unknown>
  }
  /** A relative time, with language-specific words for nearby values such as yesterday. */
  readonly relativeTime: {
    /**
     * Data-last.
     *
     * **Example** (Reuse the options for relative days)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.relativeTime("day")(-1)
     * ```
     */
    (unit: Intl.RelativeTimeFormatUnit): (amount: number) => string
    /**
     * Data-first.
     *
     * **Example** (Format relative days directly)
     *
     * ```ts
     * import type { ValueFormatters } from "@beep/locale/Formatters"
     * import { englishUnitedStates, forLanguageTag } from "@beep/locale/Formatters"
     *
     * const formatters: ValueFormatters = forLanguageTag(englishUnitedStates)
     * formatters.relativeTime(-1, "day")
     * ```
     */
    (amount: number, unit: Intl.RelativeTimeFormatUnit): string
  }
  /** A comparison configured for the words or identifiers a column holds. */
  readonly wordOrder: (options: Intl.CollatorOptions) => Order.Order<string>
}

/**
 * Builds value formatters from the reader's full language tag. The column supplies the options for the value it draws.
 *
 * @category constructors
 */
export const forLanguageTag = (tag: string): ValueFormatters => ({
  number: dual(2, (digits: Intl.StringNumericLiteral, options: Intl.NumberFormatOptions) =>
    Result.try(() => numberFormatter(tag, options)(digits))
  ),
  dateTime: dual(2, (millis: number, options: Intl.DateTimeFormatOptions) =>
    Result.try(() => new Intl.DateTimeFormat(tag, options).format(millis))
  ),
  dateTimeParts: dual(2, (millis: number, options: Intl.DateTimeFormatOptions) =>
    Result.try(() => new Intl.DateTimeFormat(tag, options).formatToParts(millis))
  ),
  relativeTime: dual(2, (amount: number, unit: Intl.RelativeTimeFormatUnit) =>
    new Intl.RelativeTimeFormat(tag, { numeric: "auto" }).format(amount, unit)
  ),
  wordOrder: (options) => {
    const collator = new Intl.Collator(tag, options)
    return Order.make((self, that) => Num.sign(collator.compare(self, that)))
  }
})

/** The most fraction digits Intl writes: an amount is written in full up to this many places. */
const mostFractionDigits = 100

/**
 * Text Intl reads as an exact decimal. A digit string with its exponent always is one; the type-check cannot see that
 * in the template type, so this refinement tells it.
 */
const isDecimalText = (text: string): text is Intl.StringNumericLiteral => /^-?\d+e-?\d+$/.test(text)

/**
 * The formatters for a reader, each built with the Intl locale of their tag and their time zone.
 *
 * **Details**
 *
 * Money is never rounded here: an amount is written with every digit it holds, up to Intl's limit of 100 places, and
 * at least two. It reaches Intl as decimal text, never as a float. A total is rounded to cents by its caller, with
 * `BigDecimal.round`, before it arrives. A count is not rounded either: 21.5 is written 21.5, so a wrong value is seen.
 *
 * @category constructors
 */
export const make = (reader: Reader): Formatters => {
  const locale = LocaleTag.intlLocale(reader.tag)
  const timeZone = reader.zone.id
  const counts = new Intl.NumberFormat(locale, {
    maximumFractionDigits: mostFractionDigits,
    signDisplay: "negative"
  })
  const days = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone })
  const moments = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone })
  const lists = new Intl.ListFormat(locale, { type: "conjunction" })
  const plurals = new Intl.PluralRules(locale)
  const collator = new Intl.Collator(locale)
  const moneyFormats = MutableHashMap.empty<string, Intl.NumberFormat>()

  const count: Formatters["count"] = (n) => counts.format(n)
  const money: Formatters["money"] = dual(2, (amount: BigDecimal.BigDecimal, currency: Currency): string => {
    const exact = BigDecimal.normalize(amount)
    // Decimal text, so no amount goes through a float on its way to the screen.
    const text = `${exact.value}e${-exact.scale}`
    const digits = Num.clamp(exact.scale, { minimum: 2, maximum: mostFractionDigits })
    const key = `${currency}/${digits}`
    const written = (format: Intl.NumberFormat): string =>
      isDecimalText(text) ? format.format(text) : BigDecimal.format(exact)
    return moneyFormats.pipe(
      MutableHashMap.get(key),
      O.match({
        onSome: (format) => written(format),
        onNone: () => {
          const format = new Intl.NumberFormat(locale, {
            style: "currency",
            currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: digits
          })
          MutableHashMap.set(moneyFormats, key, format)
          return written(format)
        }
      })
    )
  })
  const day: Formatters["day"] = (at) => DateTime.formatIntl(at, days)
  const moment: Formatters["moment"] = (at) => DateTime.formatIntl(at, moments)
  const list: Formatters["list"] = (items) => lists.format(items)
  const pluralCategory: Formatters["pluralCategory"] = (n) => plurals.select(n)
  const order: Formatters["order"] = (self, that) => Num.sign(collator.compare(self, that))
  return { reader, count, money, day, moment, list, pluralCategory, order }
}
