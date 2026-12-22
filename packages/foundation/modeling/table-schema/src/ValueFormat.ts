/**
 * Display-formatting rules: how an application prints the value of a property.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import * as Formatters from "@beep/locale/Formatters"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import * as R from "@beep/utils/Record"

import { PropertyApiName } from "./Identifier.ts"
import {
  CurrencyStyle,
  DatetimePreset,
  DurationInputUnit,
  DurationPrecision,
  KnownType,
  NumberFormatKind,
  NumberNotation,
  NumberRatio,
  NumberRoundingMode,
  NumberScale,
  ValueFormatKind
} from "./ValueFormatValues.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Text that is fixed or read from the object
// -----------------------------------------------------------------------------

const PropertyOrConstantKind = LiteralKit(["Constant", "PropertyType"])

/**
 * Text that is the same for every object.
 *
 * @see {@link StringConstant.Encoded} for the `Constant` record with `value`
 * @category models
 */
export class StringConstant extends S.Opaque<StringConstant, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Constant"),
    value: S.String.annotateKey({ description: "The text to use, verbatim." })
  }).pipe($I.annotate("StringConstant", { description: "Text that is the same for every object." }))
) {}

export declare namespace StringConstant {
  /**
   * `StringConstant` on the wire.
   *
   * @see {@link StringConstant} for the schema that checks the `Constant` record with `value`
   * @category models
   */
  export interface Encoded {
    readonly type: "Constant"
    readonly value: string
  }
}

/**
 * Text read, at format time, from another property of the object being printed.
 *
 * **Details**
 *
 * The wire tags this case `propertyType`. Its {@link PropertyApiName} identifies the property whose
 * *value* supplies the text. Nothing is fetched: when that property is not
 * loaded or is null there is no text.
 *
 * @see {@link PropertyLookup.Encoded} for the `PropertyType` record with `propertyApiName`
 * @category models
 */
export class PropertyLookup extends S.Opaque<PropertyLookup, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("PropertyType"),
    propertyApiName: PropertyApiName.annotateKey({
      description: "Sibling property whose value supplies the text."
    })
  }).pipe(
    $I.annotate("PropertyLookup", {
      description: "Text read, at format time, from another property of the object being printed."
    })
  )
) {}

export declare namespace PropertyLookup {
  /**
   * `PropertyLookup` on the wire.
   *
   * @see {@link PropertyLookup} for the schema that checks the `PropertyType` record with `propertyApiName`
   * @category models
   */
  export interface Encoded {
    readonly type: "PropertyType"
    readonly propertyApiName: PropertyApiName.Encoded
  }
}

/**
 * Text a formatting rule needs: fixed, or read from a sibling property of the same object.
 *
 * **Details**
 *
 * A formatting rule takes fixed text from {@link StringConstant} or reads a sibling property through {@link PropertyLookup}.
 *
 * This is what makes a rule data-driven per object: the currency code of an
 * amount, the unit of a measurement, the affixes around a number and the time
 * zone of an instant can each live in a neighbouring property.
 *
 * **Example** (Resolve a currency code against an object)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as R from "effect/Record"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { PropertyOrConstant } from "@beep/table-schema/ValueFormat"
 *
 * const row: Record<string, string> = { currency: "EUR" }
 * const resolve = PropertyOrConstant.match({
 *   Constant: ({ value }) => value,
 *   PropertyType: ({ propertyApiName }) => O.getOrElse(R.get(row, propertyApiName), () => "unknown"),
 * })
 * const sources = [
 *   PropertyOrConstant.cases.Constant.make({ value: "USD" }),
 *   PropertyOrConstant.cases.PropertyType.make({ propertyApiName: PropertyApiName.make("currency") }),
 * ]
 * const codes = A.map(sources, (source) => resolve(source))
 * codes // => ["USD", "EUR"]
 * ```
 *
 * @see {@link PropertyOrConstant.Encoded} for the input alternatives `StringConstant.Encoded` and `PropertyLookup.Encoded`
 * @category models
 */
export const PropertyOrConstant = PropertyOrConstantKind.mapMembers(() =>
  Tuple.make(StringConstant, PropertyLookup)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("PropertyOrConstant", {
    description: "Text a formatting rule needs: fixed, or read from a sibling property of the same object."
  })
)

export type PropertyOrConstant = typeof PropertyOrConstant.Type

export declare namespace PropertyOrConstant {
  /**
   * `PropertyOrConstant` on the wire.
   *
   * @see {@link PropertyOrConstant} for the schema that distinguishes the cases `StringConstant.Encoded` and `PropertyLookup.Encoded`
   * @category models
   */
  export type Encoded = StringConstant.Encoded | PropertyLookup.Encoded
}

// -----------------------------------------------------------------------------
// Number settings
// -----------------------------------------------------------------------------

/**
 * Digit, grouping, notation and rounding settings applied to a number before any unit or affix.
 *
 * **Details**
 *
 * Every digit count is a whole number. Apply {@link IntlDigitBounds} to check the ranges the formatter accepts.
 *
 * **Example** (Encode only the settings that are set)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { NumberFormatOptions } from "@beep/table-schema/ValueFormat"
 *
 * const options = NumberFormatOptions.make({ maximumFractionDigits: O.some(2), notation: O.some("Compact") })
 * const wire = await Effect.runPromise(S.encodeEffect(NumberFormatOptions)(options))
 * wire // => { maximumFractionDigits: 2, notation: "Compact" }
 * ```
 *
 * @see {@link NumberFormatOptions.Encoded} for fields such as `useGrouping` and `convertNegativeToParenthesis`
 * @category models
 */
