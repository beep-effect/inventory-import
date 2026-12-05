/**
 * Printing one value by a formatting rule: a number through its digits (never a float), a day from its own year,
 * month and day, an instant in a zone, a yes or no in the rule's words. A value a rule cannot print is a refusal with
 * its reason, never a throw.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import * as Formatters from "@beep/locale/Formatters"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import type { PropertyApiName } from "../Identifier/Identifier.model.ts"
import { Day } from "../Value/Value.model.ts"
import type { NumberFormatDuration, NumberFormatOptions, ValueFormat } from "./ValueFormat.model.ts"
import {
  DatetimeFormat,
  DatetimeTimezone,
  DurationFormatStyle,
  NumberFormat,
  PropertyOrConstant
} from "./ValueFormat.model.ts"
import { ValueFormat as ValueFormatSchema } from "./ValueFormat.model.ts"
import { DatetimePreset } from "./ValueFormat.values.ts"

// -----------------------------------------------------------------------------
// What a rule prints
// -----------------------------------------------------------------------------

const FormatInputKind = LiteralKit(["Number", "Day", "Instant", "Flag", "Text"])

/**
 * A number to print: every numeric type, held exactly as a decimal.
 *
 * @category models
 */
export class NumberInput extends S.Opaque<NumberInput, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Number"),
    value: S.BigDecimal.annotateKey({ description: "The number, exactly." })
  }).pipe($I.annotate("NumberInput", { description: "A number to print, held exactly as a decimal." }))
) {}

export declare namespace NumberInput {
  export interface Encoded {
    readonly type: "Number"
    readonly value: BigDecimal.BigDecimal
  }
}

/**
 * A day on the calendar to print.
 *
 * @category models
 */
export class DayInput extends S.Opaque<DayInput, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Day"),
    value: Day.annotateKey({ description: "The day, year-month-day." })
  }).pipe($I.annotate("DayInput", { description: "A day on the calendar to print." }))
) {}

export declare namespace DayInput {
  export interface Encoded {
    readonly type: "Day"
    readonly value: Day.Encoded
  }
}

/**
 * An instant to print.
 *
 * @category models
 */
export class InstantInput extends S.Opaque<InstantInput, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Instant"),
    value: S.DateTimeUtc.annotateKey({ description: "The instant." })
  }).pipe($I.annotate("InstantInput", { description: "An instant to print." }))
) {}

export declare namespace InstantInput {
  export interface Encoded {
    readonly type: "Instant"
    readonly value: DateTime.Utc
  }
}

/**
 * A yes or no to print.
 *
 * @category models
 */
export class FlagInput extends S.Opaque<FlagInput, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Flag"),
    value: S.Boolean.annotateKey({ description: "The yes or no." })
  }).pipe($I.annotate("FlagInput", { description: "A yes or no to print." }))
) {}

export declare namespace FlagInput {
  export interface Encoded {
    readonly type: "Flag"
    readonly value: boolean
  }
}

/**
 * A text to print.
 *
 * @category models
 */
export class TextInput extends S.Opaque<TextInput, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Text"),
    value: S.String.annotateKey({ description: "The text." })
  }).pipe($I.annotate("TextInput", { description: "A text to print." }))
) {}

export declare namespace TextInput {
  export interface Encoded {
    readonly type: "Text"
    readonly value: string
  }
}

/**
 * What a formatting rule prints: a number, a day, an instant, a yes or no, or a text.
 *
 * @category models
 */
export const FormatInput = FormatInputKind.mapMembers(() =>
  Tuple.make(NumberInput, DayInput, InstantInput, FlagInput, TextInput)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("FormatInput", {
    description: "What a formatting rule prints: a number, a day, an instant, a flag, a text."
  })
)

/**
 * Runtime type of {@link FormatInput}.
 *
 * @category models
 */
export type FormatInput = typeof FormatInput.Type
export declare namespace FormatInput {
  export type Encoded =
    | NumberInput.Encoded
    | DayInput.Encoded
    | InstantInput.Encoded
    | FlagInput.Encoded
    | TextInput.Encoded
}

