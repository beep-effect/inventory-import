import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

/** Scalar type descriptors for table properties. */
import { $ScratchpadId } from "@beep/identity/packages"

const $I = $ScratchpadId.create("experiments/data-table/core/DataType/DataType.model")

// -----------------------------------------------------------------------------
// Scalars
// -----------------------------------------------------------------------------

/**
 * Tag of a true-or-false value.
 *
 * **Example** (Construct a tag record)
 *
 * ```ts import.meta.vitest name="Construct a tag record"
 * import { BooleanType } from "./index.ts"
 *
 * const tag = BooleanType.make({})
 * tag.type // => "boolean"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export class BooleanType extends S.Opaque<BooleanType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("boolean") }).pipe(
    $I.annoteSchema("BooleanType", { description: "Type tag of a true-or-false value." })
  )
) {}

/**
 * Companion namespace for {@link BooleanType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace BooleanType {
  /**
   * Encoded form of {@link BooleanType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "boolean"
  }
}

/**
 * Tag of a signed 8-bit integer.
 *
 * @category models
 * @since 0.0.0
 */
export class ByteType extends S.Opaque<ByteType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("byte") }).pipe(
    $I.annoteSchema("ByteType", { description: "Type tag of a signed 8-bit integer." })
  )
) {}

/**
 * Companion namespace for {@link ByteType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ByteType {
  /**
   * Encoded form of {@link ByteType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "byte"
  }
}

/**
 * Tag of a signed 16-bit integer.
 *
 * @category models
 * @since 0.0.0
 */
export class ShortType extends S.Opaque<ShortType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("short") }).pipe(
    $I.annoteSchema("ShortType", { description: "Type tag of a signed 16-bit integer." })
  )
) {}

/**
 * Companion namespace for {@link ShortType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ShortType {
  /**
   * Encoded form of {@link ShortType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "short"
  }
}

/**
 * Tag of a signed 32-bit integer.
 *
 * @category models
 * @since 0.0.0
 */
export class IntegerType extends S.Opaque<IntegerType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("integer") }).pipe(
    $I.annoteSchema("IntegerType", { description: "Type tag of a signed 32-bit integer." })
  )
) {}

/**
 * Companion namespace for {@link IntegerType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace IntegerType {
  /**
   * Encoded form of {@link IntegerType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "integer"
  }
}

/**
 * Tag of a signed 64-bit integer, which travels as a string because JSON numbers cannot hold it.
 *
 * @category models
 * @since 0.0.0
 */
export class LongType extends S.Opaque<LongType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("long") }).pipe(
    $I.annoteSchema("LongType", {
      description: "Type tag of a signed 64-bit integer, which travels as a string."
    })
  )
) {}

/**
 * Companion namespace for {@link LongType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace LongType {
  /**
   * Encoded form of {@link LongType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "long"
  }
}

/**
 * Tag of a 32-bit floating point number.
 *
 * @category models
 * @since 0.0.0
 */
export class FloatType extends S.Opaque<FloatType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("float") }).pipe(
    $I.annoteSchema("FloatType", { description: "Type tag of a 32-bit floating point number." })
  )
) {}

/**
 * Companion namespace for {@link FloatType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace FloatType {
  /**
   * Encoded form of {@link FloatType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "float"
  }
}

/**
 * Tag of a 64-bit floating point number.
 *
 * @category models
 * @since 0.0.0
 */
export class DoubleType extends S.Opaque<DoubleType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("double") }).pipe(
    $I.annoteSchema("DoubleType", { description: "Type tag of a 64-bit floating point number." })
  )
) {}

/**
 * Companion namespace for {@link DoubleType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DoubleType {
  /**
   * Encoded form of {@link DoubleType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "double"
  }
}

/**
 * Tag of an arbitrary-precision decimal, optionally bounded by precision and scale.
 *
 * @invariant When both are present, `scale` does not exceed `precision`.
 * @category models
 * @since 0.0.0
 */
export class DecimalType extends S.Opaque<DecimalType, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("decimal"),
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
            O.match({ onNone: () => true, onSome: ([digits, fraction]) => fraction <= digits })
          ),
        $I.annote("DecimalScaleWithinPrecisionCheck", {
          title: "Scale within precision",
          description: "When both are stated, the scale does not exceed the precision.",
          message: "Expected the decimal scale to be at most its precision"
        })
      )
    ),
    $I.annoteSchema("DecimalType", {
      description: "Type tag of an arbitrary-precision decimal, optionally bounded by precision and scale."
    })
  )
) {}

/**
 * Companion namespace for {@link DecimalType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DecimalType {
  /**
   * Encoded form of {@link DecimalType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "decimal"
    readonly precision?: number
    readonly scale?: number
  }
}

/**
 * Tag of Unicode text.
 *
 * @category models
 * @since 0.0.0
 */
export class StringType extends S.Opaque<StringType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("string") }).pipe($I.annoteSchema("StringType", { description: "Type tag of Unicode text." }))
) {}

/**
 * Companion namespace for {@link StringType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StringType {
  /**
   * Encoded form of {@link StringType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "string"
  }
}

/**
 * Tag of a calendar date with no time of day and no zone.
 *
 * @category models
 * @since 0.0.0
 */
export class DateType extends S.Opaque<DateType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("date") }).pipe(
    $I.annoteSchema("DateType", { description: "Type tag of a calendar date with no time of day and no zone." })
  )
) {}

/**
 * Companion namespace for {@link DateType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace DateType {
  /**
   * Encoded form of {@link DateType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "date"
  }
}

/**
 * Tag of an instant on the UTC timeline.
 *
 * @category models
 * @since 0.0.0
 */
export class TimestampType extends S.Opaque<TimestampType, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("timestamp") }).pipe(
    $I.annoteSchema("TimestampType", { description: "Type tag of an instant on the UTC timeline." })
  )
) {}

/**
 * Companion namespace for {@link TimestampType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace TimestampType {
  /**
   * Encoded form of {@link TimestampType}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "timestamp"
  }
}
