/**
 * The formatters a reader's full language tag builds: counts, money and numbers from exact digits, days and moments in
 * the reader's time zone, dates in a named zone, times from now, lists, plural categories and the order of words.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { LocaleTag } from "./LocaleTag.schema.ts"
import type { Reader } from "./Reader.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A currency money is shown in
 *
 * @see {@link Currency.Encoded} for the `"USD"` input for Currency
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
   * @see {@link Currency} for the schema that checks the `"USD"` input for Currency
   * @category models
   */
  export type Encoded = "USD"
}

/**
 * The plural category a language puts a number in
 *
 * @see {@link PluralCategory.Encoded} for the input alternatives including `"zero"` and `"one"`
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
   * @see {@link PluralCategory} for the schema that distinguishes the cases including `"zero"` and `"one"`
   * @category models
   */
  export type Encoded = "zero" | "one" | "two" | "few" | "many" | "other"
}

/**
 * How the magnitude of a number is written: as it stands, in scientific or engineering notation, or compact ("1.2K").
 *
 * @see {@link NumberNotation.Encoded} for the input alternatives including `"Standard"` and `"Scientific"`
 * @category models
 */
export const NumberNotation = LiteralKit(["Standard", "Scientific", "Engineering", "Compact"]).pipe(
  $I.annotate("NumberNotation", {
    description:
      'How the magnitude of a number is written: as it stands, in scientific or engineering notation, or compact ("1.2K").'
  })
)
export type NumberNotation = typeof NumberNotation.Type
export declare namespace NumberNotation {
  /**
   * The notation names.
   *
   * @see {@link NumberNotation} for the schema that distinguishes the cases including `"Standard"` and `"Scientific"`
   * @category models
   */
  export type Encoded = "Standard" | "Scientific" | "Engineering" | "Compact"
}

/**
 * Which way the digits past the last one shown are rounded: up, down, or to the closest with halves away from zero.
 *
 * @see {@link NumberRounding.Encoded} for the input alternatives including `"Ceil"` and `"Floor"`
 * @category models
 */
export const NumberRounding = LiteralKit(["Ceil", "Floor", "RoundClosest"]).pipe(
  $I.annotate("NumberRounding", {
    description:
      "Which way the digits past the last one shown are rounded: up, down, or to the closest with halves away from zero."
  })
)
export type NumberRounding = typeof NumberRounding.Type
export declare namespace NumberRounding {
  /**
   * The rounding names.
   *
   * @see {@link NumberRounding} for the schema that distinguishes the cases including `"Ceil"` and `"Floor"`
   * @category models
   */
  export type Encoded = "Ceil" | "Floor" | "RoundClosest"
}

/**
 * Which of two digit limits wins when both are set: the one that shows more digits or the one that shows fewer.
 *
 * @see {@link NumberPrecisionWins.Encoded} for the input alternatives `"MorePrecision"` and `"LessPrecision"`
 * @category models
 */
export const NumberPrecisionWins = LiteralKit(["MorePrecision", "LessPrecision"]).pipe(
  $I.annotate("NumberPrecisionWins", {
    description:
      "Which of two digit limits wins when both are set: the one that shows more digits or the one that shows fewer."
  })
)
export type NumberPrecisionWins = typeof NumberPrecisionWins.Type
export declare namespace NumberPrecisionWins {
  /**
   * The names of the two limits.
   *
   * @see {@link NumberPrecisionWins} for the schema that distinguishes the cases `"MorePrecision"` and `"LessPrecision"`
   * @category models
   */
  export type Encoded = "MorePrecision" | "LessPrecision"
}

/**
 * What a number is: a plain number, an amount in a currency, a quantity in a unit, or a fraction written as a percent.
 *
 * **Details**
 *
 * The currency is an ISO 4217 code and the unit one of the units Intl knows (`kilogram`, `liter`); a code or a unit
 * the engine does not know makes the number formatter answer none.
 *
 * **Example** (A number in kilograms)
 *
 * ```ts
 * import { NumberStyle } from "@beep/locale/Formatters"
 *
 * const weight = NumberStyle.cases.Unit.make({ unit: "kilogram" })
 * NumberStyle.guards.Unit(weight) // => true
 * ```
 *
 * @see {@link NumberStyle.Encoded} for the cases tagged `Plain` and `Currency` among others
 * @category models
 */
