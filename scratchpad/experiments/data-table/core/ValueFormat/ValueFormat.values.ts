/**
 * Literal domains of the display-formatting rules a property can carry.
 *
 * **Details**
 *
 * A formatting rule never changes a stored value; it tells an application how
 * to print it. The rules reuse a handful of small closed vocabularies
 * (notation, rounding, units of a duration, calendar presets, ...). Each one is
 * declared once here: the two tag vocabularies as plain kits, and every
 * upper-case wire enum as a mapped kit that decodes to a lower-camel literal.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $ScratchpadId.create("experiments/data-table/core/ValueFormat/ValueFormat.values")

// -----------------------------------------------------------------------------
// Tag vocabularies
// -----------------------------------------------------------------------------

/**
 * The kinds of value a formatting rule can print.
 *
 * **Details**
 *
 * A rule only applies to a property of the matching kind: `number` to every
 * numeric property, `timestamp` to instants, `date` to calendar dates,
 * `boolean` to booleans and `knownType` to values that hold a platform
 * identifier.
 *
 * **Example** (List the kinds of formatting rule)
 *
 * ```ts import.meta.vitest name="List the kinds of formatting rule"
 * import { ValueFormatKind } from "./index.ts"
 *
 * const kinds = ValueFormatKind.literals
 * kinds // => ["number", "timestamp", "date", "boolean", "knownType"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const ValueFormatKind = LiteralKit(["number", "timestamp", "date", "boolean", "knownType"]).pipe(
  $I.annoteSchema("ValueFormatKind", {
    description: "The kinds of value a display-formatting rule can print."
  })
)

/**
 * Runtime type of {@link ValueFormatKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type ValueFormatKind = typeof ValueFormatKind.Type

/**
 * Companion namespace for {@link ValueFormatKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueFormatKind {
  /**
   * Encoded form of {@link ValueFormatKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ValueFormatKind.Encoded
}

/**
 * The ways a number can be printed.
 *
 * **Example** (Pick the number formats that carry a unit)
 *
 * ```ts import.meta.vitest name="Pick the number formats that carry a unit"
 * import { NumberFormatKind } from "./index.ts"
 *
 * const UnitKind = NumberFormatKind.pick(["currency", "standardUnit", "customUnit"])
 * const kinds = UnitKind.literals
 * kinds // => ["currency", "standardUnit", "customUnit"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const NumberFormatKind = LiteralKit([
  "standard",
  "fixedValues",
  "currency",
  "standardUnit",
  "customUnit",
  "affix",
  "duration",
  "scale",
  "ratio"
]).pipe(
  $I.annoteSchema("NumberFormatKind", {
    description: "The ways a number can be printed: plain, labelled, with a unit, as a duration, scaled or as a ratio."
  })
)

/**
 * Runtime type of {@link NumberFormatKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type NumberFormatKind = typeof NumberFormatKind.Type

/**
 * Companion namespace for {@link NumberFormatKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace NumberFormatKind {
  /**
   * Encoded form of {@link NumberFormatKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof NumberFormatKind.Encoded
}

// -----------------------------------------------------------------------------
// Number settings
// -----------------------------------------------------------------------------

/**
 * How the magnitude of a number is written.
 *
 * **Details**
 *
 * For 1234: `standard` prints "1,234", `scientific` and `engineering` print
 * "1.234E3" (engineering keeps the exponent a multiple of three) and `compact`
 * prints "1.2K".
 *
 * **Example** (Decode a number notation)
 *
 * ```ts import.meta.vitest name="Decode a number notation"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { NumberNotation } from "./index.ts"
 *
 * const notation = await Effect.runPromise(S.decodeEffect(NumberNotation)("SCIENTIFIC"))
 * notation // => "scientific"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const NumberNotation = LiteralKit(["standard", "scientific", "engineering", "compact"]).pipe(
  $I.annoteSchema("NumberNotation", {
    description: "How the magnitude of a number is written: in full, with an exponent or abbreviated."
  })
)

/**
 * Runtime type of {@link NumberNotation}.
 *
 * @category models
 * @since 0.0.0
 */
export type NumberNotation = typeof NumberNotation.Type

/**
 * Companion namespace for {@link NumberNotation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace NumberNotation {
  /**
   * Encoded form of {@link NumberNotation}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof NumberNotation.Encoded
}

/**
 * Which way a number is rounded when it has more digits than the format shows.
 *
 * **Details**
 *
 * `ceil` rounds toward positive infinity, `floor` toward negative infinity and
 * `roundClosest` to the closest representable value.
 *
 * **Example** (Map a rounding mode to a rounding function)
 *
 * ```ts import.meta.vitest name="Map a rounding mode to a rounding function"
 * import * as A from "effect/Array"
 * import { NumberRoundingMode } from "./index.ts"
 *
 * const round = NumberRoundingMode.match({
 *   ceil: () => Math.ceil,
 *   floor: () => Math.floor,
 *   roundClosest: () => Math.round,
 * })
 * const rounded = A.map(NumberRoundingMode.Pairs, ([, mode]) => round(mode)(2.5))
 * rounded // => [3, 2, 3]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const NumberRoundingMode = LiteralKit(["ceil", "floor", "roundClosest"]).pipe(
  $I.annoteSchema("NumberRoundingMode", {
    description: "Which way a number is rounded when it has more digits than the format shows."
  })
)

/**
 * Runtime type of {@link NumberRoundingMode}.
 *
 * @category models
 * @since 0.0.0
 */
