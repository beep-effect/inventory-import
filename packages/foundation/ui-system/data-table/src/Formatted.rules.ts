/**
 * Drawing a cell through a formatting rule: the column's value made into what the rule prints (a number as its exact
 * digits, a day, an instant, a yes or no, a text), and the rule's sibling read from the same row as text. The rule reads
 * the row; the cell receives only the printed text.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as React from "react"

import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { CalendarDay } from "@beep/schema/LocalDate"
import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { NumberFormat, NumberFormatOptions, ValueFormat } from "@beep/table-schema/ValueFormat"
import type { FormatContext } from "@beep/table-schema/ValueFormatBehavior"
import { FormatInput, FormatRefused, formatValue } from "@beep/table-schema/ValueFormatBehavior"

import { shortestFloat } from "./CellFormat.rules.ts"
import { Drawn } from "./Kit.rules.ts"

const number = (value: O.Option<BigDecimal.BigDecimal>): O.Option<FormatInput> =>
  O.map(value, (digits) => FormatInput.cases.Number.make({ value: digits }))

/**
 * What a rule prints of a value the column holds, by the column's data type: a number as its exact decimal digits (a
 * float by the fewest digits that read back as it, as its cell writes it), a day, an instant, a yes or no, a text.
 * A list or a group of fields has none: no rule of the port prints one.
 *
 * @category formatting
 */
export const formatInputOf: {
  /**
   * Data-last: the value first, for a pipe from the column's data type.
   *
   * **Example** (A text value)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { FormatInput } from "@beep/table-schema/ValueFormatBehavior"
   * import { formatInputOf } from "@inventory/data-table/Formatted.rules"
   *
   * pipe("String" as const, formatInputOf("Bolt")) // => O.some(FormatInput.cases.Text.make({ value: "Bolt" }))
   * ```
   */
  (value: unknown): (tag: PropertyTypeKind) => O.Option<FormatInput>
  /**
   * Data-first: the column's data type and the value.
   *
   * **Example** (A value of another type prints nothing)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { formatInputOf } from "@inventory/data-table/Formatted.rules"
   *
   * formatInputOf("Boolean", "yes") // => O.none()
   * ```
   */
  (tag: PropertyTypeKind, value: unknown): O.Option<FormatInput>
} = dual(2, (tag: PropertyTypeKind, value: unknown): O.Option<FormatInput> =>
  PropertyTypeKind.matchOrElse(
    tag,
    {
      Float: () => (P.isNumber(value) ? number(BigDecimal.fromNumber(shortestFloat(value))) : O.none()),
      Long: () =>
        P.isBigInt(value)
          ? pipe(value, BigDecimal.fromBigInt, O.some, number)
          : P.isNumber(value)
            ? number(BigDecimal.fromNumber(value))
            : O.none(),
      Decimal: () => (BigDecimal.isBigDecimal(value) ? pipe(value, O.some, number) : O.none()),
      Date: () => O.map(S.decodeUnknownOption(CalendarDay)(value), (day) => FormatInput.cases.Day.make({ value: day })),
      Timestamp: () =>
        DateTime.isDateTime(value)
          ? O.some(FormatInput.cases.Instant.make({ value: DateTime.toUtc(value) }))
          : O.none(),
      Boolean: () => (P.isBoolean(value) ? O.some(FormatInput.cases.Flag.make({ value })) : O.none()),
      String: () => (P.isString(value) ? O.some(FormatInput.cases.Text.make({ value })) : O.none()),
      Array: () => O.none(),
      Struct: () => O.none()
    },
    // A byte, a short, a whole number or a double: its exact decimal digits.
    () => (P.isNumber(value) ? number(BigDecimal.fromNumber(value)) : O.none())
  )
)

// A sibling's text: a text, or a present option of one; an empty text is none (PF1, in `siblingText`).
const textOf = (value: unknown): O.Option<string> =>
  P.isString(value) ? O.liftPredicate(value, Str.isNonEmpty) : O.isOption(value) ? O.flatMap(value, textOf) : O.none()

