/**
 * Table property definitions, types and selectors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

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
} from "./DataType.ts"
import { PropertyTypeKind } from "./DataTypeValues.ts"
import { PropertyApiName, StructFieldApiName, ValueTypeApiName } from "./Identifier.ts"
import { RecursiveArraySizeHint } from "./RecursionHint.ts"
import { ValueFormat } from "./ValueFormat.ts"
import { $I } from "./internal/identity.ts"

const suspendedPropertyType = S.suspend(
  (): S.Codec<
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
    | StructType,
    PropertyType.Encoded
  > => PropertyType
)

// -----------------------------------------------------------------------------
// Presence
// -----------------------------------------------------------------------------

/**
 * Whether a row always has the value, may lack the key, or may hold none.
 *
 * **Details**
 *
 * Whether a row always has a value: `Required` always does, `Optional` may lack the key, `Nullable` may hold none (a null or an `Option`).
 *
 * @see {@link Presence.Encoded} for the input alternatives including `"Nullable"` and `"Required"`
 * @category models
 */
export const Presence = LiteralKit(["Required", "Optional", "Nullable"]).pipe(
  $I.annotate("Presence", {
    description: "Whether a row always has the value, may lack the key, or may hold none."
  })
)

export type Presence = typeof Presence.Type

export declare namespace Presence {
  /**
   * `Presence` on the wire.
   *
   * @see {@link Presence} for the schema that distinguishes the cases including `"Nullable"` and `"Required"`
   * @category models
   */
  export type Encoded = "Nullable" | "Required" | "Optional"
}

const requiredByDefault = Presence.pipe(S.withConstructorDefault(Effect.succeed(Presence.Enum.Required)))

// -----------------------------------------------------------------------------
// Composite property types
// -----------------------------------------------------------------------------

/**
 * Property type of a homogeneous list.
 *
 * **Details**
 *
 * Every element shares one {@link PropertyType}.
 *
 * @see {@link ArrayType.Encoded} for the `Array` record with `elementType` and `elementValueTypeApiName`
 * @category models
 */
export class ArrayType extends S.Opaque<ArrayType, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Array"),
    elementType: suspendedPropertyType.annotateKey({ description: "Property type of every element." }),
    elementValueTypeApiName: S.OptionFromOptionalKey(ValueTypeApiName).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Value type of every element, when the elements are a named domain value." })
    )
  }).pipe($I.annotate("ArrayType", { description: "Property type of a homogeneous list." }))
) {}

