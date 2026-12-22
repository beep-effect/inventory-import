/**
 * Scalar type descriptors for table properties.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { thunkTrue } from "@beep/utils/thunk"

import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Scalars
// -----------------------------------------------------------------------------

/**
 * Type tag of a true-or-false value.
 *
 * **Details**
 *
 * Tag of a true-or-false value.
 *
 * **Example** (Construct a tag record)
 *
 * ```ts
 * import { BooleanType } from "@beep/table-schema/DataType"
 *
 * const tag = BooleanType.make({})
 * tag.type // => "Boolean"
 * ```
 *
 * @see {@link BooleanType.Encoded} for the `Boolean` type tag
 * @category models
 */
export class BooleanType extends S.Opaque<BooleanType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Boolean") }).pipe(
    $I.annotate("BooleanType", { description: "Type tag of a true-or-false value." })
  )
) {}

export declare namespace BooleanType {
  /**
   * `BooleanType` on the wire.
   *
   * @see {@link BooleanType} for the schema that checks the `Boolean` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Boolean"
  }
}

/**
 * Type tag of a signed 8-bit integer.
 *
 * **Details**
 *
 * Tag of a signed 8-bit integer.
 *
 * @see {@link ByteType.Encoded} for the `Byte` type tag
 * @category models
 */
export class ByteType extends S.Opaque<ByteType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Byte") }).pipe(
    $I.annotate("ByteType", { description: "Type tag of a signed 8-bit integer." })
  )
) {}

export declare namespace ByteType {
  /**
   * `ByteType` on the wire.
   *
   * @see {@link ByteType} for the schema that checks the `Byte` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Byte"
  }
}

/**
 * Type tag of a signed 16-bit integer.
 *
 * **Details**
 *
 * Tag of a signed 16-bit integer.
 *
 * @see {@link ShortType.Encoded} for the `Short` type tag
 * @category models
 */
export class ShortType extends S.Opaque<ShortType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Short") }).pipe(
    $I.annotate("ShortType", { description: "Type tag of a signed 16-bit integer." })
  )
) {}

export declare namespace ShortType {
  /**
   * `ShortType` on the wire.
   *
   * @see {@link ShortType} for the schema that checks the `Short` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Short"
  }
}

/**
 * Type tag of a signed 32-bit integer.
 *
 * **Details**
 *
 * Tag of a signed 32-bit integer.
 *
 * @see {@link IntegerType.Encoded} for the `Integer` type tag
 * @category models
 */
export class IntegerType extends S.Opaque<IntegerType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Integer") }).pipe(
    $I.annotate("IntegerType", { description: "Type tag of a signed 32-bit integer." })
  )
) {}

export declare namespace IntegerType {
  /**
   * `IntegerType` on the wire.
   *
   * @see {@link IntegerType} for the schema that checks the `Integer` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Integer"
  }
}

/**
 * Type tag of a signed 64-bit integer, which travels as a string.
 *
 * **Details**
 *
 * Tag of a signed 64-bit integer, which travels as a string because JSON numbers cannot hold it.
 *
 * @see {@link LongType.Encoded} for the `Long` type tag
 * @category models
 */
export class LongType extends S.Opaque<LongType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Long") }).pipe(
    $I.annotate("LongType", {
      description: "Type tag of a signed 64-bit integer, which travels as a string."
    })
  )
) {}

export declare namespace LongType {
  /**
   * `LongType` on the wire.
   *
   * @see {@link LongType} for the schema that checks the `Long` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Long"
  }
}

/**
 * Type tag of a 32-bit floating point number.
 *
 * **Details**
 *
 * Tag of a 32-bit floating point number.
 *
 * @see {@link FloatType.Encoded} for the `Float` type tag
 * @category models
 */
export class FloatType extends S.Opaque<FloatType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Float") }).pipe(
    $I.annotate("FloatType", { description: "Type tag of a 32-bit floating point number." })
  )
) {}

