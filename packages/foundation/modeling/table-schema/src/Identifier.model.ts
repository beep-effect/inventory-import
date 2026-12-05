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
 * import { ObjectTypeApiName } from "@beep/table-schema/Identifier.model"
 *
 * const employee = ObjectTypeApiName.make("Employee")
 * const accepted = S.is(ObjectTypeApiName)(employee)
 * accepted // => true
 * ```
 *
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
   * @category models
   */
  export type Encoded = string
}

/**
 * API name of a property, unique within the object or interface type that declares it.
 *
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
   * @category models
   */
  export type Encoded = string
}

/**
 * API name of one field inside a struct property.
 *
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
   * @category models
   */
  export type Encoded = string
}

/**
 * API name of a value type, a reusable constrained base type that properties may reference.
 *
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
   * @category models
   */
  export type Encoded = string
}
