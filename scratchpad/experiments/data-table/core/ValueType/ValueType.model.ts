/**
 * Value types: named, versioned, reusable constrained base types that properties reference by API name.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as A from "@beep/utils/Array"
import * as O from "@beep/utils/Option"
import * as R from "@beep/utils/Record"

import { $I } from "../../internal/identity.ts"
import {
  BooleanType,
  ByteType,
  DateType,
  DoubleType,
  FloatType,
  IntegerType,
  LongType,
  ShortType,
  StringType,
  TimestampType
} from "../DataType/DataType.model.ts"
import { ValueTypeKind } from "../DataType/DataType.values.ts"
import { PropertyApiName, ValueTypeApiName } from "../Identifier/Identifier.model.ts"
import { ScalarValue } from "../Value/Value.model.ts"
import { RecursiveArraySizeHint } from "../internal/RecursionHint.ts"

type RecursiveValueTypeFieldType =
  | BooleanType
  | ByteType
  | ShortType
  | IntegerType
  | LongType
  | FloatType
  | DoubleType
  | ValueTypeDecimal
  | StringType
  | DateType
  | TimestampType
  | ValueTypeArray
  | ValueTypeStruct

type RecursiveValueTypeConstraint =
  | StructConstraint
  | RegexConstraint
  | ArrayConstraint
  | LengthConstraint
  | ValueRangeConstraint
  | EnumConstraint

const suspendedFieldType = S.suspend(
  (): S.Codec<RecursiveValueTypeFieldType, ValueTypeFieldType.Encoded> => ValueTypeFieldType
)

const suspendedConstraint = S.suspend(
  (): S.Codec<RecursiveValueTypeConstraint, ValueTypeConstraint.Encoded> => ValueTypeConstraint
)

// -----------------------------------------------------------------------------
// Names and versions
// -----------------------------------------------------------------------------

/**
 * Name of a field inside a struct base type.
 *
 * **Example** (Brand a struct field name)
 *
 * ```ts import.meta.vitest name="Brand a struct field name"
 * import * as S from "effect/Schema"
 * import { StructFieldName } from "./index.ts"
 *
 * const isFieldName = S.is(StructFieldName)
 * const verdicts = [isFieldName("street"), isFieldName("")]
 * verdicts // => [true, false]
 * ```
 *
 * @category identifiers
 * @since 0.0.0
 */
export const StructFieldName = S.NonEmptyString.pipe(
  S.brand("StructFieldName"),
  $I.annotate("StructFieldName", {
    description: "Name of a field inside a struct base type, as the platform's dataset layer spells it."
  })
)

/**
 * Runtime type of {@link StructFieldName}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type StructFieldName = typeof StructFieldName.Type

/**
 * Companion namespace for {@link StructFieldName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StructFieldName {
  /**
   * Encoded form of {@link StructFieldName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = string
}

/**
 * Version label of a value type.
 *
 * **Details**
 *
 * Authoring tools write a semantic version here, but the wire only promises a
 * string, so the codec asks for nothing more than a non-empty label.
 *
 * **Example** (Brand a value type version)
 *
 * ```ts import.meta.vitest name="Brand a value type version"
 * import * as S from "effect/Schema"
 * import { ValueTypeVersion } from "./index.ts"
 *
 * const isVersion = S.is(ValueTypeVersion)
 * const verdicts = [isVersion("1.0.0"), isVersion("draft"), isVersion("")]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category identifiers
 * @since 0.0.0
 */
export const ValueTypeVersion = S.NonEmptyString.pipe(
  S.brand("ValueTypeVersion"),
  $I.annotate("ValueTypeVersion", {
    description: "Version label of a value type; a semantic version by authoring convention only."
  })
)

/**
 * Runtime type of {@link ValueTypeVersion}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type ValueTypeVersion = typeof ValueTypeVersion.Type

/**
 * Companion namespace for {@link ValueTypeVersion}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeVersion {
  /**
   * Encoded form of {@link ValueTypeVersion}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = string
}

/**
 * Base type of an arbitrary-precision decimal.
 *
 * **Details**
 *
 * The property universe's decimal tag carries an optional precision and scale.
 * This one declares neither, so it is its own record instead of a reuse of the
 * shared tag: a value built here can never encode keys the wire does not have.
 *
 * @category models
 * @since 0.0.0
 */