export const NumberStyle = S.TaggedUnion({
  Plain: {},
  Currency: { code: S.String.annotateKey({ description: "The ISO 4217 code of the currency." }) },
  Unit: { unit: S.String.annotateKey({ description: "The unit, as Intl names it." }) },
  Percent: {}
}).pipe(
  $I.annotate("NumberStyle", {
    description:
      "What a number is: a plain number, an amount in a currency, a quantity in a unit, or a fraction written as a percent."
  })
)
export type NumberStyle = typeof NumberStyle.Type
export declare namespace NumberStyle {
  /**
   * `NumberStyle` on the wire.
   *
   * @see {@link NumberStyle} for the schema that checks the cases tagged `Plain` and `Currency` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Plain" }
    | { readonly _tag: "Currency"; readonly code: string }
    | { readonly _tag: "Unit"; readonly unit: string }
    | { readonly _tag: "Percent" }
}

/**
 * The digit limits of a number, each only where set: the least integer digits, the least and most fraction digits,
 * and the least and most significant digits.
 *
 * **When to use**
 *
 * To declare a number format's digit limits in a schema of its own that is written through {@link NumberOptions}: both
 * then hold the same fields under the same names on the wire.
 *
 * @category models
 */
export const numberDigitFields = {
  minimumIntegerDigits: S.OptionFromOptionalKey(S.Int).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Least number of digits before the decimal point, padded with zeros." }),
    $I.annotate("MinimumIntegerDigits", {
      description: "Least number of digits before the decimal point, padded with zeros."
    })
  ),
  minimumFractionDigits: S.OptionFromOptionalKey(S.Int).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Least number of digits after the decimal point, padded with zeros." }),
    $I.annotate("MinimumFractionDigits", {
      description: "Least number of digits after the decimal point, padded with zeros."
    })
  ),
  maximumFractionDigits: S.OptionFromOptionalKey(S.Int).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Most digits after the decimal point; the rest is rounded away." }),
    $I.annotate("MaximumFractionDigits", {
      description: "Most digits after the decimal point; the rest is rounded away."
    })
  ),
  minimumSignificantDigits: S.OptionFromOptionalKey(S.Int).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Least number of significant digits, padded with zeros." }),
    $I.annotate("MinimumSignificantDigits", { description: "Least number of significant digits, padded with zeros." })
  ),
  maximumSignificantDigits: S.OptionFromOptionalKey(S.Int).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "Most significant digits; the rest is rounded away." }),
    $I.annotate("MaximumSignificantDigits", { description: "Most significant digits; the rest is rounded away." })
  )
} as const

/**
 * How one number is written: its style, its grouping, its digits, its notation and its rounding, each only where set.
 *
 * **Details**
 *
 * A setting left out is the language's own. Every digit count is a whole number.
 *
 * **Example** (Two decimals, compact)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { NumberOptions } from "@beep/locale/Formatters"
 *
 * const options = NumberOptions.make({ maximumFractionDigits: O.some(2), notation: O.some("Compact") })
 * const facts = [options.style._tag, O.isNone(options.grouping)]
 * facts // => ["Plain", true]
 * ```
 *
 * @see {@link NumberOptions.Encoded} for fields such as `style` and `grouping`
 * @category models
 */
export class NumberOptions extends S.Opaque<NumberOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    style: NumberStyle.pipe(
      S.withConstructorDefault(Effect.succeed(NumberStyle.cases.Plain.make({}))),
      S.annotateKey({ description: "What the number is: plain, money, a quantity in a unit or a percent." })
    ),
    grouping: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Whether digits are grouped with the language's separators." })
    ),
    ...numberDigitFields,
    notation: S.OptionFromOptionalKey(NumberNotation).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "How the magnitude is written." })
    ),
    rounding: S.OptionFromOptionalKey(NumberRounding).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Which way the digits past the last one shown are rounded." })
    ),
    precisionWins: S.OptionFromOptionalKey(NumberPrecisionWins).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Which limit wins when both fraction and significant digits are limited." })
    )
  }).pipe(
    $I.annotate("NumberOptions", {
      description:
        "How one number is written: its style, its grouping, its digits, its notation and its rounding, each only where set."
    })
  )
) {}