export declare namespace ArrayType {
  /**
   * `ArrayType` on the wire.
   *
   * @see {@link ArrayType} for the schema that checks the `Array` record with `elementType` and `elementValueTypeApiName`
   * @category models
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
 * **Details**
 *
 * Its {@link PropertyType} describes the value and {@link Presence} says when it can be absent.
 *
 * @see {@link StructFieldType.Encoded} for fields such as `apiName` and `dataType`
 * @category models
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
  }).pipe($I.annotate("StructFieldType", { description: "One named field of a struct property." }))
) {}

export declare namespace StructFieldType {
  /**
   * `StructFieldType` on the wire.
   *
   * @see {@link StructFieldType} for the schema that checks fields such as `apiName` and `dataType`
   * @category models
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
 * **Details**
 *
 * Each {@link StructFieldType} has a distinct API name.
 *
 * @see {@link StructType.Encoded} for the `Struct` record with `fields`
 * @category models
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
          {
            title: "Unique struct field names",
            description: "No two fields of a struct share an API name.",
            expected: "every struct field to have a distinct API name"
          }
        )
      )
      .annotateKey({ description: "Fields of the struct, in declaration order." })
  }).pipe(
    $I.annotate("StructType", { description: "Property type of a record with named, individually typed fields." })
  )
) {}

export declare namespace StructType {
  /**
   * `StructType` on the wire.
   *
   * @see {@link StructType} for the schema that checks the `Struct` record with `fields`
   * @category models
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
 * Everything a property of an object type can hold: leaf types, arrays and structs.
 *
 * **Details**
 *
 * A property holds a scalar or a composite value. {@link ArrayType} and {@link StructType} describe the nested types.
 *
 * **Example** (Describe a property type with one exhaustive match)
 *
 * ```ts
 * import { StringType } from "@beep/table-schema/DataType"
 * import { ArrayType, PropertyType } from "@beep/table-schema/Property"
 *
 * const isCollection = PropertyType.isAnyOf(["Array", "Struct"])
 * const tags = ArrayType.make({ elementType: StringType.make({}) })
 * const verdicts = [isCollection(tags), isCollection(StringType.make({})), PropertyType.guards.Array(tags)]
 * verdicts // => [true, false, true]
 * ```
 *
 * @see {@link PropertyType.Encoded} for the input alternatives including `BooleanType.Encoded` and `ByteType.Encoded`
 * @category models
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
  $I.annotate("PropertyType", {
    description: "Everything a property of an object type can hold: leaf types, arrays and structs."
  })
)

export type PropertyType = typeof PropertyType.Type

export declare namespace PropertyType {
  /**
   * `PropertyType` on the wire.
   *
   * @see {@link PropertyType} for the schema that distinguishes the cases including `BooleanType.Encoded` and `ByteType.Encoded`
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
 * Where a property's label comes from: the title its field gives, shown as written, or its name.
 *
 * **Details**
 *
 * `Titled` holds the field's title annotation as written ("SKU" stays "SKU"). `Named` holds the property's name, which
 * the screen writes in sentence case (`quantityOnHand` reads "Quantity on hand"), or says from its words catalogue in
 * the reader's language.
 *
 * **Example** (A titled property and a named one)
 *
 * ```ts
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { PropertyLabel } from "@beep/table-schema/Property"
 *
 * const sku = PropertyLabel.cases.Titled.make({ title: "SKU" })
 * const quantity = PropertyLabel.cases.Named.make({ name: PropertyApiName.make("quantityOnHand") })
 * const facts = [PropertyLabel.guards.Titled(sku), PropertyLabel.guards.Named(quantity)]
 * facts // => [true, true]
 * ```
 *
 * @see {@link PropertyLabel.Encoded} for the title or property name stored with a label
 * @category models
 */
export const PropertyLabel = S.TaggedUnion({
  Titled: { title: S.String.annotateKey({ description: "The field's title, as written." }) },
  Named: { name: PropertyApiName.annotateKey({ description: "The property's name, for a field without a title." }) }
}).pipe(
  $I.annotate("PropertyLabel", {
    description: "Where a property's label comes from: the title its field gives, shown as written, or its name."
  })
)

export type PropertyLabel = typeof PropertyLabel.Type

export declare namespace PropertyLabel {
  /**
   * `PropertyLabel` on the wire.
   *
   * @see {@link PropertyLabel} for the schema that distinguishes a field title from a fallback property name
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Titled"; readonly title: string }
    | { readonly _tag: "Named"; readonly name: PropertyApiName.Encoded }
}

/**
 * A property as declared on an object type: its type plus everything that describes it.
 *
 * **Details**
 *
 * The property's own API name is the key under which the object type stores
 * this record, so it is not repeated here. {@link PropertyType} describes the value, {@link Presence} says when it can be absent, and {@link ValueFormat} controls its display.
 *
 * **Example** (Declare a property with only what matters)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StringType } from "@beep/table-schema/DataType"
 * import { PropertyDefinition } from "@beep/table-schema/Property"
 *
 * const fullName = PropertyDefinition.make({
 *   dataType: StringType.make({}),
 * })
 * const summary = [fullName.dataType.type, O.isNone(fullName.description), fullName.presence]
 * summary // => ["String", true, "Required"]
 * ```
 *
 * @see {@link PropertyDefinition.Encoded} for fields such as `dataType` and `displayName`
 * @category models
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
    $I.annotate("PropertyDefinition", {
      description: "A property as declared on an object type: its type plus everything that describes it."
    })
  )
) {}

export declare namespace PropertyDefinition {
  /**
   * `PropertyDefinition` on the wire.
   *
   * @see {@link PropertyDefinition} for the schema that checks fields such as `dataType` and `displayName`
   * @category models
   */
  export interface Encoded {
    readonly dataType: PropertyType.Encoded
    readonly displayName?: string
    readonly description?: string
    readonly valueTypeApiName?: ValueTypeApiName.Encoded
    readonly valueFormatting?: ValueFormat.Encoded
    readonly presence: Presence.Encoded
    readonly options?: readonly [string, ...ReadonlyArray<string>]
  }
}

const PropertySelectorKind = LiteralKit(["Property", "StructField", "TitleProperty", "PrimaryKeyProperty"])

/**
 * Selects a property by its API name.
 *
 * @see {@link PropertyByName.Encoded} for the `Property` record with `apiName`
 * @category models
 */
export class PropertyByName extends S.Opaque<PropertyByName, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Property"),
    apiName: PropertyApiName.annotateKey({ description: "Name of the selected property." })
  }).pipe($I.annotate("PropertyByName", { description: "Selects a property by its API name." }))
) {}

