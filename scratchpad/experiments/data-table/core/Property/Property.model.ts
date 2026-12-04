import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

/** Table property definitions, types and selectors. */
import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  BooleanType,
  ByteType,
  DateType,
  DecimalType,
  DoubleType,
  FloatType,
  IntegerType,
  LongType,
  ShortType,
  StringType,
  TimestampType
} from "../DataType/DataType.model.ts"
import { PropertyTypeKind } from "../DataType/DataType.values.ts"
import { PropertyApiName, StructFieldApiName, ValueTypeApiName } from "../Identifier/Identifier.model.ts"
import { ValueFormat } from "../ValueFormat/ValueFormat.model.ts"
import { RecursiveArraySizeHint } from "../internal/RecursionHint.ts"

const $I = $ScratchpadId.create("experiments/data-table/core/Property/Property.model")

const suspendedPropertyType = S.suspend((): S.Codec<PropertyType, PropertyType.Encoded> => PropertyType)

// -----------------------------------------------------------------------------
// Presence
// -----------------------------------------------------------------------------

/**
 * Whether a row always has a value: `Required` always does, `Optional` may lack the key, `Nullable` may hold none
 * (a null or an `Option`).
 *
 * @category models
 * @since 0.0.0
 */
export const Presence = LiteralKit(["Required", "Optional", "Nullable"]).pipe(
  $I.annoteSchema("Presence", {
    description: "Whether a row always has the value, may lack the key, or may hold none."
  })
)

/**
 * Runtime type of {@link Presence}.
 *
 * @category models
 * @since 0.0.0
 */
export type Presence = typeof Presence.Type

/**
 * Companion namespace for {@link Presence}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Presence {
  /**
   * Encoded form of {@link Presence}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof Presence.Encoded
}

const requiredByDefault = Presence.pipe(S.withConstructorDefault(Effect.succeed(Presence.Enum.Required)))

// -----------------------------------------------------------------------------
// Composite property types
// -----------------------------------------------------------------------------

/**
 * Property type of a homogeneous list.
 *
 * @category models
 * @since 0.0.0
 */
export class ArrayType extends S.Opaque<ArrayType, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Array"),
    elementType: suspendedPropertyType.annotateKey({ description: "Property type of every element." }),
    elementValueTypeApiName: S.OptionFromOptionalKey(ValueTypeApiName).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Value type of every element, when the elements are a named domain value." })
    )
  }).pipe($I.annoteSchema("ArrayType", { description: "Property type of a homogeneous list." }))
) {}

/**
 * Companion namespace for {@link ArrayType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ArrayType {
  /**
   * Encoded form of {@link ArrayType}, declared explicitly because the type is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Array"
    readonly elementType: PropertyType.Encoded
    readonly elementValueTypeApiName?: ValueTypeApiName.Encoded
  }
}

/**
 * One named field of a struct property.
 *
 * @category models
 * @since 0.0.0
 */
export class StructFieldType extends S.Opaque<StructFieldType, { readonly brand: unique symbol }>()(
  S.Struct({
    apiName: StructFieldApiName.annotateKey({ description: "Name of the field within its struct." }),
    dataType: suspendedPropertyType.annotateKey({ description: "Property type of the field's value." }),
    valueTypeApiName: S.OptionFromOptionalKey(ValueTypeApiName).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Value type of the field's value, when it is a named domain value." })
    ),
    presence: requiredByDefault.pipe(
      S.annotateKey({ description: "Whether a value of the struct always has the field; Required unless said." })
    )
  }).pipe($I.annoteSchema("StructFieldType", { description: "One named field of a struct property." }))
) {}

/**
 * Companion namespace for {@link StructFieldType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StructFieldType {
  /**
   * Encoded form of {@link StructFieldType}, declared explicitly because the type is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly apiName: StructFieldApiName.Encoded
    readonly dataType: PropertyType.Encoded
    readonly valueTypeApiName?: ValueTypeApiName.Encoded
    readonly presence: Presence.Encoded
  }
}

/**
 * Property type of a record with named, individually typed fields.
 *
 * @category models
 * @since 0.0.0
 */
export class StructType extends S.Opaque<StructType, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Struct"),
    fields: S.Array(StructFieldType)
      .check(
        RecursiveArraySizeHint,
        S.makeFilter(
          (fields: ReadonlyArray<StructFieldType>) =>
            A.length(A.dedupe(A.map(fields, (field) => field.apiName))) === A.length(fields),
          $I.annote("UniqueStructFieldNamesCheck", {
            title: "Unique struct field names",
            description: "No two fields of a struct share an API name.",
            message: "Expected every struct field to have a distinct API name"
          })
        )
      )
      .annotateKey({ description: "Fields of the struct, in declaration order." })
  }).pipe(
    $I.annoteSchema("StructType", { description: "Property type of a record with named, individually typed fields." })
  )
) {}