/**
 * The reader's settings a rule reads besides the row: the reader's formatters (the app's language and the reader's
 * zone), and now.
 *
 * @category models
 */
export interface ReaderSettings {
  readonly formatters: Formatters.Formatters
  readonly now: DateTime.Utc
}

// The formatters of whoever reads the screen: English, as every cell of the app is written, in the browser's zone.
const readerFormatters = Formatters.make(Reader.make({ tag: readerTags.english, zone: DateTime.zoneMakeLocal() }))

/**
 * The settings of whoever reads the screen at a moment: English, as every cell of the app is written, the browser's
 * zone, and the moment given, which a relative time ("in 2 hours", "yesterday") is read from. The moment comes from
 * the table's clock (`clock` in `Clock.atoms`); nothing here reads the time.
 *
 * **Example** (Settings read at a known moment)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { readerSettings } from "@inventory/data-table/Formatted.rules"
 *
 * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
 * DateTime.toEpochMillis(readerSettings(now).now) // => 1704362400000
 * ```
 *
 * @category constructors
 */
export const readerSettings = (now: DateTime.Utc): ReaderSettings => ({ formatters: readerFormatters, now })

/**
 * The context a rule prints in for one row: the reader's settings, and each sibling read from the row by name.
 *
 * @category constructors
 */
export const rowContext: {
  /**
   * Data-last: the reader's settings first, for a pipe from the row.
   *
   * **Example** (A rule reads the row's unit)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * pipe({ unit: "kg" }, rowContext(readerSettings(now))).sibling(PropertyApiName.make("unit")) // => O.some("kg")
   * ```
   */
  (settings: ReaderSettings): (row: unknown) => FormatContext
  /**
   * Data-first: the row and the reader's settings.
   *
   * **Example** (An empty sibling reads as none)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * rowContext({ unit: "" }, readerSettings(now)).sibling(PropertyApiName.make("unit")) // => O.none()
   * ```
   */
  (row: unknown, settings: ReaderSettings): FormatContext
} = dual(2, (row: unknown, settings: ReaderSettings): FormatContext => ({
  ...settings,
  sibling: (name) => (P.hasProperty(row, name) ? textOf(row[name]) : O.none())
}))

// The printed text, with the same text on hover, as a plain-text cell has it.
const Printed = (props: { readonly text: string }) => React.createElement("span", { title: props.text }, props.text)

/**
 * A present value of the column's own type, with the column's data type.
 *
 * @category models
 */
export interface TypedValue {
  readonly tag: PropertyTypeKind
  readonly value: unknown
}

/**
 * Prints a present value of the column's own type through a rule: the text, or why it cannot (a value no rule of its
 * kind prints is `NotItsValue`).
 *
 * @category formatting
 */
export const printFormatted: {
  /**
   * Data-last: the rule and the context first, for printing each value.
   *
   * **Example** (A value not of the column's type is not printed)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { printFormatted, readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * const printed = printFormatted(asANumber, rowContext({}, readerSettings(now)))({ tag: "Integer", value: "Bolt" })
   * pipe(printed, Result.getFailure, O.map((refusal) => refusal.reason)) // => O.some("NotItsValue")
   * ```
   */
  (rule: ValueFormat, context: FormatContext): (cell: TypedValue) => Result.Result<string, FormatRefused>
  /**
   * Data-first: the value, the rule and the context.
   *
   * **Example** (Print a whole number with its separators)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Result from "effect/Result"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { printFormatted, readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * printFormatted({ tag: "Integer", value: 1234 }, asANumber, rowContext({}, readerSettings(now))) // => Result.succeed("1,234")
   * ```
   */
  (cell: TypedValue, rule: ValueFormat, context: FormatContext): Result.Result<string, FormatRefused>
} = dual(3, (cell: TypedValue, rule: ValueFormat, context: FormatContext): Result.Result<string, FormatRefused> =>
  O.match(formatInputOf(cell.tag, cell.value), {
    onNone: () => Result.fail(FormatRefused.make({ reason: "NotItsValue", text: `${cell.value}` })),
    onSome: (input) => formatValue(input, rule, context)
  })
)

