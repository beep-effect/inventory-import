/**
 * Value types: named, versioned, reusable constrained base types that properties reference by API name.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as A from "@beep/utils/Array"
import * as O from "@beep/utils/Option"
import * as R from "@beep/utils/Record"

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
} from "./DataType.ts"
import { ValueTypeKind } from "./DataTypeValues.ts"
import { PropertyApiName, ValueTypeApiName } from "./Identifier.ts"
import { RecursiveArraySizeHint } from "./RecursionHint.ts"
import { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

const suspendedFieldType = S.suspend(
  (): S.Codec<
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
    | ValueTypeStruct,
    ValueTypeFieldType.Encoded
  > => ValueTypeFieldType
)

const suspendedConstraint = S.suspend(
  (): S.Codec<
    StructConstraint | RegexConstraint | ArrayConstraint | LengthConstraint | ValueRangeConstraint | EnumConstraint,
    ValueTypeConstraint.Encoded
  > => ValueTypeConstraint
)

// -----------------------------------------------------------------------------
// Names and versions
// -----------------------------------------------------------------------------

/**
 * Name of a field inside a struct base type, as the platform's dataset layer spells it.
 *
 * **Details**
 *
 * Name of a field inside a struct base type.
 *
 * **Example** (Brand a struct field name)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { StructFieldName } from "@beep/table-schema/ValueType"
 *
 * const isFieldName = S.is(StructFieldName)
 * const verdicts = [isFieldName("street"), isFieldName("")]
 * verdicts // => [true, false]
 * ```
 *
 * @see {@link StructFieldName.Encoded} for the struct field name supplied as a string
 * @category models
 */
export const StructFieldName = S.NonEmptyString.pipe(
  S.brand("StructFieldName"),
  $I.annotate("StructFieldName", {
    description: "Name of a field inside a struct base type, as the platform's dataset layer spells it."
  })
)

export type StructFieldName = typeof StructFieldName.Type

export declare namespace StructFieldName {
  /**
   * `StructFieldName` on the wire.
   *
   * @see {@link StructFieldName} for the schema that checks the struct field name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Version label of a value type; a semantic version by authoring convention only.
 *
 * **Details**
 *
 * Version label of a value type.
 *
 * Authoring tools write a semantic version here, but the wire only promises a
 * string, so the codec asks for nothing more than a non-empty label.
 *
 * **Example** (Brand a value type version)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ValueTypeVersion } from "@beep/table-schema/ValueType"
 *
 * const isVersion = S.is(ValueTypeVersion)
 * const verdicts = [isVersion("1.0.0"), isVersion("draft"), isVersion("")]
 * verdicts // => [true, true, false]
 * ```
 *
 * @see {@link ValueTypeVersion.Encoded} for the value type version supplied as a string
 * @category models
 */
export const ValueTypeVersion = S.NonEmptyString.pipe(
  S.brand("ValueTypeVersion"),
  $I.annotate("ValueTypeVersion", {
    description: "Version label of a value type; a semantic version by authoring convention only."
  })
)

export type ValueTypeVersion = typeof ValueTypeVersion.Type

export declare namespace ValueTypeVersion {
  /**
   * `ValueTypeVersion` on the wire.
   *
   * @see {@link ValueTypeVersion} for the schema that checks the value type version supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Base type of an arbitrary-precision decimal, with no precision or scale of its own.
 *
 * **Details**
 *
 * Base type of an arbitrary-precision decimal.
 *
 * The property universe's decimal tag carries an optional precision and scale.
 * This one declares neither, so it is its own record instead of a reuse of the
 * shared tag: a value built here can never encode keys the wire does not have.
 *
 * @see {@link ValueTypeDecimal.Encoded} for the `Decimal` type tag
 * @category models
 */
export class ValueTypeDecimal extends S.Opaque<ValueTypeDecimal, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Decimal") }).pipe(
    $I.annotate("ValueTypeDecimal", {
      description: "Base type of an arbitrary-precision decimal, with no precision or scale of its own."
    })
  )
) {}

export declare namespace ValueTypeDecimal {
  /**
   * `ValueTypeDecimal` on the wire.
   *
   * @see {@link ValueTypeDecimal} for the schema that checks the `Decimal` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "Decimal"
  }
}

/**
 * Base type of a homogeneous list.
 *
 * **Details**
 *
 * Every element has the same {@link ValueTypeFieldType}.
 *
 * @see {@link ValueTypeArray.Encoded} for the `Array` record with `elementType`
 * @category models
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

export declare namespace ValueTypeArray {
  /**
   * `ValueTypeArray` on the wire.
   *
   * @see {@link ValueTypeArray} for the schema that checks the `Array` record with `elementType`
   * @category models
   */
  export interface Encoded {
    readonly type: "Array"
    readonly elementType?: ValueTypeFieldType.Encoded
  }
}