export class NumberFormatOptions extends S.Opaque<NumberFormatOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    useGrouping: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Whether digits are grouped with thousands separators." })
    ),
    convertNegativeToParenthesis: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Whether a negative number is wrapped in parentheses instead of signed." })
    ),
    ...Formatters.numberDigitFields,
    notation: S.OptionFromOptionalKey(NumberNotation).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "How the magnitude is written, absent for the locale's default." })
    ),
    roundingMode: S.OptionFromOptionalKey(NumberRoundingMode).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Which way excess digits are rounded, absent for the locale's default." })
    )
  }).pipe(
    $I.annotate("NumberFormatOptions", {
      description: "Digit, grouping, notation and rounding settings applied to a number before any unit or affix."
    })
  )
) {}

export declare namespace NumberFormatOptions {
  /**
   * `NumberFormatOptions` on the wire.
   *
   * @see {@link NumberFormatOptions} for the schema that checks fields such as `useGrouping` and `convertNegativeToParenthesis`
   * @category models
   */
  export interface Encoded {
    readonly useGrouping?: boolean
    readonly convertNegativeToParenthesis?: boolean
    readonly minimumIntegerDigits?: number
    readonly minimumFractionDigits?: number
    readonly maximumFractionDigits?: number
    readonly minimumSignificantDigits?: number
    readonly maximumSignificantDigits?: number
    readonly notation?: NumberNotation.Encoded
    readonly roundingMode?: NumberRoundingMode.Encoded
  }
}

// Digit counts as a formatter accepts them: absent, or a whole number inside the engine's range.
const IntegerDigitCount = S.Option(S.Int.check(S.isBetween({ minimum: 1, maximum: 21 }))).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)
const FractionDigitCount = S.Option(S.Int.check(S.isBetween({ minimum: 0, maximum: 100 }))).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)
const isOrdered: {
  (minimum: O.Option<number>, maximum: O.Option<number>): boolean
  (maximum: O.Option<number>): (minimum: O.Option<number>) => boolean
} = dual(
  2,
  (minimum: O.Option<number>, maximum: O.Option<number>): boolean =>
    !O.exists(minimum, (least) => O.exists(maximum, (most) => least > most))
)

/**
 * The digit-count bounds `Intl.NumberFormat` enforces when a number is actually rendered.
 *
 * **When to use**
 *
 * Use when authoring or linting a rule that must render:
 * `NumberFormatOptions.check(IntlDigitBounds)`. Do not add it to a schema that
 * decodes platform responses, because the platform does not promise these bounds.
 *
 * **Details**
 *
 * Integer and significant digit counts are whole numbers from 1 to 21,
 * fraction digit counts are whole numbers from 0 to 100, and each minimum is
 * at most its maximum. A formatter throws a `RangeError` on anything else.
 *
 * **Example** (Reject settings a formatter would throw on)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { IntlDigitBounds, NumberFormatOptions } from "@beep/table-schema/ValueFormat"
 *
 * const isRenderable = S.is(NumberFormatOptions.check(IntlDigitBounds))
 * const verdicts = [
 *   isRenderable(NumberFormatOptions.make({ minimumFractionDigits: O.some(2), maximumFractionDigits: O.some(4) })),
 *   isRenderable(NumberFormatOptions.make({ minimumFractionDigits: O.some(4), maximumFractionDigits: O.some(2) })),
 *   isRenderable(NumberFormatOptions.make({ minimumIntegerDigits: O.some(0) })),
 * ]
 * verdicts // => [true, false, false]
 * ```
 *
 * @category predicates
 */
export const IntlDigitBounds = S.makeFilterGroup<NumberFormatOptions>(
  [
    S.makeFilter((options) => IntegerDigitCount.is(options.minimumIntegerDigits), {
      title: "Integer Digit Count",
      description: "A minimum integer digit count that is a whole number from 1 to 21.",
      expected: "a minimumIntegerDigits that is a whole number from 1 to 21"
    }),
    S.makeFilter(
      (options) =>
        FractionDigitCount.is(options.minimumFractionDigits) && FractionDigitCount.is(options.maximumFractionDigits),
      {
        title: "Fraction Digit Count",
        description: "Fraction digit counts that are whole numbers from 0 to 100.",
        expected: "minimumFractionDigits and maximumFractionDigits that are whole numbers from 0 to 100"
      }
    ),
    S.makeFilter(
      (options) =>
        IntegerDigitCount.is(options.minimumSignificantDigits) &&
        IntegerDigitCount.is(options.maximumSignificantDigits),
      {
        title: "Significant Digit Count",
        description: "Significant digit counts that are whole numbers from 1 to 21.",
        expected: "minimumSignificantDigits and maximumSignificantDigits that are whole numbers from 1 to 21"
      }
    ),
    S.makeFilter(
      (options) =>
        isOrdered(options.minimumFractionDigits, options.maximumFractionDigits) &&
        isOrdered(options.minimumSignificantDigits, options.maximumSignificantDigits),
      {
        title: "Ordered Digit Counts",
        description: "Minimum digit counts that do not exceed their maximum.",
        expected: "minimum digit counts that do not exceed their maximums"
      }
    )
  ],
  {
    title: "Intl Digit Bounds",
    description: "Digit counts within the bounds Intl.NumberFormat enforces when a number is rendered."
  }
)

const BaseFormatOptions = NumberFormatOptions.pipe(
  S.withConstructorDefault(Effect.succeed(NumberFormatOptions.make({}))),
  S.annotateKey({ description: "Digit, grouping, notation and rounding settings applied to the number itself." })
)

// -----------------------------------------------------------------------------
// Affixes
// -----------------------------------------------------------------------------