export class ValueTypeDecimal extends S.Opaque<ValueTypeDecimal, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Decimal") }).pipe(
    $I.annotate("ValueTypeDecimal", {
      description: "Base type of an arbitrary-precision decimal, with no precision or scale of its own."
    })
  )
) {}

/**
 * Companion namespace for {@link ValueTypeDecimal}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeDecimal {
  /**
   * Encoded form of {@link ValueTypeDecimal}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Decimal"
  }
}

/**
 * Base type of a homogeneous list.
 *
 * @category models
 * @since 0.0.0
 */
export class ValueTypeArray extends S.Opaque<ValueTypeArray, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Array"),
    elementType: S.OptionFromOptionalKey(suspendedFieldType).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Base type of every element, when the platform states it." })
    )
  }).pipe($I.annotate("ValueTypeArray", { description: "Base type of a homogeneous list." }))
) {}

/**
 * Companion namespace for {@link ValueTypeArray}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeArray {
  /**
   * Encoded form of {@link ValueTypeArray}, declared explicitly because the type is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Array"
    readonly subType?: ValueTypeFieldType.Encoded
  }
}

/**
 * One field of a struct base type: a name and the base type of its value.
 *
 * @category models
 * @since 0.0.0
 */
export class ValueTypeStructField extends S.Opaque<ValueTypeStructField, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.OptionFromOptionalKey(StructFieldName).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Name of the field within its struct, when the platform states it." })
    ),
    fieldType: S.OptionFromOptionalKey(suspendedFieldType).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Base type of the field's value, when the platform states it." })
    )
  }).pipe(
    $I.annotate("ValueTypeStructField", {
      description: "One field of a struct base type: a name and the base type of its value."
    })
  )
) {}

/**
 * Companion namespace for {@link ValueTypeStructField}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeStructField {
  /**
   * Encoded form of {@link ValueTypeStructField}, declared explicitly because the type is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly name?: string
    readonly fieldType?: ValueTypeFieldType.Encoded
  }
}

/**
 * Base type of a record with named, individually typed fields.
 *
 * @category models
 * @since 0.0.0
 */
export class ValueTypeStruct extends S.Opaque<ValueTypeStruct, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Struct"),
    fields: S.Array(ValueTypeStructField)
      .check(RecursiveArraySizeHint)
      .annotateKey({ description: "Fields of the struct, in declaration order." })
  }).pipe(
    $I.annotate("ValueTypeStruct", {
      description: "Base type of a record with named, individually typed fields."
    })
  )
) {}

/**
 * Companion namespace for {@link ValueTypeStruct}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeStruct {
  /**
   * Encoded form of {@link ValueTypeStruct}, declared explicitly because the type is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Struct"
    readonly fields: ReadonlyArray<ValueTypeStructField.Encoded>
  }
}

/**
 * The base type a value type constrains: 12 scalars, 5 composites that nest freely and a reference.
 *
 * **Details**
 *
 * Eleven scalar tags are the kernel's shared records. The decimal, the five
 * composites and the reference are declared here because their payloads
 * belong to this universe alone. Every child type is optional on the wire, so
 * every child is an `Option` here.
 *
 * **Example** (Tell composite base types from scalar ones)
 *
 * ```ts import.meta.vitest name="Tell composite base types from scalar ones"
 * import * as O from "effect/Option"
 * import { StringType } from "../DataType/index.ts"
 * import { ValueTypeArray, ValueTypeFieldType } from "./index.ts"
 *
 * const isComposite = ValueTypeFieldType.isAnyOf(["Array", "Struct"])
 * const tags = ValueTypeArray.make({ elementType: O.some(StringType.make({})) })
 * const verdicts = [isComposite(tags), isComposite(StringType.make({})), ValueTypeFieldType.guards.Array(tags)]
 * verdicts // => [true, false, true]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const ValueTypeFieldType = ValueTypeKind.mapMembers(() =>
  Tuple.make(
    BooleanType,
    ByteType,
    ShortType,
    IntegerType,
    LongType,
    FloatType,
    DoubleType,
    ValueTypeDecimal,
    StringType,
    DateType,
    TimestampType,
    ValueTypeArray,
    ValueTypeStruct
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("ValueTypeFieldType", {
    description: "The base type a value type constrains: scalars, composites that nest freely and a reference."
  })
)

/**
 * Runtime type of {@link ValueTypeFieldType}.
 *
 * @category models
 * @since 0.0.0
 */