/**
 * One field of a struct base type: a name and the base type of its value.
 *
 * **Details**
 *
 * Both the {@link StructFieldName} and the {@link ValueTypeFieldType} can be omitted.
 *
 * @see {@link ValueTypeStructField.Encoded} for the `name` and `fieldType` fields
 * @category models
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

export declare namespace ValueTypeStructField {
  /**
   * `ValueTypeStructField` on the wire.
   *
   * @see {@link ValueTypeStructField} for the schema that checks the `name` and `fieldType` fields
   * @category models
   */
  export interface Encoded {
    readonly name?: string
    readonly fieldType?: ValueTypeFieldType.Encoded
  }
}

/**
 * Base type of a record with named, individually typed fields.
 *
 * **Details**
 *
 * The `fields` array preserves the declaration order of the {@link ValueTypeStructField} entries.
 *
 * @see {@link ValueTypeStruct.Encoded} for the `Struct` record with `fields`
 * @category models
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

export declare namespace ValueTypeStruct {
  /**
   * `ValueTypeStruct` on the wire.
   *
   * @see {@link ValueTypeStruct} for the schema that checks the `Struct` record with `fields`
   * @category models
   */
  export interface Encoded {
    readonly type: "Struct"
    readonly fields: ReadonlyArray<ValueTypeStructField.Encoded>
  }
}

/**
 * The scalar, array or struct that a value type constrains.
 *
 * **Details**
 *
 * {@link ValueTypeKind} lists the thirteen `type` tags. Ten scalar cases use the kernel's shared records.
 * {@link ValueTypeDecimal} supplies the eleventh scalar. The two composite cases can nest recursively.
 * A {@link ValueTypeArray} may omit its element type, and each {@link ValueTypeStructField} of a {@link ValueTypeStruct}
 * may omit its field type. Both optional types decode to `Option` values.
 *
 * **Example** (Tell composite base types from scalar ones)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StringType } from "@beep/table-schema/DataType"
 * import { ValueTypeArray, ValueTypeFieldType } from "@beep/table-schema/ValueType"
 *
 * const isComposite = ValueTypeFieldType.isAnyOf(["Array", "Struct"])
 * const tags = ValueTypeArray.make({ elementType: O.some(StringType.make({})) })
 * const verdicts = [isComposite(tags), isComposite(StringType.make({})), ValueTypeFieldType.guards.Array(tags)]
 * verdicts // => [true, false, true]
 * ```
 *
 * @see {@link ValueTypeFieldType.Encoded} for the input alternatives including `BooleanType.Encoded` and `ByteType.Encoded`
 * @category models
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
    description: "The scalar, array or struct that a value type constrains."
  })
)

export type ValueTypeFieldType = typeof ValueTypeFieldType.Type

export declare namespace ValueTypeFieldType {
  /**
   * `ValueTypeFieldType` on the wire.
   *
   * @see {@link ValueTypeFieldType} for the schema that distinguishes the cases including `BooleanType.Encoded` and `ByteType.Encoded`
   * @category models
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
 * **Details**
 *
 * Each kind tags one member of {@link ValueTypeConstraint}.
 *
 * **Example** (List the constraint kinds in wire order)
 *
 * ```ts
 * import { ValueTypeConstraintKind } from "@beep/table-schema/ValueType"
 *
 * const kinds = ValueTypeConstraintKind.literals
 * kinds // => ["Struct", "Regex", "Array", "Length", "Range", "Enum"]
 * ```
 *
 * @see {@link ValueTypeConstraintKind.Encoded} for the input alternatives including `"Enum"` and `"Array"`
 * @category models
 */
export const ValueTypeConstraintKind = LiteralKit(["Struct", "Regex", "Array", "Length", "Range", "Enum"]).pipe(
  $I.annotate("ValueTypeConstraintKind", {
    description: "The kinds of rule a value type can place on its base type."
  })
)

export type ValueTypeConstraintKind = typeof ValueTypeConstraintKind.Type

export declare namespace ValueTypeConstraintKind {
  /**
   * `ValueTypeConstraintKind` on the wire.
   *
   * @see {@link ValueTypeConstraintKind} for the schema that distinguishes the cases including `"Enum"` and `"Array"`
   * @category models
   */
  export type Encoded = "Enum" | "Array" | "Struct" | "Range" | "Regex" | "Length"
}