export type NumberRoundingMode = typeof NumberRoundingMode.Type

/**
 * Companion namespace for {@link NumberRoundingMode}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace NumberRoundingMode {
  /**
   * Encoded form of {@link NumberRoundingMode}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof NumberRoundingMode.Encoded
}

/**
 * How a currency amount is abbreviated.
 *
 * **Details**
 *
 * The platform documents `standard` as "USD 1,234.56" and `compact` as
 * "USD 1.2K". This axis is independent of {@link NumberNotation}, which also
 * has a `compact` literal.
 *
 * **Example** (Decode a currency style)
 *
 * ```ts import.meta.vitest name="Decode a currency style"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { CurrencyStyle } from "./index.ts"
 *
 * const style = await Effect.runPromise(S.decodeEffect(CurrencyStyle)("COMPACT"))
 * style // => "compact"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const CurrencyStyle = LiteralKit(["standard", "compact"]).pipe(
  $I.annoteSchema("CurrencyStyle", {
    description: "How a currency amount is abbreviated: written in full or compacted."
  })
)

/**
 * Runtime type of {@link CurrencyStyle}.
 *
 * @category models
 * @since 0.0.0
 */
export type CurrencyStyle = typeof CurrencyStyle.Type

/**
 * Companion namespace for {@link CurrencyStyle}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace CurrencyStyle {
  /**
   * Encoded form of {@link CurrencyStyle}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof CurrencyStyle.Encoded
}

/**
 * Power of ten a number is divided by before it is printed with a magnitude suffix.
 *
 * **Details**
 *
 * `thousands` prints 1500 as "1.5K", `millions` divides by a million ("M") and
 * `billions` by a billion ("B").
 *
 * **Example** (Find the divisor of a scale)
 *
 * ```ts import.meta.vitest name="Find the divisor of a scale"
 * import { NumberScale } from "./index.ts"
 *
 * const divisorOf = NumberScale.match({
 *   thousands: () => 1e3,
 *   millions: () => 1e6,
 *   billions: () => 1e9,
 * })
 * const scaled = 1500 / divisorOf("thousands")
 * scaled // => 1.5
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const NumberScale = LiteralKit(["thousands", "millions", "billions"]).pipe(
  $I.annoteSchema("NumberScale", {
    description: "Power of ten a number is divided by before it is printed with a magnitude suffix."
  })
)

/**
 * Runtime type of {@link NumberScale}.
 *
 * @category models
 * @since 0.0.0
 */
export type NumberScale = typeof NumberScale.Type

/**
 * Companion namespace for {@link NumberScale}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace NumberScale {
  /**
   * Encoded form of {@link NumberScale}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof NumberScale.Encoded
}

/**
 * Proportion a fraction is printed as.
 *
 * **Details**
 *
 * `percentage` multiplies by 100 ("%"), `perMille` by 1000 ("‰") and
 * `basisPoints` by 10000 ("bps"), so 0.15 prints as "15%".
 *
 * **Example** (Find the multiplier of a ratio)
 *
 * ```ts import.meta.vitest name="Find the multiplier of a ratio"
 * import * as A from "effect/Array"
 * import { NumberRatio } from "./index.ts"
 *
 * const multiplierOf = NumberRatio.match({
 *   percentage: () => 100,
 *   perMille: () => 1000,
 *   basisPoints: () => 10000,
 * })
 * const multipliers = A.map(NumberRatio.Pairs, ([, ratio]) => multiplierOf(ratio))
 * multipliers // => [100, 1000, 10000]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const NumberRatio = LiteralKit(["percentage", "perMille", "basisPoints"]).pipe(
  $I.annoteSchema("NumberRatio", {
    description: "Proportion a fraction is printed as: per hundred, per thousand or per ten thousand."
  })
)

/**
 * Runtime type of {@link NumberRatio}.
 *
 * @category models
 * @since 0.0.0
 */
export type NumberRatio = typeof NumberRatio.Type