/**
 * Text printed directly before and after a number, with no separator added.
 *
 * **Details**
 *
 * Either side may be absent. Each {@link PropertyOrConstant} can supply fixed text or read a sibling property.
 * The wire calls the trailing side `postfix`.
 *
 * **Example** (Decorate a number with a trailing label)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Affix, PropertyOrConstant } from "@beep/table-schema/ValueFormat"
 *
 * const total = Affix.make({ postfix: O.some(PropertyOrConstant.cases.Constant.make({ value: " total" })) })
 * const sides = [O.isSome(total.prefix), O.isSome(total.postfix)]
 * sides // => [false, true]
 * ```
 *
 * @see {@link Affix.Encoded} for the `prefix` and `postfix` fields
 * @category models
 */
export class Affix extends S.Opaque<Affix, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.OptionFromOptionalKey(PropertyOrConstant).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Text printed directly before the number." })
    ),
    postfix: S.OptionFromOptionalKey(PropertyOrConstant).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Text printed directly after the number." })
    )
  }).pipe(
    $I.annotate("Affix", {
      description: "Text printed directly before and after a number, with no separator added."
    })
  )
) {}

export declare namespace Affix {
  /**
   * `Affix` on the wire.
   *
   * @see {@link Affix} for the schema that checks the `prefix` and `postfix` fields
   * @category models
   */
  export interface Encoded {
    readonly prefix?: PropertyOrConstant.Encoded
    readonly postfix?: PropertyOrConstant.Encoded
  }
}

// -----------------------------------------------------------------------------
// Durations
// -----------------------------------------------------------------------------

const DurationFormatStyleKind = LiteralKit(["HumanReadable", "Timecode"])

/**
 * Duration printed as unit-labelled parts, such as 1h 1m 1s.
 *
 * **Details**
 *
 * Duration printed as unit-labelled parts, such as "1h 1m 1s".
 *
 * @see {@link HumanReadableDuration.Encoded} for the `HumanReadable` record with `showFullUnits`
 * @category models
 */
export class HumanReadableDuration extends S.Opaque<HumanReadableDuration, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("HumanReadable"),
    showFullUnits: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Whether unit names are written in full rather than abbreviated." })
    )
  }).pipe(
    $I.annotate("HumanReadableDuration", {
      description: "Duration printed as unit-labelled parts, such as 1h 1m 1s."
    })
  )
) {}

export declare namespace HumanReadableDuration {
  /**
   * `HumanReadableDuration` on the wire.
   *
   * @see {@link HumanReadableDuration} for the schema that checks the `HumanReadable` record with `showFullUnits`
   * @category models
   */
  export interface Encoded {
    readonly type: "HumanReadable"
    readonly showFullUnits?: boolean
  }
}

/**
 * Duration printed as a clock-style timecode, such as 01:01:01.
 *
 * **Details**
 *
 * Duration printed as a clock-style timecode, such as "01:01:01".
 *
 * @see {@link TimecodeDuration.Encoded} for the `Timecode` type tag
 * @category models
 */
export class TimecodeDuration extends S.Opaque<TimecodeDuration, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Timecode") }).pipe(
    $I.annotate("TimecodeDuration", {
      description: "Duration printed as a clock-style timecode, such as 01:01:01."
    })
  )
) {}

export declare namespace TimecodeDuration {
  /**
   * `TimecodeDuration` on the wire.
   *
   * @see {@link TimecodeDuration} for the schema that checks the `Timecode` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Timecode"
  }
}

/**
 * How the parts of a duration are laid out when it is printed.
 *
 * **Details**
 *
 * {@link HumanReadableDuration} labels each part with its unit. {@link TimecodeDuration} uses a clock display.
 *
 * **Example** (Encode a duration style)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { DurationFormatStyle } from "@beep/table-schema/ValueFormat"
 *
 * const style = DurationFormatStyle.cases.HumanReadable.make({ showFullUnits: O.some(true) })
 * const wire = await Effect.runPromise(S.encodeEffect(DurationFormatStyle)(style))
 * wire // => { type: "HumanReadable", showFullUnits: true }
 * ```
 *
 * @see {@link DurationFormatStyle.Encoded} for the input alternatives `HumanReadableDuration.Encoded` and `TimecodeDuration.Encoded`
 * @category models
 */
export const DurationFormatStyle = DurationFormatStyleKind.mapMembers(() =>
  Tuple.make(HumanReadableDuration, TimecodeDuration)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("DurationFormatStyle", {
    description: "How the parts of a duration are laid out when it is printed."
  })
)

export type DurationFormatStyle = typeof DurationFormatStyle.Type

export declare namespace DurationFormatStyle {
  /**
   * `DurationFormatStyle` on the wire.
   *
   * @see {@link DurationFormatStyle} for the schema that distinguishes the cases `HumanReadableDuration.Encoded` and `TimecodeDuration.Encoded`
   * @category models
   */
  export type Encoded = HumanReadableDuration.Encoded | TimecodeDuration.Encoded
}

// -----------------------------------------------------------------------------
// Number formats
// -----------------------------------------------------------------------------

/**
 * Number printed as it is, with no unit and no scaling.
 *
 * **Details**
 *
 * {@link NumberFormatOptions} controls the digits.
 *
 * @see {@link NumberFormatStandard.Encoded} for the `Standard` record with `baseFormatOptions`
 * @category models
 */
export class NumberFormatStandard extends S.Opaque<NumberFormatStandard, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Standard"),
    baseFormatOptions: BaseFormatOptions
  }).pipe(
    $I.annotate("NumberFormatStandard", {
      description: "Number printed as it is, with no unit and no scaling."
    })
  )
) {}

export declare namespace NumberFormatStandard {
  /**
   * `NumberFormatStandard` on the wire.
   *
   * @see {@link NumberFormatStandard} for the schema that checks the `Standard` record with `baseFormatOptions`
   * @category models
   */
  export interface Encoded {
    readonly type: "Standard"
    readonly baseFormatOptions: NumberFormatOptions.Encoded
  }
}