/**
 * Companion namespace for {@link StructType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StructType {
  /**
   * Encoded form of {@link StructType}, declared explicitly because the type is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Struct"
    readonly fields: ReadonlyArray<StructFieldType.Encoded>
  }
}

// -----------------------------------------------------------------------------
// The property type union
// -----------------------------------------------------------------------------

/**
 * Everything a property of an object type can hold: scalar types, arrays and structs.
 *
 * **Example** (Describe a property type with one exhaustive match)
 *
 * ```ts import.meta.vitest name="Describe a property type with one exhaustive match"
 * import { StringType } from "../DataType/index.ts"
 * import { ArrayType, PropertyType } from "./index.ts"
 *
 * const isCollection = PropertyType.isAnyOf(["Array", "Struct"])
 * const tags = ArrayType.make({ elementType: StringType.make({}) })
 * const verdicts = [isCollection(tags), isCollection(StringType.make({})), PropertyType.guards.Array(tags)]
 * verdicts // => [true, false, true]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PropertyType = PropertyTypeKind.mapMembers(() =>
  Tuple.make(
    BooleanType,
    ByteType,
    ShortType,
    IntegerType,
    LongType,
    FloatType,
    DoubleType,
    DecimalType,
    StringType,
    DateType,
    TimestampType,
    ArrayType,
    StructType
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annoteSchema("PropertyType", {
    description: "Everything a property of an object type can hold: leaf types, arrays and structs."
  })
)

/**
 * Runtime type of {@link PropertyType}.
 *
 * @category models
 * @since 0.0.0
 */
export type PropertyType =
  | BooleanType
  | ByteType
  | ShortType
  | IntegerType
  | LongType
  | FloatType
  | DoubleType
  | DecimalType
  | StringType
  | DateType
  | TimestampType
  | ArrayType
  | StructType

/**
 * Companion namespace for {@link PropertyType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyType {
  /**
   * Encoded form of {@link PropertyType}, declared explicitly because the union is recursive.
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
    | DecimalType.Encoded
    | StringType.Encoded
    | DateType.Encoded
    | TimestampType.Encoded
    | ArrayType.Encoded
    | StructType.Encoded
}

// -----------------------------------------------------------------------------
// Property definitions
// -----------------------------------------------------------------------------

/**
 * A property as declared on an object type: its type plus everything that describes it.
 *
 * **Details**
 *
 * The property's own API name is the key under which the object type stores
 * this record, so it is not repeated here.
 *
 * **Example** (Declare a property with only what matters)
 *
 * ```ts import.meta.vitest name="Declare a property with only what matters"
 * import * as O from "effect/Option"
 * import { StringType } from "../DataType/index.ts"
 * import { PropertyDefinition } from "./index.ts"
 *
 * const fullName = PropertyDefinition.make({
 *   dataType: StringType.make({}),
 * })
 * const summary = [fullName.dataType.type, O.isNone(fullName.description), fullName.presence]
 * summary // => ["String", true, "Required"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export class PropertyDefinition extends S.Opaque<PropertyDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    dataType: PropertyType.annotateKey({ description: "What the property holds." }),
    displayName: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Human-readable name." })
    ),
    description: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "What the property means." })
    ),
    valueTypeApiName: S.OptionFromOptionalKey(ValueTypeApiName).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Value type that further constrains the property's values." })
    ),
    valueFormatting: S.OptionFromOptionalKey(ValueFormat).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "How to render values for display." })
    ),
    presence: requiredByDefault.pipe(
      S.annotateKey({ description: "Whether a row always has the value; Required unless said." })
    ),
    options: S.String.pipe(
      S.NonEmptyArray,
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The values a literal union allows, in its order, when the property is one." })
    )
  }).pipe(
    $I.annoteSchema("PropertyDefinition", {
      description: "A property as declared on an object type: its type plus everything that describes it."
    })
  )
) {}

/**
 * Companion namespace for {@link PropertyDefinition}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyDefinition {
  /**
   * Encoded form of {@link PropertyDefinition}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly dataType: PropertyType.Encoded
    readonly displayName?: string
    readonly description?: string
    readonly valueTypeApiName?: ValueTypeApiName.Encoded
    readonly valueFormatting?: ValueFormat.Encoded
    readonly presence: Presence.Encoded
    readonly options?: readonly [string, ...Array<string>]
  }
}

const PropertySelectorKind = LiteralKit(["Property", "StructField", "TitleProperty", "PrimaryKeyProperty"])

/**
 * Selects a property by its API name.
 *
 * @category models
 * @since 0.0.0
 */
