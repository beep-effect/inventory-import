/**
 * Names used by table metadata and property selectors.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// API names
// -----------------------------------------------------------------------------

/**
 * API name of an object type, unique within its ontology.
 *
 * **Example** (Brand an object type name)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ObjectTypeApiName } from "@beep/table-schema/Identifier"
 *
 * const employee = ObjectTypeApiName.make("Employee")
 * const accepted = S.is(ObjectTypeApiName)(employee)
 * accepted // => true
 * ```
 *
 * @see {@link ObjectTypeApiName.Encoded} for the object type api name supplied as a string
 * @category models
 */
export const ObjectTypeApiName = S.NonEmptyString.pipe(
  S.brand("ObjectTypeApiName"),
  $I.annotate("ObjectTypeApiName", {
    description: "API name of an object type, unique within its ontology."
  })
)

export type ObjectTypeApiName = typeof ObjectTypeApiName.Type

export declare namespace ObjectTypeApiName {
  /**
   * `ObjectTypeApiName` on the wire.
   *
   * @see {@link ObjectTypeApiName} for the schema that checks the object type api name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * API name of a property, unique within the object or interface type that declares it.
 *
 * @see {@link PropertyApiName.Encoded} for the property api name supplied as a string
 * @category models
 */
export const PropertyApiName = S.NonEmptyString.pipe(
  S.brand("PropertyApiName"),
  $I.annotate("PropertyApiName", {
    description: "API name of a property, unique within the object or interface type that declares it."
  })
)

export type PropertyApiName = typeof PropertyApiName.Type

export declare namespace PropertyApiName {
  /**
   * `PropertyApiName` on the wire.
   *
   * @see {@link PropertyApiName} for the schema that checks the property api name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * API name of one field inside a struct property.
 *
 * @see {@link StructFieldApiName.Encoded} for the struct field api name supplied as a string
 * @category models
 */
export const StructFieldApiName = S.NonEmptyString.pipe(
  S.brand("StructFieldApiName"),
  $I.annotate("StructFieldApiName", {
    description: "API name of one field inside a struct property."
  })
)

export type StructFieldApiName = typeof StructFieldApiName.Type

export declare namespace StructFieldApiName {
  /**
   * `StructFieldApiName` on the wire.
   *
   * @see {@link StructFieldApiName} for the schema that checks the struct field api name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * API name of a value type, a reusable constrained base type that properties may reference.
 *
 * @see {@link ValueTypeApiName.Encoded} for the value type api name supplied as a string
 * @category models
 */
export const ValueTypeApiName = S.NonEmptyString.pipe(
  S.brand("ValueTypeApiName"),
  $I.annotate("ValueTypeApiName", {
    description: "API name of a value type, a reusable constrained base type that properties may reference."
  })
)

export type ValueTypeApiName = typeof ValueTypeApiName.Type

export declare namespace ValueTypeApiName {
  /**
   * `ValueTypeApiName` on the wire.
   *
   * @see {@link ValueTypeApiName} for the schema that checks the value type api name supplied as a string
   * @category models
   */
  export type Encoded = string
}