const FixedValueKey = S.String.check(
  S.isPattern(/^-?[0-9]+$/, {
    title: "Fixed Value Key",
    description: "An integer written in base ten, the stored number a label stands for.",
    expected: "an integer key such as 1 or -3"
  })
)

// The wire guarantees integer keys. A record schema with a restricted key silently drops the keys
// that do not match, so the guarantee is checked on the encoded record, where every key is visible.
const FixedValueLabels = S.Record(S.String, S.String)
  .check(
    S.isPropertyNames(FixedValueKey, {
      title: "Fixed Value Keys",
      description: "A label table whose every key is an integer written in base ten.",
      expected: "a fixed-value table whose every key is an integer"
    })
  )
  .pipe(S.decodeTo(S.Record(FixedValueKey, S.String)))

/**
 * Number replaced by a label looked up in a fixed table of integers.
 *
 * **Details**
 *
 * Number replaced by a label looked up in a fixed table, such as 2 printed as "Second".
 *
 * A stored number with no entry in the table has no label. JSON object keys
 * are strings, so the integer keys travel, and are kept, as decimal strings.
 *
 * Every key of `values` is an integer written in base ten.
 *
 * @see {@link NumberFormatFixedValues.Encoded} for the `FixedValues` record with `values`
 * @category models
 */
export class NumberFormatFixedValues extends S.Opaque<NumberFormatFixedValues, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("FixedValues"),
    values: FixedValueLabels.annotateKey({
      description: "Label for each stored integer, keyed by the integer written in base ten."
    })
  }).pipe(
    $I.annotate("NumberFormatFixedValues", {
      description: "Number replaced by a label looked up in a fixed table of integers."
    })
  )
) {}

export declare namespace NumberFormatFixedValues {
  /**
   * `NumberFormatFixedValues` on the wire.
   *
   * @see {@link NumberFormatFixedValues} for the schema that checks the `FixedValues` record with `values`
   * @category models
   */
  export interface Encoded {
    readonly type: "FixedValues"
    readonly values: R.ReadonlyRecord<string, string>
  }
}

/**
 * Number printed as an amount of money in a currency.
 *
 * **Details**
 *
 * A {@link PropertyOrConstant} supplies the currency code and {@link CurrencyStyle} controls its display.
 *
 * @see {@link NumberFormatCurrency.Encoded} for the `Currency` record with `baseFormatOptions` and `style`
 * @category models
 */
export class NumberFormatCurrency extends S.Opaque<NumberFormatCurrency, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Currency"),
    baseFormatOptions: BaseFormatOptions,
    style: CurrencyStyle.annotateKey({ description: "Whether the amount is written in full or compacted." }),
    currencyCode: PropertyOrConstant.annotateKey({
      description: "ISO 4217 code of the currency, fixed or read from a sibling property."
    })
  }).pipe(
    $I.annotate("NumberFormatCurrency", {
      description: "Number printed as an amount of money in a currency."
    })
  )
) {}

export declare namespace NumberFormatCurrency {
  /**
   * `NumberFormatCurrency` on the wire.
   *
   * @see {@link NumberFormatCurrency} for the schema that checks the `Currency` record with `baseFormatOptions` and `style`
   * @category models
   */
  export interface Encoded {
    readonly type: "Currency"
    readonly baseFormatOptions: NumberFormatOptions.Encoded
    readonly style: CurrencyStyle.Encoded
    readonly currencyCode: PropertyOrConstant.Encoded
  }
}

/**
 * Number printed with a unit the locale knows how to write, such as meter or celsius.
 *
 * **Details**
 *
 * A {@link PropertyOrConstant} supplies a unit the locale knows how to write, such as `meter` or `celsius`.
 *
 * @see {@link NumberFormatStandardUnit.Encoded} for the `StandardUnit` record with `baseFormatOptions` and `unit`
 * @category models
 */
export class NumberFormatStandardUnit extends S.Opaque<NumberFormatStandardUnit, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("StandardUnit"),
    baseFormatOptions: BaseFormatOptions,
    unit: PropertyOrConstant.annotateKey({
      description: "Unit identifier understood by Intl.NumberFormat, fixed or read from a sibling property."
    })
  }).pipe(
    $I.annotate("NumberFormatStandardUnit", {
      description: "Number printed with a unit the locale knows how to write, such as meter or celsius."
    })
  )
) {}

export declare namespace NumberFormatStandardUnit {
  /**
   * `NumberFormatStandardUnit` on the wire.
   *
   * @see {@link NumberFormatStandardUnit} for the schema that checks the `StandardUnit` record with `baseFormatOptions` and `unit`
   * @category models
   */
  export interface Encoded {
    readonly type: "StandardUnit"
    readonly baseFormatOptions: NumberFormatOptions.Encoded
    readonly unit: PropertyOrConstant.Encoded
  }
}

/**
 * Number printed with a free-text unit after it, such as 1,500 widgets.
 *
 * **Details**
 *
 * {@link NumberFormatOptions} controls the digits and a {@link PropertyOrConstant} supplies the unit, as in "1,500 widgets".
 *
 * @see {@link NumberFormatCustomUnit.Encoded} for the `CustomUnit` record with `baseFormatOptions` and `unit`
 * @category models
 */
export class NumberFormatCustomUnit extends S.Opaque<NumberFormatCustomUnit, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("CustomUnit"),
    baseFormatOptions: BaseFormatOptions,
    unit: PropertyOrConstant.annotateKey({
      description: "Free-text unit printed after the number, fixed or read from a sibling property."
    })
  }).pipe(
    $I.annotate("NumberFormatCustomUnit", {
      description: "Number printed with a free-text unit after it, such as 1,500 widgets."
    })
  )
) {}

