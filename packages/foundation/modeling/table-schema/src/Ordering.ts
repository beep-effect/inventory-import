/**
 * How a list is sorted: a property and the direction to sort it in, one key or several.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyApiName } from "./Identifier.ts"
import { $I } from "./internal/identity.ts"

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
 * ```ts
 * import { SortDirection } from "@beep/table-schema/Ordering"
 *
 * const flip = SortDirection.match({ Asc: () => SortDirection.Enum.Desc, Desc: () => SortDirection.Enum.Asc })
 * flip("Asc") // => "Desc"
 * ```
 *
 * @see {@link SortDirection.Encoded} for the input alternatives `"Asc"` and `"Desc"`
 * @category models
 */
export const SortDirection = LiteralKit(["Asc", "Desc"]).pipe(
  $I.annotate("SortDirection", {
    description: "Direction of a sort over a property: smallest first or largest first."
  })
)

export type SortDirection = typeof SortDirection.Type

export declare namespace SortDirection {
  /**
   * `SortDirection` on the wire.
   *
   * @see {@link SortDirection} for the schema that distinguishes the cases `"Asc"` and `"Desc"`
   * @category models
   */
  export type Encoded = "Asc" | "Desc"
}

/**
 * One key of a sort: a property and, optionally, the direction to sort it in.
 *
 * @see {@link PropertyOrdering.Encoded} for the `property` and `direction` fields
 * @category models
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
  /**
   * The direction used to compare rows, ascending when the caller leaves it unspecified.
   *
   * @category getters
   */
  static directionOf(ordering: PropertyOrdering): SortDirection {
    return O.contains(ordering.direction, SortDirection.Enum.Desc) ? SortDirection.Enum.Desc : SortDirection.Enum.Asc
  }
}

export declare namespace PropertyOrdering {
  /**
   * `PropertyOrdering` on the wire.
   *
   * @see {@link PropertyOrdering} for the schema that checks the `property` and `direction` fields
   * @category models
   */
  export interface Encoded {
    readonly property: PropertyApiName.Encoded
    readonly direction?: SortDirection.Encoded
  }
}

/**
 * Orders results by the listed properties, the first one deciding and each later one breaking ties.
 *
 * @see {@link OrderByFields.Encoded} for the `Fields` record with `fields`
 * @category models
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

export declare namespace OrderByFields {
  /**
   * `OrderByFields` on the wire.
   *
   * @see {@link OrderByFields} for the schema that checks the `Fields` record with `fields`
   * @category models
   */
  export interface Encoded {
    readonly type: "Fields"
    readonly fields: ReadonlyArray<PropertyOrdering.Encoded>
  }
}