/**
 * Requires each named field of a struct to conform to a value type of its own.
 *
 * **Details**
 *
 * The wire uses {@link PropertyApiName} for each field of the constrained struct
 * and {@link ValueTypeApiName} for the value type that field must satisfy.
 *
 * @see {@link StructConstraint.Encoded} for the `Struct` record with `properties`
 * @category models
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

export declare namespace StructConstraint {
  /**
   * `StructConstraint` on the wire.
   *
   * @see {@link StructConstraint} for the schema that checks the `Struct` record with `properties`
   * @category models
   */
  export interface Encoded {
    readonly type: "Struct"
    readonly properties: R.ReadonlyRecord<PropertyApiName.Encoded, ValueTypeApiName.Encoded>
  }
}

/**
 * Requires text to match a regular expression, wholly or in part.
 *
 * @see {@link RegexConstraint.Encoded} for the `Regex` record with `pattern` and `partialMatch`
 * @category models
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

export declare namespace RegexConstraint {
  /**
   * `RegexConstraint` on the wire.
   *
   * @see {@link RegexConstraint} for the schema that checks the `Regex` record with `pattern` and `partialMatch`
   * @category models
   */
  export interface Encoded {
    readonly type: "Regex"
    readonly pattern: string
    readonly partialMatch: boolean
  }
}

/**
 * Bounds how many elements a list holds, whether they repeat, and what each must satisfy.
 *
 * **Details**
 *
 * Bounds how many elements a list holds, whether they repeat, and which {@link ValueTypeConstraint} each element must satisfy.
 *
 * @see {@link ArrayConstraint.Encoded} for the `Array` record with `minimumSize` and `maximumSize`
 * @category models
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

export declare namespace ArrayConstraint {
  /**
   * `ArrayConstraint` on the wire.
   *
   * @see {@link ArrayConstraint} for the schema that checks the `Array` record with `minimumSize` and `maximumSize`
   * @category models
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
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { LengthConstraint } from "@beep/table-schema/ValueType"
 *
 * const encode = S.encodeEffect(LengthConstraint)
 * const wire = await Effect.runPromise(
 *   Effect.all([encode(LengthConstraint.atLeast(1)), encode(LengthConstraint.exactly(2))], { concurrency: 1 })
 * )
 * wire // => [{ type: "Length", minimumLength: 1 }, { type: "Length", minimumLength: 2, maximumLength: 2 }]
 * ```
 *
 * @see {@link LengthConstraint.Encoded} for the `Length` record with `minimumLength` and `maximumLength`
 * @category models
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
   * **Gotchas**
   *
   * When `minimum` is negative or not a whole number.
   *
   * @category constructors
   */
  static atLeast(minimum: number): LengthConstraint {
    return LengthConstraint.make({ minimumLength: O.some(minimum) })
  }

  /**
   * A length of `maximum` or less.
   *
   * **Gotchas**
   *
   * When `maximum` is negative or not a whole number.
   *
   * @category constructors
   */
  static atMost(maximum: number): LengthConstraint {
    return LengthConstraint.make({ maximumLength: O.some(maximum) })
  }

  /**
   * A length from `minimum` to `maximum`, both inclusive.
   *
   * **Gotchas**
   *
   * When either bound is negative or not a whole number.
   *
   * @category constructors
   */
  static between({ minimum, maximum }: { readonly minimum: number; readonly maximum: number }): LengthConstraint {
    return LengthConstraint.make({ minimumLength: O.some(minimum), maximumLength: O.some(maximum) })
  }

  /**
   * A length of exactly `length`.
   *
   * **Gotchas**
   *
   * When `length` is negative or not a whole number.
   *
   * @category constructors
   */
  static exactly(length: number): LengthConstraint {
    return LengthConstraint.between({ minimum: length, maximum: length })
  }
}

export declare namespace LengthConstraint {
  /**
   * `LengthConstraint` on the wire.
   *
   * @see {@link LengthConstraint} for the schema that checks the `Length` record with `minimumLength` and `maximumLength`
   * @category models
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
 * base type, held here as the {@link ScalarValue} that carries them (text, number or
 * boolean): a bound on a 64-bit integer, a decimal, a date or an instant is the
 * text it travels as. The wire calls this record `RangesConstraint`, although
 * it holds one range.
 *
 * At least one of the two bounds is present.
 *
 * **Example** (Bound a value from one side or both)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ValueRangeConstraint } from "@beep/table-schema/ValueType"
 *
 * const encode = S.encodeEffect(ValueRangeConstraint)
 * const wire = await Effect.runPromise(
 *   Effect.all([encode(ValueRangeConstraint.atLeast(0)), encode(ValueRangeConstraint.between({ minimum: "2020", maximum: "2029" }))], {
 *     concurrency: 1
 *   })
 * )
 * wire // => [{ type: "Range", minimumValue: 0 }, { type: "Range", minimumValue: "2020", maximumValue: "2029" }]
 * ```
 *
 * @see {@link ValueRangeConstraint.Encoded} for the `Range` record with `minimumValue` and `maximumValue`
 * @category models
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
   */
  static atLeast(minimum: ScalarValue): ValueRangeConstraint {
    return ValueRangeConstraint.make({ minimumValue: O.some(minimum) })
  }