export declare namespace NumberFormatCustomUnit {
  /**
   * `NumberFormatCustomUnit` on the wire.
   *
   * @see {@link NumberFormatCustomUnit} for the schema that checks the `CustomUnit` record with `baseFormatOptions` and `unit`
   * @category models
   */
  export interface Encoded {
    readonly type: "CustomUnit"
    readonly baseFormatOptions: NumberFormatOptions.Encoded
    readonly unit: PropertyOrConstant.Encoded
  }
}

/**
 * Number printed between arbitrary text.
 *
 * **Details**
 *
 * The wire nests the two sides under a key also called `affix`; the domain
 * calls that {@link Affix} record `decoration` so the case does not read `affix.affix`.
 *
 * @see {@link NumberFormatAffix.Encoded} for the `Affix` record with `baseFormatOptions` and `decoration`
 * @category models
 */
export class NumberFormatAffix extends S.Opaque<NumberFormatAffix, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Affix"),
    baseFormatOptions: BaseFormatOptions,
    // Text printed directly before and after the number.
    // (Bare: annotating the key of a class would type the field as its un-branded record.)
    decoration: Affix
  }).pipe($I.annotate("NumberFormatAffix", { description: "Number printed between arbitrary text." }))
) {}

export declare namespace NumberFormatAffix {
  /**
   * `NumberFormatAffix` on the wire.
   *
   * @see {@link NumberFormatAffix} for the schema that checks the `Affix` record with `baseFormatOptions` and `decoration`
   * @category models
   */
  export interface Encoded {
    readonly type: "Affix"
    readonly baseFormatOptions: NumberFormatOptions.Encoded
    readonly decoration: Affix.Encoded
  }
}

/**
 * Number that counts seconds or milliseconds, printed as a duration.
 *
 * **Details**
 *
 * The `inputUnit` field gives the {@link DurationInputUnit} of the stored number.
 * {@link DurationFormatStyle} controls the layout and {@link DurationPrecision} sets the finest
 * unit shown. Omit `precision` to use the platform default. This format takes no {@link NumberFormatOptions}.
 *
 * @see {@link NumberFormatDuration.Encoded} for the `Duration` record with `formatStyle` and `precision`
 * @category models
 */
export class NumberFormatDuration extends S.Opaque<NumberFormatDuration, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Duration"),
    formatStyle: DurationFormatStyle.annotateKey({ description: "How the parts of the duration are laid out." }),
    precision: S.OptionFromOptionalKey(DurationPrecision).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Finest unit shown, absent for the platform default." })
    ),
    inputUnit: DurationInputUnit.annotateKey({ description: "Unit the stored number is counted in." })
  }).pipe(
    $I.annotate("NumberFormatDuration", {
      description: "Number that counts seconds or milliseconds, printed as a duration."
    })
  )
) {}

export declare namespace NumberFormatDuration {
  /**
   * `NumberFormatDuration` on the wire.
   *
   * @see {@link NumberFormatDuration} for the schema that checks the `Duration` record with `formatStyle` and `precision`
   * @category models
   */
  export interface Encoded {
    readonly type: "Duration"
    readonly formatStyle: DurationFormatStyle.Encoded
    readonly precision?: DurationPrecision.Encoded
    readonly inputUnit: DurationInputUnit.Encoded
  }
}

/**
 * Number divided by a power of ten and printed with a magnitude suffix.
 *
 * **Details**
 *
 * The {@link NumberScale} for thousands prints 1500 as "1.5K".
 *
 * @see {@link NumberFormatScale.Encoded} for the `Scale` record with `scaleType` and `baseFormatOptions`
 * @category models
 */
export class NumberFormatScale extends S.Opaque<NumberFormatScale, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Scale"),
    scaleType: NumberScale.annotateKey({ description: "Power of ten the number is divided by." }),
    baseFormatOptions: BaseFormatOptions
  }).pipe(
    $I.annotate("NumberFormatScale", {
      description: "Number divided by a power of ten and printed with a magnitude suffix."
    })
  )
) {}

export declare namespace NumberFormatScale {
  /**
   * `NumberFormatScale` on the wire.
   *
   * @see {@link NumberFormatScale} for the schema that checks the `Scale` record with `scaleType` and `baseFormatOptions`
   * @category models
   */
  export interface Encoded {
    readonly type: "Scale"
    readonly scaleType: NumberScale.Encoded
    readonly baseFormatOptions: NumberFormatOptions.Encoded
  }
}

/**
 * Fraction multiplied up and printed as a proportion, such as a percentage.
 *
 * **Details**
 *
 * The {@link NumberRatio} sets the proportion, such as 0.15 as "15%".
 *
 * @see {@link NumberFormatRatio.Encoded} for the `Ratio` record with `ratioType` and `baseFormatOptions`
 * @category models
 */
export class NumberFormatRatio extends S.Opaque<NumberFormatRatio, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Ratio"),
    ratioType: NumberRatio.annotateKey({ description: "Proportion the fraction is printed as." }),
    baseFormatOptions: BaseFormatOptions
  }).pipe(
    $I.annotate("NumberFormatRatio", {
      description: "Fraction multiplied up and printed as a proportion, such as a percentage."
    })
  )
) {}

export declare namespace NumberFormatRatio {
  /**
   * `NumberFormatRatio` on the wire.
   *
   * @see {@link NumberFormatRatio} for the schema that checks the `Ratio` record with `ratioType` and `baseFormatOptions`
   * @category models
   */
  export interface Encoded {
    readonly type: "Ratio"
    readonly ratioType: NumberRatio.Encoded
    readonly baseFormatOptions: NumberFormatOptions.Encoded
  }
}

