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
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Tag vocabularies
// -----------------------------------------------------------------------------

/**
 * The kinds of value a display-formatting rule can print.
 *
 * **Details**
 *
 * {@link NumberFormatKind} lists the numeric rules. {@link KnownType} identifies the platform identifiers a text rule can display.
 *
 * A rule only applies to a property of the matching kind: `number` to every
 * numeric property, `timestamp` to instants, `date` to calendar dates (see {@link DatetimePreset} for their display choices),
 * `boolean` to booleans and `knownType` to values that hold a platform
 * identifier.
 *
 * **Example** (List the kinds of formatting rule)
 *
 * ```ts
 * import { ValueFormatKind } from "@beep/table-schema/ValueFormatValues"
 *
 * const kinds = ValueFormatKind.literals
 * kinds // => ["Number", "Timestamp", "Date", "Boolean", "KnownType"]
 * ```
 *
 * @see {@link ValueFormatKind.Encoded} for the input alternatives including `"Number"` and `"Boolean"`
 * @category models
 */
export const ValueFormatKind = LiteralKit(["Number", "Timestamp", "Date", "Boolean", "KnownType"]).pipe(
  $I.annotate("ValueFormatKind", {
    description: "The kinds of value a display-formatting rule can print."
  })
)

export type ValueFormatKind = typeof ValueFormatKind.Type

export declare namespace ValueFormatKind {
  /**
   * `ValueFormatKind` on the wire.
   *
   * @see {@link ValueFormatKind} for the schema that distinguishes the cases including `"Number"` and `"Boolean"`
   * @category models
   */
  export type Encoded = "Number" | "Boolean" | "Date" | "Timestamp" | "KnownType"
}

/**
 * The ways a number can be printed: plain, labelled, with a unit, as a duration, scaled or as a ratio.
 *
 * **Details**
 *
 * Numeric rules can specify a {@link NumberScale}, {@link NumberRatio} or {@link CurrencyStyle}. Duration rules pair a {@link DurationInputUnit} with a {@link DurationPrecision}.
 *
 * **Example** (Pick the number formats that carry a unit)
 *
 * ```ts
 * import { NumberFormatKind } from "@beep/table-schema/ValueFormatValues"
 *
 * const UnitKind = NumberFormatKind.pick(["Currency", "StandardUnit", "CustomUnit"])
 * const kinds = UnitKind.literals
 * kinds // => ["Currency", "StandardUnit", "CustomUnit"]
 * ```
 *
 * @see {@link NumberFormatKind.Encoded} for the input alternatives including `"Affix"` and `"Standard"`
 * @category models
 */
export const NumberFormatKind = LiteralKit([
  "Standard",
  "FixedValues",
  "Currency",
  "StandardUnit",
  "CustomUnit",
  "Affix",
  "Duration",
  "Scale",
  "Ratio"
]).pipe(
  $I.annotate("NumberFormatKind", {
    description: "The ways a number can be printed: plain, labelled, with a unit, as a duration, scaled or as a ratio."
  })
)

export type NumberFormatKind = typeof NumberFormatKind.Type

export declare namespace NumberFormatKind {
  /**
   * `NumberFormatKind` on the wire.
   *
   * @see {@link NumberFormatKind} for the schema that distinguishes the cases including `"Affix"` and `"Standard"`
   * @category models
   */
  export type Encoded =
    | "Affix"
    | "Standard"
    | "FixedValues"
    | "Currency"
    | "StandardUnit"
    | "CustomUnit"
    | "Duration"
    | "Scale"
    | "Ratio"
}

// -----------------------------------------------------------------------------
// Number settings
// -----------------------------------------------------------------------------