/**
 * Why a rule could not print a value.
 *
 * @category models
 */
export const FormatRefusedReason = LiteralKit([
  "NotItsValue",
  "NotACurrencyCode",
  "NotAUnit",
  "NotAnInteger",
  "NoLabel",
  "NoLookup",
  "NotAZone",
  "BadSettings"
]).pipe($I.annotate("FormatRefusedReason", { description: "Why a formatting rule could not print a value." }))

/**
 * Runtime type of {@link FormatRefusedReason}.
 *
 * @category models
 */
export type FormatRefusedReason = typeof FormatRefusedReason.Type
export declare namespace FormatRefusedReason {
  export type Encoded =
    | "NotItsValue"
    | "NotACurrencyCode"
    | "NotAUnit"
    | "NotAnInteger"
    | "NoLabel"
    | "NoLookup"
    | "NotAZone"
    | "BadSettings"
}

/**
 * A value a rule could not print, with why and the text at fault: a currency code or a unit the locale does not know,
 * a fraction where a label needs a whole number, a number with no label, a zone that is not one.
 *
 * @category models
 */
export class FormatRefused extends S.Opaque<FormatRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: FormatRefusedReason.annotateKey({ description: "Why the rule could not print the value." }),
    text: S.String.annotateKey({ description: "The text at fault: the value, the code, the unit or the zone." })
  }).pipe($I.annotate("FormatRefused", { description: "A value a formatting rule could not print, with why." }))
) {}

/**
 * Companion namespace for {@link FormatRefused}.
 *
 * @category type-level
 */