/**
 * Companion namespace for {@link NumberRatio}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace NumberRatio {
  /**
   * Encoded form of {@link NumberRatio}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof NumberRatio.Encoded
}

// -----------------------------------------------------------------------------
// Durations
// -----------------------------------------------------------------------------

/**
 * Finest unit a printed duration may show.
 *
 * **Example** (Decode a duration precision)
 *
 * ```ts import.meta.vitest name="Decode a duration precision"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DurationPrecision } from "./index.ts"
 *
 * const precision = await Effect.runPromise(S.decodeEffect(DurationPrecision)("MINUTES"))
 * precision // => "minutes"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const DurationPrecision = LiteralKit(["days", "hours", "minutes", "seconds", "auto"]).pipe(
  $I.annoteSchema("DurationPrecision", {
    description: "Finest unit a printed duration may show, or `auto` to leave the choice to the platform."
  })
)

/**
 * Runtime type of {@link DurationPrecision}.
 *
 * @category models
 * @since 0.0.0
 */
export type DurationPrecision = typeof DurationPrecision.Type

/**
 * Companion namespace for {@link DurationPrecision}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DurationPrecision {
  /**
   * Encoded form of {@link DurationPrecision}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DurationPrecision.Encoded
}

/**
 * Unit the stored number of a duration property is counted in.
 *
 * **Example** (Convert a stored duration to milliseconds)
 *
 * ```ts import.meta.vitest name="Convert a stored duration to milliseconds"
 * import { DurationInputUnit } from "./index.ts"
 *
 * const millisPer = DurationInputUnit.match({ seconds: () => 1000, milliseconds: () => 1 })
 * const millis = 90 * millisPer("seconds")
 * millis // => 90000
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const DurationInputUnit = LiteralKit(["seconds", "milliseconds"]).pipe(
  $I.annoteSchema("DurationInputUnit", {
    description: "Unit the stored number of a duration property is counted in."
  })
)

/**
 * Runtime type of {@link DurationInputUnit}.
 *
 * @category models
 * @since 0.0.0
 */
export type DurationInputUnit = typeof DurationInputUnit.Type

/**
 * Companion namespace for {@link DurationInputUnit}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DurationInputUnit {
  /**
   * Encoded form of {@link DurationInputUnit}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DurationInputUnit.Encoded
}

// -----------------------------------------------------------------------------
// Dates and instants
// -----------------------------------------------------------------------------

/**
 * Predefined, locale-aware ways to print a calendar date or an instant.
 *
 * **Details**
 *
 * Every wire word starts with `DATE_FORMAT_`, and so does every literal here:
 * a mapped enum's literal is the lowerCamel form of the wire word, nothing else.
 *
 * - `dateFormatRelativeToNow`: "5 minutes ago" within a day of now, an absolute date and time beyond that
 * - `dateFormatDate`: weekday, day, month and year
 * - `dateFormatYearAndMonth`: month and year
 * - `dateFormatDateTime`: `dateFormatDate` plus hours, minutes and seconds
 * - `dateFormatDateTimeShort`: day, month, year, hours and minutes (no weekday, no seconds)
 * - `dateFormatTime`: hours, minutes and seconds
 * - `dateFormatIsoInstant`: the ISO 8601 instant, independent of locale and time zone
 *
 * @category models
 * @since 0.0.0
 */
export const DatetimePreset = LiteralKit([
  "dateFormatRelativeToNow",
  "dateFormatDate",
  "dateFormatYearAndMonth",
  "dateFormatDateTime",
  "dateFormatDateTimeShort",
  "dateFormatTime",
  "dateFormatIsoInstant"
]).pipe(
  $I.annoteSchema("DatetimePreset", {
    description: "Predefined, locale-aware ways to print a calendar date or an instant."
  })
)

/**
 * Runtime type of {@link DatetimePreset}.
 *
 * @category models
 * @since 0.0.0
 */
export type DatetimePreset = typeof DatetimePreset.Type

/**
 * Companion namespace for {@link DatetimePreset}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DatetimePreset {
  /**
   * Encoded form of {@link DatetimePreset}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof DatetimePreset.Encoded
}

// -----------------------------------------------------------------------------
// Platform identifiers
// -----------------------------------------------------------------------------

/**
 * Kind of platform identifier a string property holds, so applications can print the thing it names.
 *
 * **Details**
 *
 * `userOrGroupId` renders the identified user or group, `resourceRid` the
 * platform resource behind a resource identifier and `artifactGid` the artifact
 * behind a global artifact identifier. Resolving any of them needs a lookup
 * service.
 *
 * @category models
 * @since 0.0.0
 */
export const KnownType = LiteralKit(["userOrGroupId", "resourceRid", "artifactGid"]).pipe(
  $I.annoteSchema("KnownType", {
    description: "Kind of platform identifier a string property holds: a user or group, a resource or an artifact."
  })
)

/**
 * Runtime type of {@link KnownType}.
 *
 * @category models
 * @since 0.0.0
 */
export type KnownType = typeof KnownType.Type

/**
 * Companion namespace for {@link KnownType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace KnownType {
  /**
   * Encoded form of {@link KnownType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof KnownType.Encoded
}