/**
 * Draws a present value of the column's own type through a rule: the printed text, or `Refused` with why and the
 * value as written.
 *
 * @category formatting
 */
export const drawFormatted: {
  /**
   * Data-last: the rule and the context first, for drawing each value.
   *
   * **Example** (A yes or no under a number's rule is refused)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { drawFormatted, readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * drawFormatted(asANumber, rowContext({}, readerSettings(now)))({ tag: "Boolean", value: true })._tag // => "Refused"
   * ```
   */
  (rule: ValueFormat, context: FormatContext): (cell: TypedValue) => Drawn
  /**
   * Data-first: the value, the rule and the context.
   *
   * **Example** (Draw a whole number through a rule)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { drawFormatted, readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * drawFormatted({ tag: "Integer", value: 1234 }, asANumber, rowContext({}, readerSettings(now)))._tag // => "Shown"
   * ```
   */
  (cell: TypedValue, rule: ValueFormat, context: FormatContext): Drawn
} = dual(3, (cell: TypedValue, rule: ValueFormat, context: FormatContext): Drawn =>
  Result.match(printFormatted(cell, rule, context), {
    onFailure: (refusal) => Drawn.Refused({ reason: refusal.reason, text: refusal.text }),
    onSuccess: (text) => Drawn.Shown({ element: React.createElement(Printed, { text }) })
  })
)

// -----------------------------------------------------------------------------
// Totals
// -----------------------------------------------------------------------------

// The decimals a number holds once its trailing zeros are dropped: 20580.0011 holds 4, 61542 none.
const decimalsOf = (input: FormatInput): number =>
  FormatInput.guards.Number(input) ? Math.max(BigDecimal.normalize(input.value).scale, 0) : 0

// A rule's settings widened to show `digits` decimals where the rule caps none (Intl's own cap is 3, a currency's its
// minor unit), never fewer than the rule's own minimum or `least`. A rule that caps the digits keeps its cap.
const widened: {
  (digits: number, least: number): (options: NumberFormatOptions) => NumberFormatOptions
  (options: NumberFormatOptions, digits: number, least: number): NumberFormatOptions
} = dual(3, (options: NumberFormatOptions, digits: number, least: number): NumberFormatOptions => {
  // `digits` decimals at least, and the minimum, at most 100.
  const atLeast = (minimum: number): O.Option<number> =>
    pipe(Math.max(digits, minimum), (digitsToShow) => Math.min(100, digitsToShow), O.some)
  return O.isSome(options.maximumFractionDigits) || O.isSome(options.maximumSignificantDigits)
    ? options
    : NumberFormatOptions.make({
        ...options,
        maximumFractionDigits: options.minimumFractionDigits.pipe(
          O.match({ onNone: () => atLeast(least), onSome: atLeast })
        )
      })
})

/**
 * A number rule that shows every digit a total holds: Standard, Currency, a unit and an affix print with as many
 * decimals as the value has where the rule caps none, so a sum of unit costs reads $20,580.0011, never $20,580.00. A
 * rule that sets its own decimals, scales the number (thousands, a percentage) or is not a number rule is kept.
 *
 * @category formatting
 */
