import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { flow, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

/**
 * Scalar value codecs: how each scalar type tag travels on the wire and what it becomes in the domain.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import { CalendarDay, daysInMonth } from "@beep/schema/LocalDate"

import { $I } from "../../internal/identity.ts"

// The wire documents that boolean, byte, short, integer, float and double "can also be encoded as
// JSON strings" for backwards compatibility. Decoding accepts both; encoding always emits the JSON
// number, because the numeric member comes first in the union.
//
// The string member is gated by a decimal grammar: JavaScript's own number coercion would also accept
// the empty string (as 0), surrounding whitespace and hexadecimal, octal and binary literals.
const DecimalNumberText = S.String.check(
  S.isPattern(
    /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/,
    {
      title: "Decimal number text",
      description: "A base-10 number: optional sign, digits with an optional fraction, optional exponent.",
      message: "Expected a base-10 number such as 31, -2.5 or 1e3"
    }
  )
)

const acceptingNumericString = <Numeric extends S.Codec<number, number>>(numeric: Numeric) =>
  S.Union([numeric, DecimalNumberText.pipe(S.decodeTo(numeric, SchemaTransformation.numberFromString))])

/**
 * Value of a `boolean` property: a JSON boolean, or the legacy `"true"` / `"false"` strings on decode.
 *
 * **Example** (Accept the legacy string encoding)
 *
 * ```ts import.meta.vitest name="Accept the legacy string encoding"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { BooleanValue } from "./index.ts"
 *
 * const decode = S.decodeUnknownEffect(BooleanValue)
 * const values = await Effect.runPromise(Effect.all([decode(true), decode("false")]))
 * values // => [true, false]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const BooleanValue = S.Union([
  S.Boolean,
  // literal-case: JSON boolean spellings accepted as text
  S.Literals(["true", "false"]).pipe(
    S.decodeTo(
      S.Boolean,
      SchemaTransformation.transform({
        decode: (text) => text === "true",
        encode: (value) => (value ? "true" : "false")
      })
    )
  )
]).pipe(
  $I.annotate("BooleanValue", {
    description: "Value of a boolean property: a JSON boolean, or the legacy true/false strings on decode."
  })
)

/**
 * Runtime type of {@link BooleanValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type BooleanValue = typeof BooleanValue.Type

/**
 * Companion namespace for {@link BooleanValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace BooleanValue {
  /**
   * Encoded form of {@link BooleanValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof BooleanValue.Encoded
}

const ByteRange = S.Int.check(
  S.isBetween(
    { minimum: -128, maximum: 127 },
    {
      title: "Signed 8-bit range",
      description: "An integer in the inclusive range -128 through 127.",
      message: "Expected a signed 8-bit integer between -128 and 127"
    }
  )
)

/**
 * Value of a `byte` property: a signed 8-bit integer.
 *
 * **Example** (Hold both ends of the signed 8-bit range)
 *
 * ```ts import.meta.vitest name="Hold both ends of the signed 8-bit range"
 * import * as S from "effect/Schema"
 * import { ByteValue } from "./index.ts"
 *
 * const isByte = S.is(ByteValue)
 * const verdicts = [isByte(-128), isByte(127), isByte(128), isByte(255)]
 * verdicts // => [true, true, false, false]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const ByteValue = acceptingNumericString(ByteRange).pipe(
  $I.annotate("ByteValue", { description: "Value of a byte property: a signed 8-bit integer." })
)

/**
 * Runtime type of {@link ByteValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type ByteValue = typeof ByteValue.Type

/**
 * Companion namespace for {@link ByteValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ByteValue {
  /**
   * Encoded form of {@link ByteValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ByteValue.Encoded
}

const ShortRange = S.Int.check(
  S.isBetween(
    { minimum: -32_768, maximum: 32_767 },
    {
      title: "Signed 16-bit range",
      description: "An integer in the inclusive range -32768 through 32767.",
      message: "Expected a signed 16-bit integer between -32768 and 32767"
    }
  )
)

/**
 * Value of a `short` property: a signed 16-bit integer.
 *
 * **Example** (Decode a short sent as text and refuse one past the range)
 *
 * ```ts import.meta.vitest name="Decode a short sent as text and refuse one past the range"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ShortValue } from "./index.ts"
 *
 * const decode = S.decodeUnknownEffect(ShortValue)
 * const value = await Effect.runPromise(decode("32767"))
 * const refused = await Effect.runPromise(Effect.isFailure(decode("32768")))
 * const outcome = [value, refused]
 * outcome // => [32767, true]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const ShortValue = acceptingNumericString(ShortRange).pipe(
  $I.annotate("ShortValue", { description: "Value of a short property: a signed 16-bit integer." })
)

/**
 * Runtime type of {@link ShortValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type ShortValue = typeof ShortValue.Type

/**
 * Companion namespace for {@link ShortValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ShortValue {
  /**
   * Encoded form of {@link ShortValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ShortValue.Encoded
}

// The table's Integer is a safe integer held as a JavaScript number, any whole number from -(2^53 - 1) to 2^53 - 1,
// not the port's 32-bit range, as explorations/data-table/decisions/2026-12-04-integer-is-a-safe-integer.md says.
const IntegerRange = S.Int

/**
 * Value of an `integer` property: a safe integer held as a JavaScript number.
 *
 * **Example** (Hold a safe integer and refuse a fraction)
 *
 * ```ts import.meta.vitest name="Hold a safe integer and refuse a fraction"
 * import * as S from "effect/Schema"
 * import { IntegerValue } from "./index.ts"
 *
 * const isInteger = S.is(IntegerValue)
 * const verdicts = [isInteger(238940), isInteger(2 ** 40), isInteger(1.5)]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const IntegerValue = acceptingNumericString(IntegerRange).pipe(
  $I.annotate("IntegerValue", { description: "Value of an integer property: a safe integer held as a number." })
)

/**
 * Runtime type of {@link IntegerValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type IntegerValue = typeof IntegerValue.Type

/**
 * Companion namespace for {@link IntegerValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace IntegerValue {
  /**
   * Encoded form of {@link IntegerValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof IntegerValue.Encoded
}

const Int64FromString = S.BigIntFromString.check(
  S.isBetweenBigInt(
    { minimum: BigInt("-9223372036854775808"), maximum: BigInt("9223372036854775807") },
    {
      title: "Signed 64-bit range",
      description: "An integer in the inclusive signed 64-bit range.",
      message: "Expected a signed 64-bit integer"
    }
  )
)

/**
 * Value of a `long` property: a signed 64-bit integer that travels as a decimal string.
 *
 * **Example** (Decode a long beyond the safe integer range)
 *
 * ```ts import.meta.vitest name="Decode a long beyond the safe integer range"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { LongValue } from "./index.ts"
 *
 * const value = await Effect.runPromise(S.decodeUnknownEffect(LongValue)("9007199254740993"))
 * const next = value + BigInt(1)
 * next.toString() // => "9007199254740994"
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const LongValue = S.Union([
  Int64FromString,
  S.Int.pipe(S.decodeTo(Int64FromString, SchemaTransformation.numberFromString.flip()))
]).pipe(
  $I.annotate("LongValue", {
    description: "Value of a long property: a signed 64-bit integer that travels as a decimal string."
  })
)

/**
 * Runtime type of {@link LongValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type LongValue = typeof LongValue.Type

/**
 * Companion namespace for {@link LongValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace LongValue {
  /**
   * Encoded form of {@link LongValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof LongValue.Encoded
}

const Float32Range = S.Finite.check(
  S.isBetween(
    { minimum: -3.4028234663852886e38, maximum: 3.4028234663852886e38 },
    {
      title: "32-bit float range",
      description: "A finite number whose magnitude a 32-bit float can hold.",
      message: "Expected a finite number within the 32-bit float range"
    }
  )
)

/**
 * Value of a `float` property: a finite number within the range of a 32-bit float.
 *
 * **Gotchas**
 *
 * The range is enforced; the precision is not. A value inside the range that a
 * 32-bit float cannot represent exactly is accepted as given.
 *
 * **Example** (Enforce the range of a float but not its precision)
 *
 * ```ts import.meta.vitest name="Enforce the range of a float but not its precision"
 * import * as S from "effect/Schema"
 * import { FloatValue } from "./index.ts"
 *
 * const isFloat = S.is(FloatValue)
 * const verdicts = [isFloat(0.1), isFloat(3.4e38), isFloat(3.5e38)]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const FloatValue = acceptingNumericString(Float32Range).pipe(
  $I.annotate("FloatValue", { description: "Value of a float property: a finite 32-bit floating point number." })
)

/**
 * Runtime type of {@link FloatValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type FloatValue = typeof FloatValue.Type

/**
 * Companion namespace for {@link FloatValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace FloatValue {
  /**
   * Encoded form of {@link FloatValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof FloatValue.Encoded
}

/**
 * Value of a `double` property: a finite 64-bit floating point number.
 *
 * **Example** (Read an exponent from text but refuse hexadecimal)
 *
 * ```ts import.meta.vitest name="Read an exponent from text but refuse hexadecimal"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DoubleValue } from "./index.ts"
 *
 * const decode = S.decodeUnknownEffect(DoubleValue)
 * const value = await Effect.runPromise(decode("1e3"))
 * const refusals = await Effect.runPromise(
 *   Effect.all([Effect.isFailure(decode("0x10")), Effect.isFailure(decode("")), Effect.isFailure(decode("Infinity"))])
 * )
 * const outcome = { value, refusals }
 * outcome // => { value: 1000, refusals: [true, true, true] }
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const DoubleValue = acceptingNumericString(S.Finite).pipe(
  $I.annotate("DoubleValue", { description: "Value of a double property: a finite 64-bit floating point number." })
)

/**
 * Runtime type of {@link DoubleValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type DoubleValue = typeof DoubleValue.Type

/**
 * Companion namespace for {@link DoubleValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DoubleValue {
  /**
   * Encoded form of {@link DoubleValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DoubleValue.Encoded
}

// `BigDecimal.format` normalises the scale and switches to exponent notation for large scales; the wire
// wants every digit, so decimals are written from the unscaled value and the scale directly.
/**
 * A decimal written out in full, every digit at its own scale and never in exponent notation: "12.50" stays "12.50".
 *
 * @category formatting
 * @since 0.0.0
 */
export const formatPlainDecimal = (decimal: BigDecimal.BigDecimal): string => {
  // Zero at a non-positive scale is just "0": padding it would write leading zeros.
  if (BigDecimal.isZero(decimal) && decimal.scale <= 0) {
    return "0"
  }
  const negative = decimal.value < BigInt(0)
  const absolute = `${negative ? -decimal.value : decimal.value}`
  const digits =
    decimal.scale > 0
      ? pipe(absolute, Str.padStart(decimal.scale + 1, "0"))
      : pipe(absolute, Str.padEnd(Str.length(absolute) - decimal.scale, "0"))
  const point = Str.length(digits) - decimal.scale
  const complete = decimal.scale > 0 ? `${pipe(digits, Str.slice(0, point))}.${pipe(digits, Str.slice(point))}` : digits
  return negative ? `-${complete}` : complete
}

// The wire form of a decimal is a plain decimal string: no exponent. That also bounds the scale by the
// length of the text, so re-encoding can never be asked to write an astronomically long number.
const PlainDecimalText = S.String.check(
  S.isPattern(
    /^-?(?:\d+(?:\.\d*)?|\.\d+)$/,
    {
      title: "Plain decimal text",
      description: "A base-10 number written out in full: optional sign, digits, optional fraction, no exponent.",
      message: "Expected a plain decimal number such as 2.718281828"
    }
  )
)

/**
 * The most decimals a decimal may carry and still be written out in full: the bound on a decimal's scale.
 *
 * @category constants
 */
export const maximumDecimalScale = 4096

const BoundedDecimal = S.BigDecimal.check(
  S.makeFilter(
    ({ scale }) => Num.between(scale, { minimum: -maximumDecimalScale, maximum: maximumDecimalScale }),
    {
      title: "Bounded decimal scale",
      description: "A decimal whose scale is small enough to be written out in full.",
      message: "Expected a decimal whose scale is within 4096 digits"
    }
  )
)

/**
 * A decimal read only from its written digits: the text-only member of {@link DecimalValue}. A JSON number is
 * refused, so a value decoded through it never went through a float.
 *
 * @category codecs
 * @since 0.0.0
 */
export const DecimalText = PlainDecimalText.pipe(
  S.decodeTo(
    BoundedDecimal,
    SchemaTransformation.transform({
      decode: BigDecimal.fromStringUnsafe,
      encode: formatPlainDecimal
    })
  ),
  $I.annotate("DecimalText", { description: "A decimal read only from its written digits, never from a number." })
)

/**
 * Runtime type of {@link DecimalText}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type DecimalText = typeof DecimalText.Type

/**
 * Companion namespace for {@link DecimalText}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DecimalText {
  /**
   * Encoded form of {@link DecimalText}: the digits as written.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = string
}

/**
 * Value of a `decimal` property: an arbitrary-precision decimal that travels as a plain decimal string.
 *
 * **Details**
 *
 * Encoding writes every digit and never switches to exponent notation, and it
 * keeps the scale it was given, so `"12.50"` survives a round trip as written.
 * Decoding also accepts a JSON number; encoding always emits the string.
 *
 * **Example** (Keep trailing zeros and large magnitudes exact)
 *
 * ```ts import.meta.vitest name="Keep trailing zeros and large magnitudes exact"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DecimalValue } from "./index.ts"
 *
 * const roundTrip = (text: string) =>
 *   S.decodeUnknownEffect(DecimalValue)(text).pipe(Effect.flatMap(S.encodeEffect(DecimalValue)))
 * const wire = await Effect.runPromise(Effect.all([roundTrip("12.50"), roundTrip("12345678901234567890.5")]))
 * wire // => ["12.50", "12345678901234567890.5"]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const DecimalValue = S.Union([
  DecimalText,
  // A JSON number goes straight to the decimal: its JavaScript text may carry an exponent ("1e-7"),
  // which the plain-text grammar rightly refuses.
  S.Finite.pipe(
    S.decodeTo(
      BoundedDecimal,
      SchemaTransformation.transform({
        decode: BigDecimal.fromNumberUnsafe,
        encode: BigDecimal.toNumberUnsafe
      })
    )
  )
]).pipe(
  $I.annotate("DecimalValue", {
    description: "Value of a decimal property: an arbitrary-precision decimal that travels as a plain decimal string."
  })
)

/**
 * Runtime type of {@link DecimalValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type DecimalValue = typeof DecimalValue.Type

/**
 * Companion namespace for {@link DecimalValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DecimalValue {
  /**
   * Encoded form of {@link DecimalValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DecimalValue.Encoded
}

/**
 * Value of a `string` property.
 *
 * **Example** (Accept empty text and refuse a number)
 *
 * ```ts import.meta.vitest name="Accept empty text and refuse a number"
 * import * as S from "effect/Schema"
 * import { StringValue } from "./index.ts"
 *
 * const isText = S.is(StringValue)
 * const verdicts = [isText(""), isText("Ishmael"), isText(42)]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const StringValue = S.String.pipe(
  $I.annotate("StringValue", { description: "Value of a string property: any Unicode text, including empty." })
)

/**
 * Runtime type of {@link StringValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type StringValue = typeof StringValue.Type

/**
 * Companion namespace for {@link StringValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StringValue {
  /**
   * Encoded form of {@link StringValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof StringValue.Encoded
}

// The calendar day's brand is the experiment's own and @beep/schema's plain-string `CalendarDay` is left unchanged
// until graduation, as explorations/data-table/decisions/2026-12-04-the-day-brand-stays-local-until-graduation.md says.
/**
 * A day on the calendar, written year-month-day: the repository's `CalendarDay` with a brand.
 *
 * @category codecs
 * @since 0.0.0
 */
export const Day = CalendarDay.pipe(
  S.brand("Day"),
  $I.annotate("Day", { description: "A day on the calendar, written year-month-day" })
)

/**
 * Runtime type of {@link Day}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type Day = typeof Day.Type

/**
 * Companion namespace for {@link Day}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Day {
  /**
   * Encoded form of {@link Day}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = string
}

/**
 * Value of a `date` property: a calendar day, the same `YYYY-MM-DD` string on both sides.
 *
 * **Example** (Decode a leap day and refuse one that never happened)
 *
 * ```ts import.meta.vitest name="Decode a leap day and refuse one that never happened"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DateValue } from "./index.ts"
 *
 * const decode = S.decodeUnknownEffect(DateValue)
 * const date = await Effect.runPromise(decode("2024-02-29"))
 * const refused = await Effect.runPromise(Effect.isFailure(decode("2023-02-29")))
 * const outcome = [date, refused]
 * outcome // => ["2024-02-29", true]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const DateValue = Day.pipe(
  $I.annotate("DateValue", {
    description: "Value of a date property: a calendar day, written year-month-day on both sides."
  })
)

/**
 * Runtime type of {@link DateValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type DateValue = typeof DateValue.Type

/**
 * Companion namespace for {@link DateValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DateValue {
  /**
   * Encoded form of {@link DateValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DateValue.Encoded
}

// The JavaScript date parser rolls a day its month does not have into the next month
// ("2021-02-30" becomes 2 March). The grammar bounds widths only, so the date part is checked here.
const hasRealCalendarDay: (text: string) => boolean = flow(
  Str.match(/^([+-]?\d{4,6})-(\d{2})-(\d{2})T/),
  O.flatMap((groups) => O.all([A.get(groups, 1), A.get(groups, 2), A.get(groups, 3)])),
  O.flatMap(([year, month, day]) => O.all([Num.parse(year), Num.parse(month), Num.parse(day)])),
  O.exists(([year, month, day]) => Num.between(month, { minimum: 1, maximum: 12 }) && day >= 1 && day <= daysInMonth(year, month))
)

/**
 * Value of a `timestamp` property: an instant decoded from an ISO 8601 UTC string.
 *
 * **Gotchas**
 *
 * Encoding emits the canonical form with milliseconds
 * (`2021-01-04T05:00:00.000Z`), so a wire value written without them
 * (`2021-01-04T05:00:00Z`) re-encodes to an equal instant spelled differently.
 * `DateTime` has millisecond resolution, so finer digits are truncated.
 *
 * **Example** (Decode an instant and compare it)
 *
 * ```ts import.meta.vitest name="Decode an instant and compare it"
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { TimestampValue } from "./index.ts"
 *
 * const instant = await Effect.runPromise(S.decodeUnknownEffect(TimestampValue)("2021-01-04T05:00:00Z"))
 * DateTime.toEpochMillis(instant) // => 1609736400000
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const TimestampValue = S.String.check(
  S.isPattern(
    /^(?:\d{4}|[+-]\d{6})-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/,
    {
      title: "ISO 8601 instant",
      description:
        "An ISO 8601 extended date-time with a time zone designator; years beyond 9999 use the signed six-digit form.",
      message: "Expected an ISO 8601 instant such as 2021-01-04T05:00:00Z"
    }
  ),
  S.makeFilter(
    hasRealCalendarDay,
    {
      title: "Calendar day of an instant",
      description: "The date part names a day that exists in its month and year.",
      message: "Expected the date part of the instant to be a day that exists in its month"
    }
  )
).pipe(
  S.decodeTo(S.DateTimeUtcFromString),
  $I.annotate("TimestampValue", {
    description: "Value of a timestamp property: an instant decoded from an ISO 8601 UTC string."
  })
)

/**
 * Runtime type of {@link TimestampValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type TimestampValue = typeof TimestampValue.Type

/**
 * Companion namespace for {@link TimestampValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace TimestampValue {
  /**
   * Encoded form of {@link TimestampValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof TimestampValue.Encoded
}

/**
 * A comparison operand as the wire carries it: a JSON string, a finite number or a boolean.
 *
 * **Example** (Hold the wire scalars and refuse a rich value)
 *
 * ```ts import.meta.vitest name="Hold the wire scalars and refuse a rich value"
 * import * as S from "effect/Schema"
 * import { ScalarValue } from "./index.ts"
 *
 * const isOperand = S.is(ScalarValue)
 * const scalars = [isOperand("2021-01-04"), isOperand(3.5), isOperand(true)]
 * const others = [isOperand(BigInt(7)), isOperand(Number.NaN), isOperand(null)]
 * const verdicts = [scalars, others]
 * verdicts // => [[true, true, true], [false, false, false]]
 * ```
 *
 * @category codecs
 * @since 0.0.0
 */
export const ScalarValue = S.Union([S.String, S.Finite, S.Boolean]).pipe(
  $I.annotate("ScalarValue", {
    description: "A comparison operand as the wire carries it: a JSON string, a finite number or a boolean."
  })
)

/**
 * Runtime type of {@link ScalarValue}.
 *
 * @category codecs
 * @since 0.0.0
 */
export type ScalarValue = typeof ScalarValue.Type

/**
 * Companion namespace for {@link ScalarValue}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ScalarValue {
  /**
   * Encoded form of {@link ScalarValue}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ScalarValue.Encoded
}