/**
 * How a number is printed: plain, labelled, with a unit, between text, as a duration, scaled or as a ratio.
 *
 * **Details**
 *
 * A rule prints a number plain, with a unit, between text, scaled or as a ratio. {@link NumberFormatOptions} controls digits. {@link NumberFormatFixedValues} substitutes labels and {@link NumberFormatDuration} prints elapsed time.
 *
 * Seven of the nine cases carry {@link NumberFormatOptions}; `fixedValues` and
 * `duration` replace the number entirely and do not. `baseFormatOptions`
 * defaults to no settings in `make`, so `NumberFormat.cases.Standard.make({})`
 * is the plain format.
 *
 * **Example** (Tell which formats keep the number visible)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { NumberFormat } from "@beep/table-schema/ValueFormat"
 *
 * const replacesNumber = NumberFormat.isAnyOf(["FixedValues", "Duration"])
 * const formats = [
 *   NumberFormat.cases.Standard.make({}),
 *   NumberFormat.cases.FixedValues.make({ values: { "1": "First", "2": "Second" } }),
 * ]
 * const flags = A.map(formats, (format) => replacesNumber(format))
 * flags // => [false, true]
 * ```
 *
 * @see {@link NumberFormat.Encoded} for the input alternatives including `NumberFormatStandard.Encoded` and `NumberFormatFixedValues.Encoded`
 * @category models
 */
export const NumberFormat = NumberFormatKind.mapMembers(() =>
  Tuple.make(
    NumberFormatStandard,
    NumberFormatFixedValues,
    NumberFormatCurrency,
    NumberFormatStandardUnit,
    NumberFormatCustomUnit,
    NumberFormatAffix,
    NumberFormatDuration,
    NumberFormatScale,
    NumberFormatRatio
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("NumberFormat", {
    description:
      "How a number is printed: plain, labelled, with a unit, between text, as a duration, scaled or as a ratio."
  })
)

export type NumberFormat = typeof NumberFormat.Type

export declare namespace NumberFormat {
  /**
   * `NumberFormat` on the wire.
   *
   * @see {@link NumberFormat} for the schema that distinguishes the cases including `NumberFormatStandard.Encoded` and `NumberFormatFixedValues.Encoded`
   * @category models
   */
  export type Encoded =
    | NumberFormatStandard.Encoded
    | NumberFormatFixedValues.Encoded
    | NumberFormatCurrency.Encoded
    | NumberFormatStandardUnit.Encoded
    | NumberFormatCustomUnit.Encoded
    | NumberFormatAffix.Encoded
    | NumberFormatDuration.Encoded
    | NumberFormatScale.Encoded
    | NumberFormatRatio.Encoded
}

// -----------------------------------------------------------------------------
// Dates and instants
// -----------------------------------------------------------------------------

const DatetimeFormatKind = LiteralKit(["StringFormat", "LocalizedFormat"])

/**
 * Date or instant printed with a custom pattern.
 *
 * @see {@link DatetimeStringFormat.Encoded} for the `StringFormat` record with `pattern`
 * @category models
 */
export class DatetimeStringFormat extends S.Opaque<DatetimeStringFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("StringFormat"),
    pattern: S.String.annotateKey({ description: "Date format pattern the value is printed with." })
  }).pipe(
    $I.annotate("DatetimeStringFormat", {
      description: "Date or instant printed with a custom pattern."
    })
  )
) {}

export declare namespace DatetimeStringFormat {
  /**
   * `DatetimeStringFormat` on the wire.
   *
   * @see {@link DatetimeStringFormat} for the schema that checks the `StringFormat` record with `pattern`
   * @category models
   */
  export interface Encoded {
    readonly type: "StringFormat"
    readonly pattern: string
  }
}

/**
 * Date or instant printed with one of the predefined, locale-aware presets.
 *
 * **Details**
 *
 * The wire keeps the {@link DatetimePreset} under a key called `format`, inside a value that
 * is itself the `format` of its rule; the domain calls it `preset`.
 *
 * @see {@link DatetimeLocalizedFormat.Encoded} for the `LocalizedFormat` record with `preset`
 * @category models
 */
export class DatetimeLocalizedFormat extends S.Opaque<DatetimeLocalizedFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("LocalizedFormat"),
    preset: DatetimePreset.annotateKey({ description: "Which predefined rendering to use." })
  }).pipe(
    $I.annotate("DatetimeLocalizedFormat", {
      description: "Date or instant printed with one of the predefined, locale-aware presets."
    })
  )
) {}

export declare namespace DatetimeLocalizedFormat {
  /**
   * `DatetimeLocalizedFormat` on the wire.
   *
   * @see {@link DatetimeLocalizedFormat} for the schema that checks the `LocalizedFormat` record with `preset`
   * @category models
   */
  export interface Encoded {
    readonly type: "LocalizedFormat"
    readonly preset: DatetimePreset.Encoded
  }
}

/**
 * How a calendar date or an instant is printed: by a custom pattern or by a locale-aware preset.
 *
 * **Details**
 *
 * A date or instant uses a custom pattern ({@link DatetimeStringFormat}) or a locale-aware preset ({@link DatetimeLocalizedFormat}).
 *
 * @see {@link DatetimeFormat.Encoded} for the input alternatives `DatetimeStringFormat.Encoded` and `DatetimeLocalizedFormat.Encoded`
 * @category models
 */
export const DatetimeFormat = DatetimeFormatKind.mapMembers(() =>
  Tuple.make(DatetimeStringFormat, DatetimeLocalizedFormat)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("DatetimeFormat", {
    description: "How a calendar date or an instant is printed: by a custom pattern or by a locale-aware preset."
  })
)