export const everyDigit: {
  /**
   * Data-last: the value first, for a pipe from the rule.
   *
   * **Example** (A rule that sets its own decimals is kept)
   *
   * ```ts
   * import * as BigDecimal from "effect/BigDecimal"
   * import { pipe } from "effect/Function"
   * import { FormatInput } from "@beep/table-schema/ValueFormatBehavior"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { everyDigit } from "@inventory/data-table/Formatted.rules"
   *
   * const total = FormatInput.cases.Number.make({ value: BigDecimal.fromStringUnsafe("20580.0011") })
   * pipe(asANumber, everyDigit(total)) // => asANumber
   * ```
   */
  (value: FormatInput): (rule: ValueFormat) => ValueFormat
  /**
   * Data-first: the rule and the value.
   *
   * **Example** (A sum keeps the decimals it holds)
   *
   * ```ts
   * import * as BigDecimal from "effect/BigDecimal"
   * import * as DateTime from "effect/DateTime"
   * import * as Result from "effect/Result"
   * import { NumberFormat, NumberFormatOptions, ValueFormat } from "@beep/table-schema/ValueFormat"
   * import { FormatInput, formatValue } from "@beep/table-schema/ValueFormatBehavior"
   * import { everyDigit, readerSettings, rowContext } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * const total = FormatInput.cases.Number.make({ value: BigDecimal.fromStringUnsafe("20580.0011") })
   * const plain = ValueFormat.cases.Number.make({
   *   format: NumberFormat.cases.Standard.make({ baseFormatOptions: NumberFormatOptions.make({}) })
   * })
   * const rule = everyDigit(plain, total)
   * formatValue(total, rule, rowContext({}, readerSettings(now))) // => Result.succeed("20,580.0011")
   * ```
   */
  (rule: ValueFormat, value: FormatInput): ValueFormat
} = dual(2, (rule: ValueFormat, value: FormatInput): ValueFormat => {
  if (!ValueFormat.guards.Number(rule)) return rule
  const digits = decimalsOf(value)
  const number = rule.format
  const remade = (format: NumberFormat) => ValueFormat.cases.Number.make({ format })
  return NumberFormat.matchOrElse(
    number,
    {
      Standard: (number) =>
        remade(
          NumberFormat.cases.Standard.make({
            ...number,
            baseFormatOptions: widened(number.baseFormatOptions, digits, 0)
          })
        ),
      Currency: (number) =>
        remade(
          NumberFormat.cases.Currency.make({
            ...number,
            baseFormatOptions: widened(number.baseFormatOptions, digits, 2)
          })
        ),
      StandardUnit: (number) =>
        remade(
          NumberFormat.cases.StandardUnit.make({
            ...number,
            baseFormatOptions: widened(number.baseFormatOptions, digits, 0)
          })
        ),
      CustomUnit: (number) =>
        remade(
          NumberFormat.cases.CustomUnit.make({
            ...number,
            baseFormatOptions: widened(number.baseFormatOptions, digits, 0)
          })
        ),
      Affix: (number) =>
        remade(
          NumberFormat.cases.Affix.make({ ...number, baseFormatOptions: widened(number.baseFormatOptions, digits, 0) })
        )
    },
    () => rule
  )
})

/**
 * Draws a total through a rule at a moment: the value of the data type it is drawn as, every digit it holds kept
 * ({@link everyDigit}), and the one unit its rows share as every sibling the rule reads, since a total has no row.
 *
 * @category formatting
 */
export const drawTotalFormatted: {
  /**
   * Data-last: the rule, the unit and the moment first, for drawing each total.
   *
   * **Example** (A list has no total to print)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { drawTotalFormatted } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * drawTotalFormatted(asANumber, O.none(), now)({ tag: "Array", value: [] })._tag // => "Refused"
   * ```
   */
  (rule: ValueFormat, unit: O.Option<string>, now: DateTime.Utc): (cell: TypedValue) => Drawn
  /**
   * Data-first: the total, the rule, the unit and the moment.
   *
   * **Example** (Draw a sum through a number's rule)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { asANumber } from "@inventory/data-table/FormatChoice.rules"
   * import { drawTotalFormatted } from "@inventory/data-table/Formatted.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
   * drawTotalFormatted({ tag: "Integer", value: 1234 }, asANumber, O.none(), now)._tag // => "Shown"
   * ```
   */
  (cell: TypedValue, rule: ValueFormat, unit: O.Option<string>, now: DateTime.Utc): Drawn
} = dual(4, (cell: TypedValue, rule: ValueFormat, unit: O.Option<string>, now: DateTime.Utc): Drawn =>
  O.match(formatInputOf(cell.tag, cell.value), {
    onNone: () => Drawn.Refused({ reason: "NotItsValue", text: `${cell.value}` }),
    onSome: (input) => drawFormatted(cell, everyDigit(rule, input), { ...readerSettings(now), sibling: () => unit })
  })
)