export type ValueTypeFieldType = typeof ValueTypeFieldType.Type

/**
 * Companion namespace for {@link ValueTypeFieldType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeFieldType {
  /**
   * Encoded form of {@link ValueTypeFieldType}, declared explicitly because the union is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded =
    | BooleanType.Encoded
    | ByteType.Encoded
    | ShortType.Encoded
    | IntegerType.Encoded
    | LongType.Encoded
    | FloatType.Encoded
    | DoubleType.Encoded
    | ValueTypeDecimal.Encoded
    | StringType.Encoded
    | DateType.Encoded
    | TimestampType.Encoded
    | ValueTypeArray.Encoded
    | ValueTypeStruct.Encoded
}

// -----------------------------------------------------------------------------
// Constraints
// -----------------------------------------------------------------------------

/**
 * The kinds of rule a value type can place on its base type.
 *
 * **Example** (List the constraint kinds in wire order)
 *
 * ```ts import.meta.vitest name="List the constraint kinds in wire order"
 * import { ValueTypeConstraintKind } from "./index.ts"
 *
 * const kinds = ValueTypeConstraintKind.literals
 * kinds // => ["Struct", "Regex", "Array", "Length", "Range", "Enum"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const ValueTypeConstraintKind = LiteralKit(["Struct", "Regex", "Array", "Length", "Range", "Enum"]).pipe(
  $I.annotate("ValueTypeConstraintKind", {
    description: "The kinds of rule a value type can place on its base type."
  })
)

/**
 * Runtime type of {@link ValueTypeConstraintKind}.
 *
 * @category models
 * @since 0.0.0
 */
export type ValueTypeConstraintKind = typeof ValueTypeConstraintKind.Type

/**
 * Companion namespace for {@link ValueTypeConstraintKind}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeConstraintKind {
  /**
   * Encoded form of {@link ValueTypeConstraintKind}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = "Struct" | "Regex" | "Array" | "Length" | "Range" | "Enum"
}

/**
 * Requires each named field of a struct to conform to a value type of its own.
 *
 * **Details**
 *
 * The wire brands the keys as property API names even though they name the
 * fields of the struct being constrained; the brand is kept as the wire has it.
 *
 * @category models
 * @since 0.0.0
 */
export class StructConstraint extends S.Opaque<StructConstraint, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Struct"),
    properties: S.Record(PropertyApiName, ValueTypeApiName).annotateKey({
      description: "Value type each named field must conform to."
    })
  }).pipe(
    $I.annotate("StructConstraint", {
      description: "Requires each named field of a struct to conform to a value type of its own."
    })
  )
) {}

/**
 * Companion namespace for {@link StructConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StructConstraint {
  /**
   * Encoded form of {@link StructConstraint}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Struct"
    readonly properties: R.ReadonlyRecord<PropertyApiName.Encoded, ValueTypeApiName.Encoded>
  }
}

/**
 * Requires text to match a regular expression, wholly or in part.
 *
 * @category models
 * @since 0.0.0
 */
export class RegexConstraint extends S.Opaque<RegexConstraint, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Regex"),
    pattern: S.String.annotateKey({ description: "Regular expression the text is tested against." }),
    partialMatch: S.Boolean.annotateKey({
      description: "Whether a match anywhere in the text is enough; otherwise the whole text must match."
    })
  }).pipe(
    $I.annotate("RegexConstraint", {
      description: "Requires text to match a regular expression, wholly or in part."
    })
  )
) {}