export type DatetimeFormat = typeof DatetimeFormat.Type

export declare namespace DatetimeFormat {
  /**
   * `DatetimeFormat` on the wire.
   *
   * @see {@link DatetimeFormat} for the schema that distinguishes the cases `DatetimeStringFormat.Encoded` and `DatetimeLocalizedFormat.Encoded`
   * @category models
   */
  export type Encoded = DatetimeStringFormat.Encoded | DatetimeLocalizedFormat.Encoded
}

const DatetimeTimezoneKind = LiteralKit(["Static", "User"])

/**
 * One fixed time zone for every viewer, given as text or read from a sibling property.
 *
 * **Details**
 *
 * A {@link PropertyOrConstant} supplies the zone identifier.
 *
 * @see {@link StaticTimezone.Encoded} for the `Static` record with `zoneId`
 * @category models
 */
export class StaticTimezone extends S.Opaque<StaticTimezone, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Static"),
    zoneId: PropertyOrConstant.annotateKey({
      description: "IANA time zone identifier, fixed or read from a sibling property."
    })
  }).pipe(
    $I.annotate("StaticTimezone", {
      description: "One fixed time zone for every viewer, given as text or read from a sibling property."
    })
  )
) {}

export declare namespace StaticTimezone {
  /**
   * `StaticTimezone` on the wire.
   *
   * @see {@link StaticTimezone} for the schema that checks the `Static` record with `zoneId`
   * @category models
   */
  export interface Encoded {
    readonly type: "Static"
    readonly zoneId: PropertyOrConstant.Encoded
  }
}

/**
 * The time zone of whoever is looking at the value.
 *
 * @see {@link UserTimezone.Encoded} for the `User` type tag
 * @category models
 */
export class UserTimezone extends S.Opaque<UserTimezone, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("User") }).pipe(
    $I.annotate("UserTimezone", { description: "The time zone of whoever is looking at the value." })
  )
) {}

export declare namespace UserTimezone {
  /**
   * `UserTimezone` on the wire.
   *
   * @see {@link UserTimezone} for the schema that checks the `User` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "User"
  }
}

/**
 * Time zone an instant is printed in: one fixed zone, or each viewer's own.
 *
 * **Details**
 *
 * An instant appears in a fixed zone ({@link StaticTimezone}) or the viewer's own zone ({@link UserTimezone}).
 *
 * **Example** (Tell a fixed zone from the viewer's zone)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { DatetimeTimezone, PropertyOrConstant } from "@beep/table-schema/ValueFormat"
 *
 * const zones = [
 *   DatetimeTimezone.cases.User.make({}),
 *   DatetimeTimezone.cases.Static.make({ zoneId: PropertyOrConstant.cases.Constant.make({ value: "Europe/Rome" }) }),
 * ]
 * const fixed = A.map(zones, (zone) => DatetimeTimezone.guards.Static(zone))
 * fixed // => [false, true]
 * ```
 *
 * @see {@link DatetimeTimezone.Encoded} for the input alternatives `StaticTimezone.Encoded` and `UserTimezone.Encoded`
 * @category models
 */
export const DatetimeTimezone = DatetimeTimezoneKind.mapMembers(() => Tuple.make(StaticTimezone, UserTimezone)).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("DatetimeTimezone", {
    description: "Time zone an instant is printed in: one fixed zone, or each viewer's own."
  })
)

export type DatetimeTimezone = typeof DatetimeTimezone.Type

export declare namespace DatetimeTimezone {
  /**
   * `DatetimeTimezone` on the wire.
   *
   * @see {@link DatetimeTimezone} for the schema that distinguishes the cases `StaticTimezone.Encoded` and `UserTimezone.Encoded`
   * @category models
   */
  export type Encoded = StaticTimezone.Encoded | UserTimezone.Encoded
}

// -----------------------------------------------------------------------------
// Value formats
// -----------------------------------------------------------------------------

/**
 * Rule that prints a numeric property with a number format.
 *
 * **Details**
 *
 * Rule that prints a numeric property with a {@link NumberFormat}.
 *
 * The wire keeps the number format under `numberType`, a second discriminator
 * next to `type`; the domain calls it `format`, as the date and timestamp rules do.
 *
 * @see {@link NumberValueFormat.Encoded} for the `Number` record with `format`
 * @category models
 */
export class NumberValueFormat extends S.Opaque<NumberValueFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Number"),
    format: NumberFormat.annotateKey({ description: "How the number is printed." })
  }).pipe(
    $I.annotate("NumberValueFormat", {
      description: "Rule that prints a numeric property with a number format."
    })
  )
) {}

export declare namespace NumberValueFormat {
  /**
   * `NumberValueFormat` on the wire.
   *
   * @see {@link NumberValueFormat} for the schema that checks the `Number` record with `format`
   * @category models
   */
  export interface Encoded {
    readonly type: "Number"
    readonly format: NumberFormat.Encoded
  }
}

/**
 * Rule that prints an instant with a datetime format in a chosen time zone.
 *
 * **Details**
 *
 * Rule that prints an instant with a {@link DatetimeFormat} in the zone selected by {@link DatetimeTimezone}.
 *
 * @see {@link TimestampValueFormat.Encoded} for the `Timestamp` record with `format` and `displayTimezone`
 * @category models
 */
export class TimestampValueFormat extends S.Opaque<TimestampValueFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Timestamp"),
    format: DatetimeFormat.annotateKey({ description: "How the instant is printed." }),
    displayTimezone: DatetimeTimezone.annotateKey({ description: "Time zone the instant is printed in." })
  }).pipe(
    $I.annotate("TimestampValueFormat", {
      description: "Rule that prints an instant with a datetime format in a chosen time zone."
    })
  )
) {}

