/**
 * The properties and directions that order a table’s rows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { PropertyApiName } from "../Identifier/Identifier.model.ts"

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
 * const flip = SortDirection.match({ Asc: () => SortDirection.Enum.Desc, Desc: () => SortDirection.Enum.Asc })
 * flip("Asc") // => "Desc"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const SortDirection = LiteralKit(["Asc", "Desc"]).pipe(
  $I.annotate("SortDirection", {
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
  export type Encoded = "Asc" | "Desc"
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
    $I.annotate("PropertyOrdering", {
      description: "One key of a sort: a property and, optionally, the direction to sort it in."
    })
  )
) {
  /** The direction used to compare rows, ascending when the caller leaves it unspecified. */
  static directionOf(ordering: PropertyOrdering): SortDirection {
    return O.contains(ordering.direction, SortDirection.Enum.Desc) ? SortDirection.Enum.Desc : SortDirection.Enum.Asc
  }
}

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
    type: S.tag("Fields"),
    fields: S.Array(PropertyOrdering).annotateKey({ description: "Sort keys, most significant first." })
  }).pipe(
    $I.annotate("OrderByFields", {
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
    readonly type: "Fields"
    readonly fields: ReadonlyArray<PropertyOrdering.Encoded>
  }
}