/**
 * How the magnitude of a number is written: in full, with an exponent or abbreviated.
 *
 * **Details**
 *
 * How the magnitude of a number is written. {@link CurrencyStyle} controls the abbreviation of currency amounts.
 *
 * For 1234: `standard` prints "1,234", `scientific` and `engineering` print
 * "1.234E3" (engineering keeps the exponent a multiple of three) and `compact`
 * prints "1.2K".
 *
 * **Example** (Decode a number notation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { NumberNotation } from "@beep/table-schema/ValueFormatValues"
 *
 * const notation = await Effect.runPromise(S.decodeEffect(NumberNotation)("Scientific"))
 * notation // => "Scientific"
 * ```
 *
 * @see {@link NumberNotation.Encoded} for the input alternatives including `"Standard"` and `"Scientific"`
 * @category models
 */
export const NumberNotation = LiteralKit(["Standard", "Scientific", "Engineering", "Compact"]).pipe(
  $I.annotate("NumberNotation", {
    description: "How the magnitude of a number is written: in full, with an exponent or abbreviated."
  })
)

export type NumberNotation = typeof NumberNotation.Type

export declare namespace NumberNotation {
  /**
   * `NumberNotation` on the wire.
   *
   * @see {@link NumberNotation} for the schema that distinguishes the cases including `"Standard"` and `"Scientific"`
   * @category models
   */
  export type Encoded = "Standard" | "Scientific" | "Engineering" | "Compact"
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
 * ```ts
 * import * as A from "effect/Array"
 * import { NumberRoundingMode } from "@beep/table-schema/ValueFormatValues"
 *
 * const round = NumberRoundingMode.match({
 *   Ceil: () => Math.ceil,
 *   Floor: () => Math.floor,
 *   RoundClosest: () => Math.round,
 * })
 * const rounded = A.map(NumberRoundingMode.literals, (mode) => round(mode)(2.5))
 * rounded // => [3, 2, 3]
 * ```
 *
 * @see {@link NumberRoundingMode.Encoded} for the input alternatives including `"Ceil"` and `"Floor"`
 * @category models
 */
export const NumberRoundingMode = LiteralKit(["Ceil", "Floor", "RoundClosest"]).pipe(
  $I.annotate("NumberRoundingMode", {
    description: "Which way a number is rounded when it has more digits than the format shows."
  })
)

export type NumberRoundingMode = typeof NumberRoundingMode.Type

export declare namespace NumberRoundingMode {
  /**
   * `NumberRoundingMode` on the wire.
   *
   * @see {@link NumberRoundingMode} for the schema that distinguishes the cases including `"Ceil"` and `"Floor"`
   * @category models
   */
  export type Encoded = "Ceil" | "Floor" | "RoundClosest"
}

/**
 * How a currency amount is abbreviated: written in full or compacted.
 *
 * **Details**
 *
 * How a currency amount is abbreviated.
 *
 * The platform documents `standard` as "USD 1,234.56" and `compact` as
 * "USD 1.2K". This axis is independent of {@link NumberNotation}, which also
 * has a `compact` literal.
 *
 * **Example** (Decode a currency style)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { CurrencyStyle } from "@beep/table-schema/ValueFormatValues"
 *
 * const style = await Effect.runPromise(S.decodeEffect(CurrencyStyle)("Compact"))
 * style // => "Compact"
 * ```
 *
 * @see {@link CurrencyStyle.Encoded} for the input alternatives `"Standard"` and `"Compact"`
 * @category models
 */
export const CurrencyStyle = LiteralKit(["Standard", "Compact"]).pipe(
  $I.annotate("CurrencyStyle", {
    description: "How a currency amount is abbreviated: written in full or compacted."
  })
)

export type CurrencyStyle = typeof CurrencyStyle.Type

export declare namespace CurrencyStyle {
  /**
   * `CurrencyStyle` on the wire.
   *
   * @see {@link CurrencyStyle} for the schema that distinguishes the cases `"Standard"` and `"Compact"`
   * @category models
   */
  export type Encoded = "Standard" | "Compact"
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
 * ```ts
 * import { NumberScale } from "@beep/table-schema/ValueFormatValues"
 *
 * const divisorOf = NumberScale.match({
 *   Thousands: () => 1e3,
 *   Millions: () => 1e6,
 *   Billions: () => 1e9,
 * })
 * const scaled = 1500 / divisorOf("Thousands")
 * scaled // => 1.5
 * ```
 *
 * @see {@link NumberScale.Encoded} for the input alternatives including `"Thousands"` and `"Millions"`
 * @category models
 */
export const NumberScale = LiteralKit(["Thousands", "Millions", "Billions"]).pipe(
  $I.annotate("NumberScale", {
    description: "Power of ten a number is divided by before it is printed with a magnitude suffix."
  })
)

export type NumberScale = typeof NumberScale.Type

export declare namespace NumberScale {
  /**
   * `NumberScale` on the wire.
   *
   * @see {@link NumberScale} for the schema that distinguishes the cases including `"Thousands"` and `"Millions"`
   * @category models
   */
  export type Encoded = "Thousands" | "Millions" | "Billions"
}

/**
 * Proportion a fraction is printed as: per hundred, per thousand or per ten thousand.
 *
 * **Details**
 *
 * Proportion a fraction is printed as.
 *
 * `percentage` multiplies by 100 ("%"), `perMille` by 1000 ("‰") and
 * `basisPoints` by 10000 ("bps"), so 0.15 prints as "15%".
 *
 * **Example** (Find the multiplier of a ratio)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { NumberRatio } from "@beep/table-schema/ValueFormatValues"
 *
 * const multiplierOf = NumberRatio.match({
 *   Percentage: () => 100,
 *   PerMille: () => 1000,
 *   BasisPoints: () => 10000,
 * })
 * const multipliers = A.map(NumberRatio.literals, (ratio) => multiplierOf(ratio))
 * multipliers // => [100, 1000, 10000]
 * ```
 *
 * @see {@link NumberRatio.Encoded} for the input alternatives including `"Percentage"` and `"PerMille"`
 * @category models
 */
export const NumberRatio = LiteralKit(["Percentage", "PerMille", "BasisPoints"]).pipe(
  $I.annotate("NumberRatio", {
    description: "Proportion a fraction is printed as: per hundred, per thousand or per ten thousand."
  })
)

export type NumberRatio = typeof NumberRatio.Type

export declare namespace NumberRatio {
  /**
   * `NumberRatio` on the wire.
   *
   * @see {@link NumberRatio} for the schema that distinguishes the cases including `"Percentage"` and `"PerMille"`
   * @category models
   */
  export type Encoded = "Percentage" | "PerMille" | "BasisPoints"
}

// -----------------------------------------------------------------------------
// Durations
// -----------------------------------------------------------------------------

/**
 * Finest unit a printed duration may show, or `auto` to leave the choice to the platform.
 *
 * **Details**
 *
 * Finest unit a printed duration may show. {@link DurationInputUnit} specifies the stored unit.
 *
 * **Example** (Decode a duration precision)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DurationPrecision } from "@beep/table-schema/ValueFormatValues"
 *
 * const precision = await Effect.runPromise(S.decodeEffect(DurationPrecision)("Minutes"))
 * precision // => "Minutes"
 * ```
 *
 * @see {@link DurationPrecision.Encoded} for the input alternatives including `"Seconds"` and `"Days"`
 * @category models
 */
export const DurationPrecision = LiteralKit(["Days", "Hours", "Minutes", "Seconds", "Auto"]).pipe(
  $I.annotate("DurationPrecision", {
    description: "Finest unit a printed duration may show, or `auto` to leave the choice to the platform."
  })
)

export type DurationPrecision = typeof DurationPrecision.Type

export declare namespace DurationPrecision {
  /**
   * `DurationPrecision` on the wire.
   *
   * @see {@link DurationPrecision} for the schema that distinguishes the cases including `"Seconds"` and `"Days"`
   * @category models
   */
  export type Encoded = "Seconds" | "Days" | "Hours" | "Minutes" | "Auto"
}

/**
 * Unit the stored number of a duration property is counted in.
 *
 * **Details**
 *
 * {@link DurationPrecision} selects the finest unit to display.
 *
 * **Example** (Convert a stored duration to milliseconds)
 *
 * ```ts
 * import { DurationInputUnit } from "@beep/table-schema/ValueFormatValues"
 *
 * const millisPer = DurationInputUnit.match({ Seconds: () => 1000, Milliseconds: () => 1 })
 * const millis = 90 * millisPer("Seconds")
 * millis // => 90000
 * ```
 *
 * @see {@link DurationInputUnit.Encoded} for the input alternatives `"Seconds"` and `"Milliseconds"`
 * @category models
 */
export const DurationInputUnit = LiteralKit(["Seconds", "Milliseconds"]).pipe(
  $I.annotate("DurationInputUnit", {
    description: "Unit the stored number of a duration property is counted in."
  })
)

export type DurationInputUnit = typeof DurationInputUnit.Type

export declare namespace DurationInputUnit {
  /**
   * `DurationInputUnit` on the wire.
   *
   * @see {@link DurationInputUnit} for the schema that distinguishes the cases `"Seconds"` and `"Milliseconds"`
   * @category models
   */
  export type Encoded = "Seconds" | "Milliseconds"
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
 * @see {@link DatetimePreset.Encoded} for the input alternatives including `"DateFormatRelativeToNow"` and `"DateFormatDate"`
 * @category models
 */
export const DatetimePreset = LiteralKit([
  "DateFormatRelativeToNow",
  "DateFormatDate",
  "DateFormatYearAndMonth",
  "DateFormatDateTime",
  "DateFormatDateTimeShort",
  "DateFormatTime",
  "DateFormatIsoInstant"
]).pipe(
  $I.annotate("DatetimePreset", {
    description: "Predefined, locale-aware ways to print a calendar date or an instant."
  })
)

export type DatetimePreset = typeof DatetimePreset.Type

export declare namespace DatetimePreset {
  /**
   * `DatetimePreset` on the wire.
   *
   * @see {@link DatetimePreset} for the schema that distinguishes the cases including `"DateFormatRelativeToNow"` and `"DateFormatDate"`
   * @category models
   */
  export type Encoded =
    | "DateFormatRelativeToNow"
    | "DateFormatDate"
    | "DateFormatYearAndMonth"
    | "DateFormatDateTime"
    | "DateFormatDateTimeShort"
    | "DateFormatTime"
    | "DateFormatIsoInstant"
}

// -----------------------------------------------------------------------------
// Platform identifiers
// -----------------------------------------------------------------------------

/**
 * Kind of platform identifier a string property holds: a user or group, a resource or an artifact.
 *
 * **Details**
 *
 * Kind of platform identifier a string property holds, so applications can print the thing it names.
 *
 * `userOrGroupId` renders the identified user or group, `resourceRid` the
 * platform resource behind a resource identifier and `artifactGid` the artifact
 * behind a global artifact identifier. Resolving any of them needs a lookup
 * service.
 *
 * @see {@link KnownType.Encoded} for the input alternatives including `"UserOrGroupId"` and `"ResourceRid"`
 * @category models
 */
export const KnownType = LiteralKit(["UserOrGroupId", "ResourceRid", "ArtifactGid"]).pipe(
  $I.annotate("KnownType", {
    description: "Kind of platform identifier a string property holds: a user or group, a resource or an artifact."
  })
)

export type KnownType = typeof KnownType.Type

export declare namespace KnownType {
  /**
   * `KnownType` on the wire.
   *
   * @see {@link KnownType} for the schema that distinguishes the cases including `"UserOrGroupId"` and `"ResourceRid"`
   * @category models
   */
  export type Encoded = "UserOrGroupId" | "ResourceRid" | "ArtifactGid"
}