export declare namespace TimestampValueFormat {
  /**
   * `TimestampValueFormat` on the wire.
   *
   * @see {@link TimestampValueFormat} for the schema that checks the `Timestamp` record with `format` and `displayTimezone`
   * @category models
   */
  export interface Encoded {
    readonly type: "Timestamp"
    readonly format: DatetimeFormat.Encoded
    readonly displayTimezone: DatetimeTimezone.Encoded
  }
}

/**
 * Rule that prints a calendar date with a datetime format.
 *
 * **Details**
 *
 * Rule that prints a calendar date with a {@link DatetimeFormat}; a date has no time zone to choose.
 *
 * @see {@link DateValueFormat.Encoded} for the `Date` record with `format`
 * @category models
 */
export class DateValueFormat extends S.Opaque<DateValueFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Date"),
    format: DatetimeFormat.annotateKey({ description: "How the date is printed." })
  }).pipe(
    $I.annotate("DateValueFormat", {
      description: "Rule that prints a calendar date with a datetime format."
    })
  )
) {}

export declare namespace DateValueFormat {
  /**
   * `DateValueFormat` on the wire.
   *
   * @see {@link DateValueFormat} for the schema that checks the `Date` record with `format`
   * @category models
   */
  export interface Encoded {
    readonly type: "Date"
    readonly format: DatetimeFormat.Encoded
  }
}

/**
 * Rule that prints a boolean as one of two fixed texts.
 *
 * @see {@link BooleanValueFormat.Encoded} for the `Boolean` record with `valueIfTrue` and `valueIfFalse`
 * @category models
 */
export class BooleanValueFormat extends S.Opaque<BooleanValueFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Boolean"),
    valueIfTrue: S.String.annotateKey({ description: "Text printed for true." }),
    valueIfFalse: S.String.annotateKey({ description: "Text printed for false." })
  }).pipe(
    $I.annotate("BooleanValueFormat", {
      description: "Rule that prints a boolean as one of two fixed texts."
    })
  )
) {}

export declare namespace BooleanValueFormat {
  /**
   * `BooleanValueFormat` on the wire.
   *
   * @see {@link BooleanValueFormat} for the schema that checks the `Boolean` record with `valueIfTrue` and `valueIfFalse`
   * @category models
   */
  export interface Encoded {
    readonly type: "Boolean"
    readonly valueIfTrue: string
    readonly valueIfFalse: string
  }
}

/**
 * Rule that prints a string holding a platform identifier as the thing it identifies.
 *
 * **Details**
 *
 * The {@link KnownType} specifies the kind of identifier.
 *
 * @see {@link KnownTypeValueFormat.Encoded} for the `KnownType` record with `knownType`
 * @category models
 */
export class KnownTypeValueFormat extends S.Opaque<KnownTypeValueFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("KnownType"),
    knownType: KnownType.annotateKey({ description: "Kind of platform identifier the string holds." })
  }).pipe(
    $I.annotate("KnownTypeValueFormat", {
      description: "Rule that prints a string holding a platform identifier as the thing it identifies."
    })
  )
) {}

export declare namespace KnownTypeValueFormat {
  /**
   * `KnownTypeValueFormat` on the wire.
   *
   * @see {@link KnownTypeValueFormat} for the schema that checks the `KnownType` record with `knownType`
   * @category models
   */
  export interface Encoded {
    readonly type: "KnownType"
    readonly knownType: KnownType.Encoded
  }
}

/**
 * The display-formatting rule of a property: how applications print its value.
 *
 * **Details**
 *
 * A rule prints one value without changing the stored data. Its {@link ValueFormatKind} selects
 * {@link NumberValueFormat}, {@link TimestampValueFormat}, {@link DateValueFormat},
 * {@link BooleanValueFormat} or {@link KnownTypeValueFormat}.
 *
 * **Example** (Decode a formatting rule)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ValueFormat } from "@beep/table-schema/ValueFormat"
 *
 * const rule = await Effect.runPromise(
 *   S.decodeEffect(ValueFormat)({
 *     type: "Number",
 *     format: { type: "Ratio", ratioType: "Percentage", baseFormatOptions: { maximumFractionDigits: 1 } },
 *   })
 * )
 * const summary = ValueFormat.match(rule, {
 *   Number: ({ format }) => `number (${format.type})`,
 *   Timestamp: () => "Timestamp",
 *   Date: () => "Date",
 *   Boolean: ({ valueIfTrue, valueIfFalse }) => `${valueIfTrue} or ${valueIfFalse}`,
 *   KnownType: ({ knownType }) => `identifier of a ${knownType}`,
 * })
 * summary // => "number (Ratio)"
 * ```
 *
 * @see {@link ValueFormat.Encoded} for the input alternatives including `NumberValueFormat.Encoded` and `TimestampValueFormat.Encoded`
 * @category models
 */
export const ValueFormat = ValueFormatKind.mapMembers(() =>
  Tuple.make(NumberValueFormat, TimestampValueFormat, DateValueFormat, BooleanValueFormat, KnownTypeValueFormat)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("ValueFormat", {
    description: "The display-formatting rule of a property: how applications print its value."
  })
)

export type ValueFormat = typeof ValueFormat.Type

export declare namespace ValueFormat {
  /**
   * `ValueFormat` on the wire.
   *
   * @see {@link ValueFormat} for the schema that distinguishes the cases including `NumberValueFormat.Encoded` and `TimestampValueFormat.Encoded`
   * @category models
   */
  export type Encoded =
    | NumberValueFormat.Encoded
    | TimestampValueFormat.Encoded
    | DateValueFormat.Encoded
    | BooleanValueFormat.Encoded
    | KnownTypeValueFormat.Encoded
}