export declare namespace PropertyByName {
  /**
   * `PropertyByName` on the wire.
   *
   * @see {@link PropertyByName} for the schema that checks the `Property` record with `apiName`
   * @category models
   */
  export interface Encoded {
    readonly type: "Property"
    readonly apiName: PropertyApiName.Encoded
  }
}

/**
 * Selects one field of a struct property.
 *
 * @see {@link StructFieldOfProperty.Encoded} for the `StructField` record with `propertyApiName` and `structFieldApiName`
 * @category models
 */
export class StructFieldOfProperty extends S.Opaque<StructFieldOfProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("StructField"),
    propertyApiName: PropertyApiName.annotateKey({ description: "Name of the struct property." }),
    structFieldApiName: StructFieldApiName.annotateKey({ description: "Name of the field within the struct." })
  }).pipe($I.annotate("StructFieldOfProperty", { description: "Selects one field of a struct property." }))
) {}

export declare namespace StructFieldOfProperty {
  /**
   * `StructFieldOfProperty` on the wire.
   *
   * @see {@link StructFieldOfProperty} for the schema that checks the `StructField` record with `propertyApiName` and `structFieldApiName`
   * @category models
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
 * @see {@link TitleProperty.Encoded} for the `TitleProperty` type tag
 * @category models
 */
export class TitleProperty extends S.Opaque<TitleProperty, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("TitleProperty") }).pipe(
    $I.annotate("TitleProperty", { description: "Selects whichever property is the object type's title." })
  )
) {}

export declare namespace TitleProperty {
  /**
   * `TitleProperty` on the wire.
   *
   * @see {@link TitleProperty} for the schema that checks the `TitleProperty` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "TitleProperty"
  }
}

/**
 * Selects whichever property is the object type's primary key.
 *
 * @see {@link PrimaryKeyProperty.Encoded} for the `PrimaryKeyProperty` type tag
 * @category models
 */
export class PrimaryKeyProperty extends S.Opaque<PrimaryKeyProperty, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("PrimaryKeyProperty") }).pipe(
    $I.annotate("PrimaryKeyProperty", {
      description: "Selects whichever property is the object type's primary key."
    })
  )
) {}

export declare namespace PrimaryKeyProperty {
  /**
   * `PrimaryKeyProperty` on the wire.
   *
   * @see {@link PrimaryKeyProperty} for the schema that checks the `PrimaryKeyProperty` type tag
   * @category models
   */
  export interface Encoded {
    readonly type: "PrimaryKeyProperty"
  }
}

/**
 * Addresses a property, a struct field, or a role (title, primary key) of an object type.
 *
 * **Details**
 *
 * Filters, ordering, selection and aggregation address a property by name ({@link PropertyByName}), by field ({@link StructFieldOfProperty}) or by role ({@link TitleProperty} or {@link PrimaryKeyProperty}).
 *
 * **Example** (Address a struct field and the title)
 *
 * ```ts
 * import { PropertyApiName, StructFieldApiName } from "@beep/table-schema/Identifier"
 * import { PropertySelector, StructFieldOfProperty, TitleProperty } from "@beep/table-schema/Property"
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
 * @see {@link PropertySelector.Encoded} for the input alternatives including `PropertyByName.Encoded` and `StructFieldOfProperty.Encoded`
 * @category models
 */
export const PropertySelector = PropertySelectorKind.mapMembers(() =>
  Tuple.make(PropertyByName, StructFieldOfProperty, TitleProperty, PrimaryKeyProperty)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("PropertySelector", {
    description: "Addresses a property, a struct field, or a role (title, primary key) of an object type."
  })
)

export type PropertySelector = typeof PropertySelector.Type

export declare namespace PropertySelector {
  /**
   * `PropertySelector` on the wire.
   *
   * @see {@link PropertySelector} for the schema that distinguishes the cases including `PropertyByName.Encoded` and `StructFieldOfProperty.Encoded`
   * @category models
   */
  export type Encoded =
    | PropertyByName.Encoded
    | StructFieldOfProperty.Encoded
    | TitleProperty.Encoded
    | PrimaryKeyProperty.Encoded
}