/**
 * Companion namespace for {@link RegexConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace RegexConstraint {
  /**
   * Encoded form of {@link RegexConstraint}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Regex"
    readonly pattern: string
    readonly partialMatch: boolean
  }
}

/**
 * Bounds how many elements a list holds, whether they repeat, and what each element must satisfy.
 *
 * @category models
 * @since 0.0.0
 */
export class ArrayConstraint extends S.Opaque<ArrayConstraint, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Array"),
    minimumSize: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Fewest elements the list may hold, inclusive." })
    ),
    maximumSize: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Most elements the list may hold, inclusive." })
    ),
    uniqueValues: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether no two elements may be equal." })
    ),
    valueConstraint: S.OptionFromOptionalKey(suspendedConstraint).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Rule every element must satisfy." })
    )
  }).pipe(
    $I.annotate("ArrayConstraint", {
      description: "Bounds how many elements a list holds, whether they repeat, and what each must satisfy."
    })
  )
) {}

/**
 * Companion namespace for {@link ArrayConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ArrayConstraint {
  /**
   * Encoded form of {@link ArrayConstraint}, declared explicitly because the constraint is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Array"
    readonly minimumSize?: number
    readonly maximumSize?: number
    readonly uniqueValues: boolean
    readonly valueConstraint?: ValueTypeConstraint.Encoded
  }
}

/**
 * Bounds the length of a value, both ends inclusive.
 *
 * **Example** (Bound a length from one side or both)
 *
 * ```ts import.meta.vitest name="Bound a length from one side or both"
 * import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
 * import * as S from "effect/Schema"
 * import { LengthConstraint } from "./index.ts"
 *
 * const encode = S.encodeEffect(LengthConstraint)
 * const wire = await Effect.runPromise(
 *   Effect.all([encode(LengthConstraint.atLeast(1)), encode(LengthConstraint.exactly(2))])
 * )
 * wire // => [{ type: "Length", minimumLength: 1 }, { type: "Length", minimumLength: 2, maximumLength: 2 }]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export class LengthConstraint extends S.Opaque<LengthConstraint, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Length"),
    minimumLength: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Shortest length a value may have, inclusive." })
    ),
    maximumLength: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Longest length a value may have, inclusive." })
    )
  }).pipe($I.annotate("LengthConstraint", { description: "Bounds the length of a value, both ends inclusive." }))
) {
  /**
   * A length of `minimum` or more.
   *
   * @throws When `minimum` is negative or not a whole number.
   * @category constructors
   * @since 0.0.0
   */
  static atLeast(minimum: number): LengthConstraint {
    return LengthConstraint.make({ minimumLength: O.some(minimum) })
  }

  /**
   * A length of `maximum` or less.
   *
   * @throws When `maximum` is negative or not a whole number.
   * @category constructors
   * @since 0.0.0
   */
  static atMost(maximum: number): LengthConstraint {
    return LengthConstraint.make({ maximumLength: O.some(maximum) })
  }

  /**
   * A length from `minimum` to `maximum`, both inclusive.
   *
   * @throws When either bound is negative or not a whole number.
   * @category constructors
   * @since 0.0.0
   */
  static readonly between: {
    (maximum: number): (minimum: number) => LengthConstraint
    (minimum: number, maximum: number): LengthConstraint
  } = dual(2, (minimum: number, maximum: number): LengthConstraint =>
    LengthConstraint.make({ minimumLength: O.some(minimum), maximumLength: O.some(maximum) })
  )

  /**
   * A length of exactly `length`.
   *
   * @throws When `length` is negative or not a whole number.
   * @category constructors
   * @since 0.0.0
   */
  static exactly(length: number): LengthConstraint {
    return LengthConstraint.between(length, length)
  }
}