export declare namespace NumberOptions {
  /**
   * `NumberOptions` on the wire.
   *
   * @see {@link NumberOptions} for the schema that checks fields such as `style` and `grouping`
   * @category models
   */
  export interface Encoded {
    readonly style: NumberStyle.Encoded
    readonly grouping?: boolean
    readonly minimumIntegerDigits?: number
    readonly minimumFractionDigits?: number
    readonly maximumFractionDigits?: number
    readonly minimumSignificantDigits?: number
    readonly maximumSignificantDigits?: number
    readonly notation?: NumberNotation.Encoded
    readonly rounding?: NumberRounding.Encoded
    readonly precisionWins?: NumberPrecisionWins.Encoded
  }
}

/**
 * The parts of a date shown: the day with its weekday, the year and month, the month and day, the day with its time to
 * the second, the day with its time to the minute, the time alone, or the time to the minute on a 24-hour clock.
 *
 * @see {@link DateShape.Encoded} for the input alternatives including `"Day"` and `"YearAndMonth"`
 * @category models
 */
export const DateShape = LiteralKit([
  "Day",
  "YearAndMonth",
  "MonthAndDay",
  "DayAndTime",
  "DayAndShortTime",
  "Time",
  "HourAndMinute"
]).pipe(
  $I.annotate("DateShape", {
    description:
      "The parts of a date shown: the day with its weekday, the year and month, the month and day, the day with its time to the second, the day with its time to the minute, the time alone, or the time to the minute on a 24-hour clock."
  })
)
export type DateShape = typeof DateShape.Type
export declare namespace DateShape {
  /**
   * The shape names.
   *
   * @see {@link DateShape} for the schema that distinguishes the cases including `"Day"` and `"YearAndMonth"`
   * @category models
   */
  export type Encoded =
    | "Day"
    | "YearAndMonth"
    | "MonthAndDay"
    | "DayAndTime"
    | "DayAndShortTime"
    | "Time"
    | "HourAndMinute"
}

/**
 * The unit a time from now is said in.
 *
 * @see {@link RelativeUnit.Encoded} for the input alternatives including `"Second"` and `"Minute"`
 * @category models
 */
