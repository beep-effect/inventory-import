import * as S from "effect/Schema"

/** Names used by table metadata and property selectors. */
import { $ScratchpadId } from "@beep/identity/packages"

const $I = $ScratchpadId.create("experiments/data-table/core/Identifier/Identifier.model")

// -----------------------------------------------------------------------------
// API names
// -----------------------------------------------------------------------------

/**
 * API name of an object type, unique within its ontology.
 *
 * **Example** (Brand an object type name)
 *
 * ```ts import.meta.vitest name="Brand an object type name"
 * import * as S from "effect/Schema"
 * import { ObjectTypeApiName } from "./index.ts"
 *
 * const employee = ObjectTypeApiName.make("Employee")
 * const accepted = S.is(ObjectTypeApiName)(employee)
 * accepted // => true
 * ```
 *
 * @category identifiers
 * @since 0.0.0
 */
export const ObjectTypeApiName = S.NonEmptyString.pipe(
  S.brand("ObjectTypeApiName"),
  $I.annoteSchema("ObjectTypeApiName", {
    description: "API name of an object type, unique within its ontology."
  })
)

/**
 * Runtime type of {@link ObjectTypeApiName}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type ObjectTypeApiName = typeof ObjectTypeApiName.Type

/**
 * Companion namespace for {@link ObjectTypeApiName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ObjectTypeApiName {
  /**
   * Encoded form of {@link ObjectTypeApiName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ObjectTypeApiName.Encoded
}

/**
 * API name of a property, unique within the object or interface type that declares it.
 *
 * @category identifiers
 * @since 0.0.0
 */
export const PropertyApiName = S.NonEmptyString.pipe(
  S.brand("PropertyApiName"),
  $I.annoteSchema("PropertyApiName", {
    description: "API name of a property, unique within the object or interface type that declares it."
  })
)

/**
 * Runtime type of {@link PropertyApiName}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type PropertyApiName = typeof PropertyApiName.Type

/**
 * Companion namespace for {@link PropertyApiName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyApiName {
  /**
   * Encoded form of {@link PropertyApiName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof PropertyApiName.Encoded
}

/**
 * API name of one field inside a struct property.
 *
 * @category identifiers
 * @since 0.0.0
 */
export const StructFieldApiName = S.NonEmptyString.pipe(
  S.brand("StructFieldApiName"),
  $I.annoteSchema("StructFieldApiName", {
    description: "API name of one field inside a struct property."
  })
)

/**
 * Runtime type of {@link StructFieldApiName}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type StructFieldApiName = typeof StructFieldApiName.Type

/**
 * Companion namespace for {@link StructFieldApiName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace StructFieldApiName {
  /**
   * Encoded form of {@link StructFieldApiName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof StructFieldApiName.Encoded
}

/**
 * API name of a value type, a reusable constrained base type that properties may reference.
 *
 * @category identifiers
 * @since 0.0.0
 */
export const ValueTypeApiName = S.NonEmptyString.pipe(
  S.brand("ValueTypeApiName"),
  $I.annoteSchema("ValueTypeApiName", {
    description: "API name of a value type, a reusable constrained base type that properties may reference."
  })
)

/**
 * Runtime type of {@link ValueTypeApiName}.
 *
 * @category identifiers
 * @since 0.0.0
 */
export type ValueTypeApiName = typeof ValueTypeApiName.Type

/**
 * Companion namespace for {@link ValueTypeApiName}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ValueTypeApiName {
  /**
   * Encoded form of {@link ValueTypeApiName}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof ValueTypeApiName.Encoded
}
