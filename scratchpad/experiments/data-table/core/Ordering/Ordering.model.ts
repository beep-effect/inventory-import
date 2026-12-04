import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyApiName } from "../Identifier/Identifier.model.ts"

const $I = $ScratchpadId.create("experiments/data-table/core/Ordering/Ordering.model")

/**
 * Direction of a sort over a property: smallest first or largest first.
 *
 * **Details**
 *
 * The wire types this as free text and documents the two values listed here,
 * in lower case. Aggregation ordering spells the same idea in upper case on
 * the wire; the domain literals are the same in both places.
 *
 * **Example** (Flip a sort direction)
 *
 * ```ts import.meta.vitest name="Flip a sort direction"
 * import { SortDirection } from "./index.ts"
 *
 * const flip = SortDirection.match({ asc: () => SortDirection.Enum.desc, desc: () => SortDirection.Enum.asc })
 * flip("asc") // => "desc"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const SortDirection = LiteralKit(["asc", "desc"]).pipe(
  $I.annoteSchema("SortDirection", {
    description: "Direction of a sort over a property: smallest first or largest first."
  })
)

/**
 * Runtime type of {@link SortDirection}.
 *
 * @category models
 * @since 0.0.0
 */
export type SortDirection = typeof SortDirection.Type

/**
 * Companion namespace for {@link SortDirection}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace SortDirection {
  /**
   * Encoded form of {@link SortDirection}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof SortDirection.Encoded
}

/**
 * One key of a sort: a property and, optionally, the direction to sort it in.
 *
 * @category models
 * @since 0.0.0
 */
export class PropertyOrdering extends S.Opaque<PropertyOrdering, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "Property to sort by." }),
    direction: S.OptionFromOptionalKey(SortDirection).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Direction to sort in, when specified." })
    )
  }).pipe(
    $I.annoteSchema("PropertyOrdering", {
      description: "One key of a sort: a property and, optionally, the direction to sort it in."
    })
  )
) {}

/**
 * Companion namespace for {@link PropertyOrdering}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyOrdering {
  /**
   * Encoded form of {@link PropertyOrdering}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly property: PropertyApiName.Encoded
    readonly direction?: SortDirection.Encoded
  }
}

/**
 * Orders results by the listed properties, the first one deciding and each later one breaking ties.
 *
 * @category models
 * @since 0.0.0
 */
export class OrderByFields extends S.Opaque<OrderByFields, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("fields"),
    fields: S.Array(PropertyOrdering).annotateKey({ description: "Sort keys, most significant first." })
  }).pipe(
    $I.annoteSchema("OrderByFields", {
      description: "Orders results by the listed properties, the first one deciding and each later one breaking ties."
    })
  )
) {}

/**
 * Companion namespace for {@link OrderByFields}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OrderByFields {
  /**
   * Encoded form of {@link OrderByFields}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "fields"
    readonly fields: ReadonlyArray<PropertyOrdering.Encoded>
  }
}