export declare namespace FormatRefused {
  /**
   * Encoded form of {@link FormatRefused}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly reason: FormatRefusedReason
    readonly text: string
  }
}

/**
 * What printing reads besides the value and the rule: the locale, the reader's zone, the moment now (for "5 minutes
 * ago"), and the text of a sibling property of the same row, by name. The rule reads the sibling; the cell never
 * receives the row.
 *
 * @category models
 */
export interface FormatContext {
  readonly locale: string
  readonly zone: string
  readonly now: DateTime.Utc
  readonly sibling: (name: PropertyApiName) => O.Option<string>
}

// -----------------------------------------------------------------------------
// Text a rule reads
// -----------------------------------------------------------------------------

// PF1, the port's rule and not asked: a sibling that holds no text (absent, or empty) gives none, and the rule prints
// the value alone, as the port says of a property lookup that is null: no unit, no
// currency symbol, no affix; an instant's fixed zone falls back to the reader's. Items' UoM is a required code, so no
// row of the samples meets this today.
/**
 * The text a rule needs: the constant, or the sibling's text, none when the sibling holds none.
 *
 * @category formatting
 */
export const siblingText: {
  (context: FormatContext): (source: PropertyOrConstant) => O.Option<string>
  (source: PropertyOrConstant, context: FormatContext): O.Option<string>
} = dual(2, (source: PropertyOrConstant, context: FormatContext): O.Option<string> =>
  PropertyOrConstant.guards.Constant(source)
    ? O.some(source.value)
    : O.filter(context.sibling(source.propertyApiName), Str.isNonEmpty)
)

const refused: {
  (text: string): (reason: FormatRefusedReason) => Result.Result<string, FormatRefused>
  (reason: FormatRefusedReason, text: string): Result.Result<string, FormatRefused>
} = dual(2, (reason: FormatRefusedReason, text: string): Result.Result<string, FormatRefused> =>
  Result.fail(FormatRefused.make({ reason, text }))
)

// -----------------------------------------------------------------------------
// Numbers
// -----------------------------------------------------------------------------

const numericText = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i
const isNumericText = (text: string): text is `${number}` => numericText.test(text)

const notations = {
  Standard: "standard",
  Scientific: "scientific",
  Engineering: "engineering",
  Compact: "compact"
} as const

const roundings = { Ceil: "ceil", Floor: "floor", RoundClosest: "halfExpand" } as const

// The rule's settings as Intl's, each only where the rule sets it.
const intlOptions = (options: NumberFormatOptions): Intl.NumberFormatOptions => ({
  ...O.match(options.useGrouping, { onNone: () => ({}), onSome: (useGrouping) => ({ useGrouping }) }),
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
  ...O.match(options.roundingMode, { onNone: () => ({}), onSome: (mode) => ({ roundingMode: roundings[mode] }) })
})

// A decimal's own digits through Intl, so nothing passes through a float; a negative in parentheses where the rule
// says. Intl rejecting the settings, the currency or the unit is a refusal of `reason`, never a throw.
const throughIntl: {
  (
    options: NumberFormatOptions,
    extra: Intl.NumberFormatOptions,
    context: FormatContext,
    reason: FormatRefusedReason,
    fault: string
  ): (value: BigDecimal.BigDecimal) => Result.Result<string, FormatRefused>
  (
    value: BigDecimal.BigDecimal,
    options: NumberFormatOptions,
    extra: Intl.NumberFormatOptions,
    context: FormatContext,
    reason: FormatRefusedReason,
    fault: string
  ): Result.Result<string, FormatRefused>
} = dual(
  6,
  (
    value: BigDecimal.BigDecimal,
    options: NumberFormatOptions,
    extra: Intl.NumberFormatOptions,
    context: FormatContext,
    reason: FormatRefusedReason,
    fault: string
  ): Result.Result<string, FormatRefused> => {
    const parenthesis = O.contains(options.convertNegativeToParenthesis, true) && BigDecimal.isNegative(value)
    const shown = parenthesis ? BigDecimal.abs(value) : value
    const digits = BigDecimal.format(shown)
    return Result.mapError(
      Result.map(
        isNumericText(digits)
          ? Formatters.forLanguageTag(context.locale).number(digits, { ...intlOptions(options), ...extra })
          : Result.succeed(digits),
        (text) => (parenthesis ? `(${text})` : text)
      ),
      () => FormatRefused.make({ reason, text: fault })
    )
  }
)

// The decimal point moved `places` to the left, exactly: 3911 by 3 is 3.911, 0.125 by -2 is 12.5.
const movePoint: {
  (places: number): (value: BigDecimal.BigDecimal) => BigDecimal.BigDecimal
  (value: BigDecimal.BigDecimal, places: number): BigDecimal.BigDecimal
} = dual(2, (value: BigDecimal.BigDecimal, places: number): BigDecimal.BigDecimal =>
  BigDecimal.make(value.value, value.scale + places)
)

const scaleSettings = { Thousands: [3, "K"], Millions: [6, "M"], Billions: [9, "B"] } as const

// Changed in the port: a scale that caps its decimals and sets no significant digits keeps two significant digits
// where the cap would give fewer, so 2,455 in millions reads 0.0025M, never 0M (a wrong number on screen); 2,455 in
// thousands still reads 2.5K.
const keptNonZero = (options: NumberFormatOptions): Intl.NumberFormatOptions =>
  O.isSome(options.maximumFractionDigits) && O.isNone(options.maximumSignificantDigits)
    ? { maximumSignificantDigits: 2, roundingPriority: "morePrecision" }
    : {}

const ratioSettings = { Percentage: [-2, "%"], PerMille: [-3, "‰"], BasisPoints: [-4, " bp"] } as const

const durationUnits = [
  { short: "d", one: "day", many: "days", ms: 86_400_000n },
  { short: "h", one: "hour", many: "hours", ms: 3_600_000n },
  { short: "m", one: "minute", many: "minutes", ms: 60_000n },
  { short: "s", one: "second", many: "seconds", ms: 1000n }
] as const

const precisionDepth = { Days: 1, Hours: 2, Minutes: 3, Seconds: 4, Auto: 4 } as const

const two = (value: bigint): string => pipe(`${value}`, Str.padStart(2, "0"))

// A duration written by hand, so the tests (Node 22, which has no Intl.DurationFormat) and the screen agree: whole
// parts of the units the precision keeps, the rest dropped (toward zero).
const formatDuration: {
  (value: BigDecimal.BigDecimal, rule: NumberFormatDuration): string
  (rule: NumberFormatDuration): (value: BigDecimal.BigDecimal) => string
} = dual(2, (value: BigDecimal.BigDecimal, rule: NumberFormatDuration): string => {
  const inMs = rule.inputUnit === "Seconds" ? movePoint(value, -3) : value
  const whole = BigDecimal.scale(inMs, 0).value
  const sign = whole < 0n ? "-" : ""
  const total = whole < 0n ? -whole : whole
  if (DurationFormatStyle.guards.Timecode(rule.formatStyle)) {
    const hours = total / 3_600_000n
    const minutes = (total % 3_600_000n) / 60_000n
    const seconds = (total % 60_000n) / 1000n
    return `${sign}${two(hours)}:${two(minutes)}:${two(seconds)}`
  }
  const full = O.contains(rule.formatStyle.showFullUnits, true)
  const units = O.match(rule.precision, {
    onNone: () => durationUnits,
    onSome: (precision) => A.take(durationUnits, precisionDepth[precision])
  })
  const parts = A.map(units, (unit, index) => {
    const above = index === 0 ? total : total % A.getUnsafe(units, index - 1).ms
    return { unit, count: above / unit.ms }
  })
  const word = (part: (typeof parts)[number]) =>
    full ? `${part.count} ${part.count === 1n ? part.unit.one : part.unit.many}` : `${part.count}${part.unit.short}`
  const shown = A.filter(parts, (part) => part.count !== 0n)
  const written = A.match(shown, {
    onEmpty: () =>
      O.match(A.last(units), {
        onNone: () => word({ unit: durationUnits[3], count: 0n }),
        onSome: (smallest) => word({ unit: smallest, count: 0n })
      }),
    onNonEmpty: (parts) => A.join(A.map(parts, word), " ")
  })
  return `${sign}${written}`
})

const formatNumber: {
  (value: BigDecimal.BigDecimal, format: NumberFormat, context: FormatContext): Result.Result<string, FormatRefused>
  (format: NumberFormat, context: FormatContext): (value: BigDecimal.BigDecimal) => Result.Result<string, FormatRefused>
} = dual(
  3,
  (
    value: BigDecimal.BigDecimal,
    format: NumberFormat,
    context: FormatContext
  ): Result.Result<string, FormatRefused> => {
    const plain = (options: NumberFormatOptions) => throughIntl(value, options, {}, context, "BadSettings", "")

    return NumberFormat.match(format, {
      Standard: (format) => plain(format.baseFormatOptions),
      FixedValues: (format) => {
        const key = BigDecimal.format(value)
        return !BigDecimal.isInteger(value)
          ? refused("NotAnInteger", key)
          : O.match(R.get(format.values, key), { onNone: () => refused("NoLabel", key), onSome: Result.succeed })
      },
      Currency: (format) =>
        O.match(siblingText(format.currencyCode, context), {
          onNone: () => plain(format.baseFormatOptions),
          onSome: (code) =>
            throughIntl(
              value,
              format.baseFormatOptions,
              { style: "currency", currency: code, ...(format.style === "Compact" ? { notation: "compact" } : {}) },
              context,
              "NotACurrencyCode",
              code
            )
        }),
      StandardUnit: (format) =>
        O.match(siblingText(format.unit, context), {
          onNone: () => plain(format.baseFormatOptions),
          onSome: (unit) =>
            throughIntl(value, format.baseFormatOptions, { style: "unit", unit }, context, "NotAUnit", unit)
        }),
      CustomUnit: (format) =>
        Result.map(plain(format.baseFormatOptions), (number) =>
          O.match(siblingText(format.unit, context), { onNone: () => number, onSome: (unit) => `${number} ${unit}` })
        ),
      Affix: (format) =>
        Result.map(plain(format.baseFormatOptions), (number) => {
          const prefix = O.flatMap(format.decoration.prefix, (found) => siblingText(found, context))
          const postfix = O.flatMap(format.decoration.postfix, (found) => siblingText(found, context))
          return A.join(A.getSomes([prefix, O.some(number), postfix]), "")
        }),
      Duration: (format) => value.pipe(formatDuration(format), Result.succeed),
      Scale: (format) => {
        const [places, suffix] = scaleSettings[format.scaleType]
        return Result.map(
          throughIntl(
            movePoint(value, places),
            format.baseFormatOptions,
            keptNonZero(format.baseFormatOptions),
            context,
            "BadSettings",
            ""
          ),
          (number) => `${number}${suffix}`
        )
      },
      Ratio: (format) => {
        const [places, suffix] = ratioSettings[format.ratioType]
        return Result.map(
          throughIntl(movePoint(value, places), format.baseFormatOptions, {}, context, "BadSettings", ""),
          (number) => `${number}${suffix}`
        )
      }
    })
  }
)

// -----------------------------------------------------------------------------
// Days and instants
// -----------------------------------------------------------------------------

interface Moment {
  readonly year: string
  readonly month: string
  readonly day: string
  readonly hour: string
  readonly minute: string
  readonly second: string
}

// literal-case: Unicode date pattern symbols are case-sensitive
const PatternToken = LiteralKit(["yyyy", "yy", "MM", "M", "dd", "d", "HH", "H", "mm", "ss"])

type PatternToken = typeof PatternToken.Type

const tokenText: {
  (token: PatternToken, moment: Moment): string
  (moment: Moment): (token: PatternToken) => string
} = dual(2, (token: PatternToken, moment: Moment): string =>
  PatternToken.match(token, {
    yyyy: () => moment.year,
    yy: () => Str.slice(-2)(moment.year),
    MM: () => moment.month,
    M: () => `${Number(moment.month)}`,
    dd: () => moment.day,
    d: () => `${Number(moment.day)}`,
    HH: () => moment.hour,
    H: () => `${Number(moment.hour)}`,
    mm: () => moment.minute,
    ss: () => moment.second
  })
)

// A pattern in the subset of the Unicode date pattern the experiment reads (yyyy yy MM M dd d HH H mm ss); every
// other character is written as it is.
const byPattern: {
  (pattern: string, moment: Moment): string
  (moment: Moment): (pattern: string) => string
} = dual(2, (pattern: string, moment: Moment): string =>
  Str.isEmpty(pattern)
    ? ""
    : O.match(
        A.findFirst(PatternToken.literals, (token) => Str.startsWith(token)(pattern)),
        {
          onNone: () => `${Str.slice(0, 1)(pattern)}${byPattern(Str.slice(1)(pattern), moment)}`,
          onSome: (token) => `${tokenText(token, moment)}${byPattern(Str.slice(token.length)(pattern), moment)}`
        }
      )
)

const dayMoment = (day: Day): Moment => ({
  year: Str.slice(day, 0, 4),
  month: Str.slice(day, 5, 7),
  day: Str.slice(day, 8, 10),
  hour: "00",
  minute: "00",
  second: "00"
})

// The day at midnight UTC: printed in UTC, a day reads as itself in every zone.
const dayMillis = (day: string): number => DateTime.toEpochMillis(DateTime.makeUnsafe(`${day}T00:00:00.000Z`))

const dayParts = { weekday: "short", year: "numeric", month: "short", day: "numeric" } as const
const yearAndMonth = { year: "numeric", month: "long" } as const
const dateTimeParts = { ...dayParts, hour: "numeric", minute: "2-digit", second: "2-digit" } as const

const intlDate: {
  (
    context: FormatContext,
    zone: string,
    millis: number,
    options: Intl.DateTimeFormatOptions
  ): Result.Result<string, FormatRefused>
  (
    zone: string,
    millis: number,
    options: Intl.DateTimeFormatOptions
  ): (context: FormatContext) => Result.Result<string, FormatRefused>
} = dual(
  4,
  (
    context: FormatContext,
    zone: string,
    millis: number,
    options: Intl.DateTimeFormatOptions
  ): Result.Result<string, FormatRefused> =>
    Result.mapError(Formatters.forLanguageTag(context.locale).dateTime(millis, { ...options, timeZone: zone }), () =>
      FormatRefused.make({ reason: "NotAZone", text: zone })
    )
)

// The year, month, day and clock of an instant in a zone, as two-digit text.
const zonedMoment: {
  (zone: string, millis: number): Result.Result<Moment, FormatRefused>
  (millis: number): (zone: string) => Result.Result<Moment, FormatRefused>
} = dual(2, (zone: string, millis: number): Result.Result<Moment, FormatRefused> =>
  Result.flatMap(
    Result.mapError(
      Formatters.forLanguageTag(Formatters.englishUnitedStates).dateTimeParts(millis, {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      }),
      () => FormatRefused.make({ reason: "NotAZone", text: zone })
    ),
    (parts) => {
      const part = (type: Intl.DateTimeFormatPartTypes) =>
        O.map(
          A.findFirst(parts, (found) => found.type === type),
          (found) => found.value
        )
      return O.match(
        O.all({
          year: part("year"),
          month: part("month"),
          day: part("day"),
          hour: part("hour"),
          minute: part("minute"),
          second: part("second")
        }),
        {
          onNone: () => Result.fail(FormatRefused.make({ reason: "NotAZone", text: zone })),
          onSome: Result.succeed
        }
      )
    }
  )
)

const dayMs = 86_400_000

const relative: {
  (context: FormatContext, amount: number, unit: Intl.RelativeTimeFormatUnit): string
  (amount: number, unit: Intl.RelativeTimeFormatUnit): (context: FormatContext) => string
} = dual(3, (context: FormatContext, amount: number, unit: Intl.RelativeTimeFormatUnit): string =>
  Formatters.forLanguageTag(context.locale).relativeTime(amount, unit)
)

const formatDay: {
  (context: FormatContext, day: Day, format: DatetimeFormat): Result.Result<string, FormatRefused>
  (day: Day, format: DatetimeFormat): (context: FormatContext) => Result.Result<string, FormatRefused>
} = dual(3, (context: FormatContext, day: Day, format: DatetimeFormat): Result.Result<string, FormatRefused> => {
  if (DatetimeFormat.guards.StringFormat(format)) return Result.succeed(byPattern(format.pattern, dayMoment(day)))
  const preset: DatetimePreset = format.preset
  return DatetimePreset.matchOrElse(
    preset,
    {
      DateFormatDate: () => intlDate(context, "UTC", dayMillis(day), dayParts),
      DateFormatYearAndMonth: () => intlDate(context, "UTC", dayMillis(day), yearAndMonth),
      // Within a day of today (in the reader's zone): "yesterday", "today", "tomorrow"; else the day written out.
      DateFormatRelativeToNow: () =>
        Result.flatMap(zonedMoment(context.zone, DateTime.toEpochMillis(context.now)), (today) => {
          const days = Math.round((dayMillis(day) - dayMillis(`${today.year}-${today.month}-${today.day}`)) / dayMs)
          return Math.abs(days) <= 1
            ? Result.succeed(relative(context, days, "day"))
            : intlDate(context, "UTC", dayMillis(day), dayParts)
        })
    },
    // A day has no time of day: the policy offers none of these on a day.
    () => refused("NotItsValue", day)
  )
})

// Within a day of now: the largest whole unit ("5 minutes ago", "in 2 hours"); else the date and time written out.
const relativeInstant: {
  (zone: string, context: FormatContext): (instant: DateTime.Utc) => Result.Result<string, FormatRefused>
  (instant: DateTime.Utc, zone: string, context: FormatContext): Result.Result<string, FormatRefused>
} = dual(3, (instant: DateTime.Utc, zone: string, context: FormatContext): Result.Result<string, FormatRefused> => {
  const seconds = Math.round((DateTime.toEpochMillis(instant) - DateTime.toEpochMillis(context.now)) / 1000)
  const size = Math.abs(seconds)
  return size >= 86_400
    ? intlDate(context, zone, DateTime.toEpochMillis(instant), dateTimeParts)
    : Result.succeed(
        size >= 3600
          ? relative(context, Math.trunc(seconds / 3600), "hour")
          : size >= 60
            ? relative(context, Math.trunc(seconds / 60), "minute")
            : relative(context, seconds, "second")
      )
})

const formatInstant: {
  (
    format: DatetimeFormat,
    timezone: DatetimeTimezone,
    context: FormatContext
  ): (instant: DateTime.Utc) => Result.Result<string, FormatRefused>
  (
    instant: DateTime.Utc,
    format: DatetimeFormat,
    timezone: DatetimeTimezone,
    context: FormatContext
  ): Result.Result<string, FormatRefused>
} = dual(
  4,
  (
    instant: DateTime.Utc,
    format: DatetimeFormat,
    timezone: DatetimeTimezone,
    context: FormatContext
  ): Result.Result<string, FormatRefused> => {
    const millis = DateTime.toEpochMillis(instant)
    const render = (zone: string): Result.Result<string, FormatRefused> => {
      if (DatetimeFormat.guards.StringFormat(format))
        return Result.map(zonedMoment(zone, millis), (moment) => byPattern(format.pattern, moment))
      return DatetimePreset.match(format.preset, {
        DateFormatDate: () => intlDate(context, zone, millis, dayParts),
        DateFormatYearAndMonth: () => intlDate(context, zone, millis, yearAndMonth),
        DateFormatDateTime: () => intlDate(context, zone, millis, dateTimeParts),
        DateFormatDateTimeShort: () => intlDate(context, zone, millis, { dateStyle: "medium", timeStyle: "short" }),
        DateFormatTime: () => intlDate(context, zone, millis, { timeStyle: "medium" }),
        DateFormatIsoInstant: () => Result.succeed(pipe(instant, DateTime.formatIso)),
        DateFormatRelativeToNow: () => relativeInstant(instant, zone, context)
      })
    }
    return DatetimeTimezone.match(timezone, {
      User: () => render(context.zone),
      Static: ({ zoneId }) =>
        O.match(siblingText(zoneId, context), {
          onNone: () => render(context.zone),
          onSome: render
        })
    })
  }
)

const inputText = (input: FormatInput): string =>
  FormatInput.match(input, {
    Number: ({ value }) => BigDecimal.format(value),
    Day: ({ value }) => value,
    Instant: ({ value }) => DateTime.formatIso(value),
    Flag: ({ value }) => `${value}`,
    Text: ({ value }) => value
  })

/**
 * Prints a value by a formatting rule, or says why it cannot. A number goes to `Intl.NumberFormat` as its own decimal
 * digits, and a scale or a ratio moves its decimal point exactly, so no value passes through a float; a duration is
 * written by hand; a day is printed from its own year, month and day (no zone); an instant in the rule's zone. A
 * value of another kind than the rule prints (a day to a number's rule) is refused `NotItsValue`.
 *
 * @category formatting
 */
export const formatValue: {
  (rule: ValueFormat, context: FormatContext): (input: FormatInput) => Result.Result<string, FormatRefused>
  (input: FormatInput, rule: ValueFormat, context: FormatContext): Result.Result<string, FormatRefused>
} = dual(3, (input: FormatInput, rule: ValueFormat, context: FormatContext): Result.Result<string, FormatRefused> => {
  const other = () => refused("NotItsValue", inputText(input))
  return ValueFormatSchema.match(rule, {
    Number: ({ format }) => (FormatInput.guards.Number(input) ? formatNumber(input.value, format, context) : other()),
    Date: ({ format }) => (FormatInput.guards.Day(input) ? formatDay(context, input.value, format) : other()),
    Timestamp: ({ format, displayTimezone }) =>
      FormatInput.guards.Instant(input) ? formatInstant(input.value, format, displayTimezone, context) : other(),
    Boolean: ({ valueIfTrue, valueIfFalse }) =>
      FormatInput.guards.Flag(input) ? Result.succeed(input.value ? valueIfTrue : valueIfFalse) : other(),
    // No lookup of a platform identifier exists here.
    KnownType: () => refused("NoLookup", inputText(input))
  })
})
