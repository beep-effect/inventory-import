/**
 * The scalar value codec for each leaf type, what each tag decodes to, and a guard per tag.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { PropertyTypeKind } from "../DataType/DataType.values.ts"
import { SharedValueKind } from "../DataType/DataType.values.ts"
import {
  BooleanValue,
  ByteValue,
  DateValue,
  DecimalValue,
  DoubleValue,
  FloatValue,
  IntegerValue,
  LongValue,
  ShortValue,
  StringValue,
  TimestampValue
} from "./Value.model.ts"

/**
 * The codec of one value of each shared tag: wire JSON on the encoded side, domain value on the type side.
 *
 * **Example** (Read a row and keep its type)
 *
 * ```ts import.meta.vitest name="Read a row and keep its type"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { sharedCodec } from "./index.ts"
 *
 * const badge = await Effect.runPromise(S.decodeEffect(sharedCodec.Long)("9007199254740993"))
 * const wire = await Effect.runPromise(S.encodeEffect(sharedCodec.Long)(badge + BigInt(1)))
 * wire // => "9007199254740994"
 * ```
 *
 * @category projections
 * @since 0.0.0
 */
export const sharedCodec = Struct.pick(
  {
    Boolean: BooleanValue,
    Byte: ByteValue,
    Short: ShortValue,
    Integer: IntegerValue,
    Long: LongValue,
    Float: FloatValue,
    Double: DoubleValue,
    // crispen: precision and scale are not yet enforced on values; BigDecimal carries its own scale,
    // so a scale check can be added here once the platform's rounding rule is pinned down.
    Decimal: DecimalValue,
    String: StringValue,
    Date: DateValue,
    Timestamp: TimestampValue
  },
  SharedValueKind.literals
)

/**
 * What a value of each tag is after decoding: the decoded side of the tag's own codec for a scalar, a read-only
 * array for `Array`, and a record of named fields for `Struct`.
 *
 * @category type-level
 * @since 0.0.0
 */
export type DecodedValue = {
  readonly [T in PropertyTypeKind]: T extends SharedValueKind
    ? (typeof sharedCodec)[T]["Type"]
    : T extends "Array"
      ? ReadonlyArray<unknown>
      : { readonly [field: string]: unknown }
}

/**
 * What a named value type may rest on: {@link DecodedValue}, except that a struct may be any object, because an
 * `S.Opaque` class has no index signature.
 *
 * @category type-level
 * @since 0.0.0
 */
export type AdmittedValue = Omit<DecodedValue, "Struct"> & { readonly Struct: object }

const isFields = (input: unknown): input is { readonly [field: string]: unknown } =>
  P.isReadonlyObject(input) &&
  !A.isArray(input) &&
  !BigDecimal.isBigDecimal(input) &&
  !DateTime.isDateTime(input) &&
  !O.isOption(input)

/**
 * A guard per tag, held to {@link DecodedValue} by its mapped type: each scalar is its own codec's decoded-side
 * check (`S.is`), an array is any read-only array, and a struct is a plain record of fields.
 *
 * **Example** (Hold a value to its tag)
 *
 * ```ts import.meta.vitest name="Hold a value to its tag"
 * import { isValue } from "./index.ts"
 *
 * const verdicts = [isValue.Integer(2 ** 40), isValue.Integer(1.5), isValue.Date("SHH-9574"), isValue.Struct([])]
 * verdicts // => [true, false, false, false]
 * ```
 *
 * @category guards
 * @since 0.0.0
 */
export const isValue: { readonly [T in PropertyTypeKind]: P.Refinement<unknown, DecodedValue[T]> } = {
  Boolean: S.is(sharedCodec.Boolean),
  Byte: S.is(sharedCodec.Byte),
  Short: S.is(sharedCodec.Short),
  Integer: S.is(sharedCodec.Integer),
  Long: S.is(sharedCodec.Long),
  Float: S.is(sharedCodec.Float),
  Double: S.is(sharedCodec.Double),
  Decimal: S.is(sharedCodec.Decimal),
  String: S.is(sharedCodec.String),
  Date: S.is(sharedCodec.Date),
  Timestamp: S.is(sharedCodec.Timestamp),
  Array: A.isArray,
  Struct: isFields
}