export const RelativeUnit = LiteralKit(["Second", "Minute", "Hour", "Day"]).pipe(
  $I.annotate("RelativeUnit", { description: "The unit a time from now is said in." })
)
export type RelativeUnit = typeof RelativeUnit.Type
export declare namespace RelativeUnit {
  /**
   * The unit names.
   *
   * @see {@link RelativeUnit} for the schema that distinguishes the cases including `"Second"` and `"Minute"`
   * @category models
   */
  export type Encoded = "Second" | "Minute" | "Hour" | "Day"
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
  /**
   * The order a person sorts names in: letters compared without case or accents, the digits in a name read as
   * numbers, so "Item 2" comes before "Item 10".
   *
   * **Example** (Sort item names as a person reads them)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import * as English from "@beep/locale/English"
   *
   * A.sort(["Item 10", "item 2", "Árbol"], English.formatters.sortOrder)
   * // => ["Árbol", "item 2", "Item 10"]
   * ```
   */
  readonly sortOrder: Order.Order<string>
  /** A number written as its options say, from its exact digits; none when the engine refuses a setting, a currency or a unit. */
  readonly number: {
    /**
     * Data-last. Capture the options before writing numbers.
     *
     * **Example** (Write quantities in kilograms)
     *
     * ```ts
     * import * as BigDecimal from "effect/BigDecimal"
     * import * as O from "effect/Option"
     *
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     * import { NumberOptions, NumberStyle } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     *
     * const kilograms = formatters.number(NumberOptions.make({ style: NumberStyle.cases.Unit.make({ unit: "kilogram" }) }))
     * kilograms(BigDecimal.make(125n, 1)) // => O.some("12.5 kg")
     * ```
     */
    (options: NumberOptions): (amount: BigDecimal.BigDecimal) => O.Option<string>
    /**
     * Data-first. Write one number with its options.
     *
     * **Example** (Refuse a unit the engine does not know)
     *
     * ```ts
     * import * as BigDecimal from "effect/BigDecimal"
     * import * as O from "effect/Option"
     *
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     * import { NumberOptions, NumberStyle } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     *
     * const boxes = NumberOptions.make({ style: NumberStyle.cases.Unit.make({ unit: "box" }) })
     * O.isNone(formatters.number(BigDecimal.make(3n, 0), boxes)) // => true
     * ```
     */
    (amount: BigDecimal.BigDecimal, options: NumberOptions): O.Option<string>
  }
  /** An instant's date in a named zone, showing the parts its shape names. */
  readonly dateIn: {
    /**
     * Data-last. Capture the zone and the shape before writing instants.
     *
     * **Example** (Write the day in Tokyo)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     * const tokyoDay = formatters.dateIn(DateTime.zoneMakeNamedUnsafe("Asia/Tokyo"), "Day")
     * tokyoDay(DateTime.makeUnsafe("2024-01-04T20:00:00.000Z")) // => "Fri, Jan 5, 2024"
     * ```
     */
    (zone: DateTime.TimeZone.Named, shape: DateShape): (at: DateTime.Utc) => string
    /**
     * Data-first. Write one instant in a zone.
     *
     * **Example** (Write the year and month in UTC)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     * const utc = DateTime.zoneMakeNamedUnsafe("UTC")
     * formatters.dateIn(DateTime.makeUnsafe("2024-01-04T20:00:00.000Z"), utc, "YearAndMonth") // => "January 2024"
     * ```
     */
    (at: DateTime.Utc, zone: DateTime.TimeZone.Named, shape: DateShape): string
  }
  /** A time from now in whole units, as the language says it: "in 2 hours", "yesterday". */
  readonly relative: {
    /**
     * Data-last. Capture the unit before saying amounts.
     *
     * **Example** (Say hours from now)
     *
     * ```ts
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     * const hours = formatters.relative("Hour")
     * const said = [hours(2), hours(-3)]
     * said // => ["in 2 hours", "3 hours ago"]
     * ```
     */
    (unit: RelativeUnit): (amount: number) => string
    /**
     * Data-first. Say one amount in its unit.
     *
     * **Example** (Say yesterday)
     *
     * ```ts
     * import * as English from "@beep/locale/English"
     * import type { Formatters } from "@beep/locale/Formatters"
     *
     * const formatters: Formatters = English.formatters
     * formatters.relative(-1, "Day") // => "yesterday"
     * ```
     */
    (amount: number, unit: RelativeUnit): string
  }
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

const notations = {
  Standard: "standard",
  Scientific: "scientific",
  Engineering: "engineering",
  Compact: "compact"
} as const satisfies Record<NumberNotation, Intl.NumberFormatOptions["notation"]>

const roundings = {
  Ceil: "ceil",
  Floor: "floor",
  RoundClosest: "halfExpand"
} as const satisfies Record<NumberRounding, Intl.NumberFormatOptions["roundingMode"]>

const precisions = {
  MorePrecision: "morePrecision",
  LessPrecision: "lessPrecision"
} as const satisfies Record<NumberPrecisionWins, Intl.NumberFormatOptions["roundingPriority"]>

const dayParts = { weekday: "short", year: "numeric", month: "short", day: "numeric" } as const

const dateShapes = {
  Day: dayParts,
  YearAndMonth: { year: "numeric", month: "long" },
  MonthAndDay: { month: "long", day: "numeric" },
  DayAndTime: { ...dayParts, hour: "numeric", minute: "2-digit", second: "2-digit" },
  DayAndShortTime: { dateStyle: "medium", timeStyle: "short" },
  Time: { timeStyle: "medium" },
  HourAndMinute: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
} as const satisfies Record<DateShape, Intl.DateTimeFormatOptions>

const relativeUnits = {
  Second: "second",
  Minute: "minute",
  Hour: "hour",
  Day: "day"
} as const satisfies Record<RelativeUnit, Intl.RelativeTimeFormatUnit>

const styleOptions = NumberStyle.match({
  Plain: (): Intl.NumberFormatOptions => ({}),
  Currency: ({ code }): Intl.NumberFormatOptions => ({ style: "currency", currency: code }),
  Unit: ({ unit }): Intl.NumberFormatOptions => ({ style: "unit", unit }),
  Percent: (): Intl.NumberFormatOptions => ({ style: "percent" })
})

const makeNumberFormat = O.liftThrowable(
  (locale: string, options: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options)
)

// The engine's number format for the options, or none when it refuses one of them.
const numberFormatOf: {
  (locale: string, options: NumberOptions): O.Option<Intl.NumberFormat>
  (options: NumberOptions): (locale: string) => O.Option<Intl.NumberFormat>
} = dual(2, (locale: string, options: NumberOptions): O.Option<Intl.NumberFormat> =>
  makeNumberFormat(locale, {
    ...styleOptions(options.style),
    ...O.match(options.grouping, { onNone: () => ({}), onSome: (grouping) => ({ useGrouping: grouping }) }),
    ...O.match(options.minimumIntegerDigits, {
      onNone: () => ({}),
      onSome: (minimumIntegerDigits) => ({ minimumIntegerDigits })
    }),
    ...O.match(options.minimumFractionDigits, {
      onNone: () => ({}),
      onSome: (minimumFractionDigits) => ({ minimumFractionDigits })
    }),
    ...O.match(options.maximumFractionDigits, {
      onNone: () => ({}),
      onSome: (maximumFractionDigits) => ({ maximumFractionDigits })
    }),
    ...O.match(options.minimumSignificantDigits, {
      onNone: () => ({}),
      onSome: (minimumSignificantDigits) => ({ minimumSignificantDigits })
    }),
    ...O.match(options.maximumSignificantDigits, {
      onNone: () => ({}),
      onSome: (maximumSignificantDigits) => ({ maximumSignificantDigits })
    }),
    ...O.match(options.notation, { onNone: () => ({}), onSome: (notation) => ({ notation: notations[notation] }) }),
    ...O.match(options.rounding, { onNone: () => ({}), onSome: (rounding) => ({ roundingMode: roundings[rounding] }) }),
    ...O.match(options.precisionWins, {
      onNone: () => ({}),
      onSome: (wins) => ({ roundingPriority: precisions[wins] })
    })
  })
)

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
  const sortCollator = new Intl.Collator(locale, { sensitivity: "base", numeric: true })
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
  const sortOrder: Formatters["sortOrder"] = (self, that) => Num.sign(sortCollator.compare(self, that))
  const number: Formatters["number"] = dual(
    2,
    (amount: BigDecimal.BigDecimal, options: NumberOptions): O.Option<string> =>
      O.map(numberFormatOf(locale, options), (format) => {
        const exact = BigDecimal.normalize(amount)
        // Decimal text, so no number goes through a float on its way to the screen.
        const text = `${exact.value}e${-exact.scale}`
        return isDecimalText(text) ? format.format(text) : BigDecimal.format(exact)
      })
  )
  const dateIn: Formatters["dateIn"] = dual(
    3,
    (at: DateTime.Utc, zone: DateTime.TimeZone.Named, shape: DateShape): string =>
      DateTime.formatIntl(at, new Intl.DateTimeFormat(locale, { ...dateShapes[shape], timeZone: zone.id }))
  )
  const relatives = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  const relative: Formatters["relative"] = dual(2, (amount: number, unit: RelativeUnit): string =>
    relatives.format(amount, relativeUnits[unit])
  )
  return { reader, count, money, day, moment, list, pluralCategory, order, sortOrder, number, dateIn, relative }
}