/**
 * Companion namespace for {@link LengthConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace LengthConstraint {
  /**
   * Encoded form of {@link LengthConstraint}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Length"
    readonly minimumLength?: number
    readonly maximumLength?: number
  }
}

/**
 * Bounds a value from below, from above or both, each end inclusive.
 *
 * **Details**
 *
 * The wire types the bounds as `any`. They are scalars of the value type's
 * base type, held here as the wire scalar that carries them (text, number or
 * boolean): a bound on a 64-bit integer, a decimal, a date or an instant is the
 * text it travels as. The wire calls this record `RangesConstraint`, although
 * it holds one range.
 *
 * **Example** (Bound a value from one side or both)
 *
 * ```ts import.meta.vitest name="Bound a value from one side or both"
 * import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
 * import * as S from "effect/Schema"
 * import { ValueRangeConstraint } from "./index.ts"
 *
 * const encode = S.encodeEffect(ValueRangeConstraint)
 * const wire = await Effect.runPromise(
 *   Effect.all([encode(ValueRangeConstraint.atLeast(0)), encode(ValueRangeConstraint.between("2020", "2029"))])
 * )
 * wire // => [{ type: "Range", minimumValue: 0 }, { type: "Range", minimumValue: "2020", maximumValue: "2029" }]
 * ```
 *
 * @invariant At least one of the two bounds is present.
 * @category models
 * @since 0.0.0
 */
export class ValueRangeConstraint extends S.Opaque<ValueRangeConstraint, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Range"),
    minimumValue: S.OptionFromOptionalKey(ScalarValue).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Smallest value allowed, inclusive." })
    ),
    maximumValue: S.OptionFromOptionalKey(ScalarValue).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Largest value allowed, inclusive." })
    )
  })
    .check(
      S.makeFilter(({ minimumValue, maximumValue }) => O.isSome(minimumValue) || O.isSome(maximumValue), {
        title: "Value Range Bound",
        description: "A range that states a smallest value, a largest value or both.",
        expected: "a range with at least one bound"
      })
    )
    .pipe(
      $I.annotate("ValueRangeConstraint", {
        description: "Bounds a value from below, from above or both, each end inclusive."
      })
    )
) {
  /**
   * Values of `minimum` or more.
   *
   * @category constructors
   * @since 0.0.0
   */
  static atLeast(minimum: ScalarValue): ValueRangeConstraint {
    return ValueRangeConstraint.make({ minimumValue: O.some(minimum) })
  }

  /**
   * Values of `maximum` or less.
   *
   * @category constructors
   * @since 0.0.0
   */
  static atMost(maximum: ScalarValue): ValueRangeConstraint {
    return ValueRangeConstraint.make({ maximumValue: O.some(maximum) })
  }

  /**
   * Values from `minimum` to `maximum`, both inclusive.
   *
   * @category constructors
   * @since 0.0.0
   */
  static readonly between: {
    (maximum: ScalarValue): (minimum: ScalarValue) => ValueRangeConstraint
    (minimum: ScalarValue, maximum: ScalarValue): ValueRangeConstraint
  } = dual(2, (minimum: ScalarValue, maximum: ScalarValue): ValueRangeConstraint =>
    ValueRangeConstraint.make({ minimumValue: O.some(minimum), maximumValue: O.some(maximum) })
  )
}

/**
 * Companion namespace for {@link ValueRangeConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueRangeConstraint {
  /**
   * Encoded form of {@link ValueRangeConstraint}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Range"
    readonly minimumValue?: ScalarValue.Encoded
    readonly maximumValue?: ScalarValue.Encoded
  }
}

/**
 * Requires a value to be one of a fixed list of options.
 *
 * **Details**
 *
 * The wire allows a `null` entry, which means that having no value is itself
 * an allowed option. Here that entry is `None`, so the scalar options stay
 * free of a null case.
 *
 * @category models
 * @since 0.0.0
 */
export class EnumConstraint extends S.Opaque<EnumConstraint, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Enum"),
    options: ScalarValue.pipe(
      S.OptionFromNullOr,
      S.Array,
      S.annotateKey({ description: "Allowed values; an absent entry means that having no value is allowed." })
    )
  }).pipe($I.annotate("EnumConstraint", { description: "Requires a value to be one of a fixed list of options." }))
) {}