  /**
   * Values of `maximum` or less.
   *
   * @category constructors
   */
  static atMost(maximum: ScalarValue): ValueRangeConstraint {
    return ValueRangeConstraint.make({ maximumValue: O.some(maximum) })
  }

  /**
   * Values from `minimum` to `maximum`, both inclusive.
   *
   * @category constructors
   */
  static between({
    minimum,
    maximum
  }: {
    readonly minimum: ScalarValue
    readonly maximum: ScalarValue
  }): ValueRangeConstraint {
    return ValueRangeConstraint.make({ minimumValue: O.some(minimum), maximumValue: O.some(maximum) })
  }
}

export declare namespace ValueRangeConstraint {
  /**
   * `ValueRangeConstraint` on the wire.
   *
   * @see {@link ValueRangeConstraint} for the schema that checks the `Range` record with `minimumValue` and `maximumValue`
   * @category models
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
 * an allowed option. Here that entry is `None`, so the {@link ScalarValue} options stay
 * free of a null case.
 *
 * @see {@link EnumConstraint.Encoded} for the `Enum` record with `options`
 * @category models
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

export declare namespace EnumConstraint {
  /**
   * `EnumConstraint` on the wire.
   *
   * @see {@link EnumConstraint} for the schema that checks the `Enum` record with `options`
   * @category models
   */
  export interface Encoded {
    readonly type: "Enum"
    readonly options: ReadonlyArray<ScalarValue.Encoded | null>
  }
}

/**
 * A rule a value type places on values of its base type.
 *
 * **Details**
 *
 * The {@link ValueTypeConstraintKind} selects a rule for fields ({@link StructConstraint}), patterns ({@link RegexConstraint}), lists ({@link ArrayConstraint}), lengths ({@link LengthConstraint}), bounds ({@link ValueRangeConstraint}) or choices ({@link EnumConstraint}).
 *
 * @see {@link ValueTypeConstraint.Encoded} for the input alternatives including `StructConstraint.Encoded` and `RegexConstraint.Encoded`
 * @category models
 */
export const ValueTypeConstraint = ValueTypeConstraintKind.mapMembers(() =>
  Tuple.make(StructConstraint, RegexConstraint, ArrayConstraint, LengthConstraint, ValueRangeConstraint, EnumConstraint)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("ValueTypeConstraint", {
    description: "A rule a value type places on values of its base type."
  })
)

export type ValueTypeConstraint = typeof ValueTypeConstraint.Type

export declare namespace ValueTypeConstraint {
  /**
   * `ValueTypeConstraint` on the wire.
   *
   * @see {@link ValueTypeConstraint} for the schema that distinguishes the cases including `StructConstraint.Encoded` and `RegexConstraint.Encoded`
   * @category models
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
 * A value type as the ontology exposes it: a named, versioned base type with its constraints.
 *
 * **Details**
 *
 * A value type as the ontology exposes it: a named, versioned {@link ValueTypeFieldType} with a {@link ValueTypeConstraint} for each rule.
 *
 * A property opts in by naming the value type (`valueTypeApiName`); the
 * ontology metadata then lists this record under the same API name. Every
 * constraint applies at once: a value conforms when it satisfies all of them.
 *
 * **Example** (Declare a constrained text type)
 *
 * ```ts
 * import { StringType } from "@beep/table-schema/DataType"
 * import { ValueTypeApiName } from "@beep/table-schema/Identifier"
 * import { LengthConstraint, OntologyValueType, RegexConstraint, ValueTypeVersion } from "@beep/table-schema/ValueType"
 *
 * const emailAddress = OntologyValueType.make({
 *   apiName: ValueTypeApiName.make("emailAddress"),
 *   displayName: "Email address",
 *   fieldType: StringType.make({}),
 *   version: ValueTypeVersion.make("1.0.0"),
 *   constraints: [LengthConstraint.atMost(254), RegexConstraint.make({ pattern: "^.+@.+$", partialMatch: false })],
 * })
 * const summary = [emailAddress.fieldType.type, emailAddress.constraints.length]
 * summary // => ["String", 2]
 * ```
 *
 * @see {@link OntologyValueType.Encoded} for fields such as `apiName` and `displayName`
 * @category models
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

export declare namespace OntologyValueType {
  /**
   * `OntologyValueType` on the wire.
   *
   * @see {@link OntologyValueType} for the schema that checks fields such as `apiName` and `displayName`
   * @category models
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