export declare namespace FloatType {
  /**
   * `FloatType` on the wire.
   *
   * @see {@link FloatType} for the schema that checks the `Float` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Float"
  }
}

/**
 * Type tag of a 64-bit floating point number.
 *
 * **Details**
 *
 * Tag of a 64-bit floating point number.
 *
 * @see {@link DoubleType.Encoded} for the `Double` type tag
 * @category models
 */
export class DoubleType extends S.Opaque<DoubleType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Double") }).pipe(
    $I.annotate("DoubleType", { description: "Type tag of a 64-bit floating point number." })
  )
) {}

export declare namespace DoubleType {
  /**
   * `DoubleType` on the wire.
   *
   * @see {@link DoubleType} for the schema that checks the `Double` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Double"
  }
}

/**
 * Type tag of an arbitrary-precision decimal, optionally bounded by precision and scale.
 *
 * **Details**
 *
 * Tag of an arbitrary-precision decimal, optionally bounded by precision and scale.
 *
 * When both are present, `scale` does not exceed `precision`.
 *
 * @see {@link DecimalType.Encoded} for the `Decimal` record with `precision` and `scale`
 * @category models
 */
export class DecimalType extends S.Opaque<DecimalType, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Decimal"),
    precision: S.OptionFromOptionalKey(S.Int.check(S.isGreaterThanOrEqualTo(1))).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Total number of significant digits, when bounded." })
    ),
    scale: S.OptionFromOptionalKey(S.Int.check(S.isGreaterThanOrEqualTo(0))).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Number of digits after the decimal point, when bounded." })
    )
  }).pipe(
    S.check(
      S.makeFilter(
        ({ precision, scale }) =>
          pipe(
            O.all([precision, scale]),
            O.match({ onNone: thunkTrue, onSome: ([digits, fraction]) => fraction <= digits })
          ),
        {
          title: "Scale within precision",
          description: "When both are stated, the scale does not exceed the precision.",
          expected: "the decimal scale to be at most its precision"
        }
      )
    ),
    $I.annotate("DecimalType", {
      description: "Type tag of an arbitrary-precision decimal, optionally bounded by precision and scale."
    })
  )
) {}

export declare namespace DecimalType {
  /**
   * `DecimalType` on the wire.
   *
   * @see {@link DecimalType} for the schema that checks the `Decimal` record with `precision` and `scale`
   * @category models
   */
  export interface Encoded {
    readonly type: "Decimal"
    readonly precision?: number
    readonly scale?: number
  }
}

/**
 * Type tag of Unicode text.
 *
 * **Details**
 *
 * Tag of Unicode text.
 *
 * @see {@link StringType.Encoded} for the `String` type tag
 * @category models
 */
export class StringType extends S.Opaque<StringType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("String") }).pipe($I.annotate("StringType", { description: "Type tag of Unicode text." }))
) {}

export declare namespace StringType {
  /**
   * `StringType` on the wire.
   *
   * @see {@link StringType} for the schema that checks the `String` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "String"
  }
}

/**
 * Type tag of a calendar date with no time of day and no zone.
 *
 * **Details**
 *
 * Tag of a calendar date with no time of day and no zone.
 *
 * @see {@link DateType.Encoded} for the `Date` type tag
 * @category models
 */
export class DateType extends S.Opaque<DateType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Date") }).pipe(
    $I.annotate("DateType", { description: "Type tag of a calendar date with no time of day and no zone." })
  )
) {}

export declare namespace DateType {
  /**
   * `DateType` on the wire.
   *
   * @see {@link DateType} for the schema that checks the `Date` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Date"
  }
}

/**
 * Type tag of an instant on the UTC timeline.
 *
 * **Details**
 *
 * Tag of an instant on the UTC timeline.
 *
 * @see {@link TimestampType.Encoded} for the `Timestamp` type tag
 * @category models
 */
export class TimestampType extends S.Opaque<TimestampType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Timestamp") }).pipe(
    $I.annotate("TimestampType", { description: "Type tag of an instant on the UTC timeline." })
  )
) {}

export declare namespace TimestampType {
  /**
   * `TimestampType` on the wire.
   *
   * @see {@link TimestampType} for the schema that checks the `Timestamp` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Timestamp"
  }
}