/**
 * Companion namespace for {@link EnumConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace EnumConstraint {
  /**
   * Encoded form of {@link EnumConstraint}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Enum"
    readonly options: ReadonlyArray<ScalarValue.Encoded | null>
  }
}

/**
 * A rule a value type places on values of its base type.
 *
 * @category models
 * @since 0.0.0
 */
export const ValueTypeConstraint = ValueTypeConstraintKind.mapMembers(() =>
  Tuple.make(StructConstraint, RegexConstraint, ArrayConstraint, LengthConstraint, ValueRangeConstraint, EnumConstraint)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("ValueTypeConstraint", {
    description: "A rule a value type places on values of its base type."
  })
)

/**
 * Runtime type of {@link ValueTypeConstraint}.
 *
 * @category models
 * @since 0.0.0
 */
export type ValueTypeConstraint = typeof ValueTypeConstraint.Type

/**
 * Companion namespace for {@link ValueTypeConstraint}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeConstraint {
  /**
   * Encoded form of {@link ValueTypeConstraint}, declared explicitly because the union is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded =
    | StructConstraint.Encoded
    | RegexConstraint.Encoded
    | ArrayConstraint.Encoded
    | LengthConstraint.Encoded
    | ValueRangeConstraint.Encoded
    | EnumConstraint.Encoded
}

// -----------------------------------------------------------------------------
// The value type record
// -----------------------------------------------------------------------------

/**
 * A value type as the ontology exposes it: a named, versioned base type together with its constraints.
 *
 * **Details**
 *
 * A property opts in by naming the value type (`valueTypeApiName`); the
 * ontology metadata then lists this record under the same API name. Every
 * constraint applies at once: a value conforms when it satisfies all of them.
 *
 * **Example** (Declare a constrained text type)
 *
 * ```ts import.meta.vitest name="Declare a constrained text type"
 * import * as O from "effect/Option"
 * import { StringType } from "../DataType/index.ts"
 * import {
 *   LengthConstraint,
 *   OntologyValueType,
 *   RegexConstraint,
 *   ValueTypeVersion,
 * } from "./index.ts"
 *
 * const emailAddress = OntologyValueType.make({
 *   apiName: ValueTypeApiName.make("emailAddress"),
 *   displayName: "Email address",
 *   fieldType: StringType.make({}),
 *   version: ValueTypeVersion.make("1.0.0"),
 *   constraints: [LengthConstraint.atMost(254), RegexConstraint.make({ pattern: "^.+@.+$", partialMatch: false })],
 * })
 * const summary = [emailAddress.fieldType.type, emailAddress.constraints.length, O.isNone(emailAddress.status)]
 * summary // => ["String", 2, true]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export class OntologyValueType extends S.Opaque<OntologyValueType, { readonly brand: unique symbol }>()(
  S.Struct({
    apiName: ValueTypeApiName.annotateKey({ description: "Name under which properties reference the value type." }),
    displayName: S.String.annotateKey({ description: "Human-readable name." }),
    description: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "What values of this type mean." })
    ),
    fieldType: ValueTypeFieldType.annotateKey({ description: "Base type the constraints narrow." }),
    version: ValueTypeVersion.annotateKey({ description: "Version of this definition of the value type." }),
    constraints: S.Array(ValueTypeConstraint).pipe(
      S.withConstructorDefault(Effect.succeed(A.empty<ValueTypeConstraint>())),
      S.annotateKey({ description: "Rules a value must satisfy, all at once, to conform." })
    )
  }).pipe(
    $I.annotate("OntologyValueType", {
      description: "A value type as the ontology exposes it: a named, versioned base type with its constraints."
    })
  )
) {}

/**
 * Companion namespace for {@link OntologyValueType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OntologyValueType {
  /**
   * Encoded form of {@link OntologyValueType}.
   * `constraints` is always present (its default applies only when constructing).
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly apiName: ValueTypeApiName.Encoded
    readonly displayName: string
    readonly description?: string
    readonly fieldType: ValueTypeFieldType.Encoded
    readonly version: ValueTypeVersion.Encoded
    readonly constraints: ReadonlyArray<ValueTypeConstraint.Encoded>
  }
}