export class PropertyByName extends S.Opaque<PropertyByName, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Property"),
    apiName: PropertyApiName.annotateKey({ description: "Name of the selected property." })
  }).pipe($I.annoteSchema("PropertyByName", { description: "Selects a property by its API name." }))
) {}

/**
 * Companion namespace for {@link PropertyByName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyByName {
  /**
   * Encoded form of {@link PropertyByName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Property"
    readonly apiName: PropertyApiName.Encoded
  }
}

/**
 * Selects one field of a struct property.
 *
 * @category models
 * @since 0.0.0
 */
export class StructFieldOfProperty extends S.Opaque<StructFieldOfProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("StructField"),
    propertyApiName: PropertyApiName.annotateKey({ description: "Name of the struct property." }),
    structFieldApiName: StructFieldApiName.annotateKey({ description: "Name of the field within the struct." })
  }).pipe($I.annoteSchema("StructFieldOfProperty", { description: "Selects one field of a struct property." }))
) {}

/**
 * Companion namespace for {@link StructFieldOfProperty}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StructFieldOfProperty {
  /**
   * Encoded form of {@link StructFieldOfProperty}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "StructField"
    readonly propertyApiName: PropertyApiName.Encoded
    readonly structFieldApiName: StructFieldApiName.Encoded
  }
}

/**
 * Selects whichever property is the object type's title.
 *
 * @category models
 * @since 0.0.0
 */
export class TitleProperty extends S.Opaque<TitleProperty, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("TitleProperty") }).pipe(
    $I.annoteSchema("TitleProperty", { description: "Selects whichever property is the object type's title." })
  )
) {}

/**
 * Companion namespace for {@link TitleProperty}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace TitleProperty {
  /**
   * Encoded form of {@link TitleProperty}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "TitleProperty"
  }
}

/**
 * Selects whichever property is the object type's primary key.
 *
 * @category models
 * @since 0.0.0
 */
export class PrimaryKeyProperty extends S.Opaque<PrimaryKeyProperty, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("PrimaryKeyProperty") }).pipe(
    $I.annoteSchema("PrimaryKeyProperty", {
      description: "Selects whichever property is the object type's primary key."
    })
  )
) {}

/**
 * Companion namespace for {@link PrimaryKeyProperty}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PrimaryKeyProperty {
  /**
   * Encoded form of {@link PrimaryKeyProperty}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "PrimaryKeyProperty"
  }
}

/**
 * Addresses a property, a struct field, or a role (title, primary key) in filters, ordering, selection and aggregation.
 *
 * **Example** (Address a struct field and the title)
 *
 * ```ts import.meta.vitest name="Address a struct field and the title"
 * import { PropertyApiName, StructFieldApiName } from "../Identifier/index.ts"
 * import { PropertySelector, StructFieldOfProperty, TitleProperty } from "./index.ts"
 *
 * const path = PropertySelector.match({
 *   Property: ({ apiName }) => apiName,
 *   StructField: ({ propertyApiName, structFieldApiName }) => `${propertyApiName}.${structFieldApiName}`,
 *   TitleProperty: () => "<title>",
 *   PrimaryKeyProperty: () => "<primaryKey>",
 * })
 * const city = StructFieldOfProperty.make({
 *   propertyApiName: PropertyApiName.make("address"),
 *   structFieldApiName: StructFieldApiName.make("city"),
 * })
 * const paths = [path(city), path(TitleProperty.make({}))]
 * paths // => ["address.city", "<title>"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PropertySelector = PropertySelectorKind.mapMembers(() =>
  Tuple.make(PropertyByName, StructFieldOfProperty, TitleProperty, PrimaryKeyProperty)
).pipe(
  S.toTaggedUnion("type"),
  $I.annoteSchema("PropertySelector", {
    description: "Addresses a property, a struct field, or a role (title, primary key) of an object type."
  })
)

/**
 * Runtime type of {@link PropertySelector}.
 *
 * @category models
 * @since 0.0.0
 */
export type PropertySelector = PropertyByName | StructFieldOfProperty | TitleProperty | PrimaryKeyProperty

/**
 * Companion namespace for {@link PropertySelector}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertySelector {
  /**
   * Encoded form of {@link PropertySelector}, declared explicitly because the union is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded =
    | PropertyByName.Encoded
    | StructFieldOfProperty.Encoded
    | TitleProperty.Encoded
    | PrimaryKeyProperty.Encoded
}
