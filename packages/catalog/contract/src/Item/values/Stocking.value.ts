/**
 * Whether an item is in use: active, not active, or discontinued on a day. A union and its cases are one value, with
 * its constructors and readers.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../internal/identity.ts"
import { IsoDate } from "./IsoDate.value.ts"

/**
 * In use, not in use, or no longer stocked since a day
 *
 * **Details**
 *
 * The three ways an item stands in the stock list.
 *
 * @see {@link StockingKind.Encoded} for the input alternatives including `"Active"` and `"Inactive"`
 * @see {@link Stocking} for the stocking states these tags distinguish
 * @category models
 */
export const StockingKind = LiteralKit(["Active", "Inactive", "Discontinued"]).pipe(
  $I.annotate("StockingKind", {
    description: "In use, not in use, or no longer stocked since a day"
  })
)
export type StockingKind = typeof StockingKind.Type
export declare namespace StockingKind {
  /**
   * The encoded value of `StockingKind`, written out.
   *
   * @see {@link StockingKind} for the schema that distinguishes the cases including `"Active"` and `"Inactive"`
   * @category models
   */
  export type Encoded = "Active" | "Inactive" | "Discontinued"
}

class Active extends S.Opaque<Active, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Active") }).pipe($I.annotate("Active", { description: "The item is in use" }))
) {}

class Inactive extends S.Opaque<Inactive, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Inactive") }).pipe(
    $I.annotate("Inactive", {
      description: "The item is not in use, and nobody said it was discontinued"
    })
  )
) {}

class Discontinued extends S.Opaque<Discontinued, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Discontinued"),
    on: IsoDate.pipe(
      S.flip,
      S.annotateKey({ examples: ["2024-06-19"] }),
      S.flip,
      S.annotateKey({ description: "The day the item stopped being stocked, as year-month-day" })
    )
  }).pipe($I.annotate("Discontinued", { description: "The item stopped being stocked on a day; it is not in use" }))
) {}

/**
 * Whether the item is in use, and since when it is not stocked
 *
 * **Details**
 *
 * Whether an item is in use: active, not active, or discontinued on a day. One value where there were two (an
 * active flag beside a discontinued date), so "discontinued and active" cannot be said: an item with a
 * discontinued date is not active. Stored as the two columns it replaces; `stockingOf` reads them.
 *
 * @see {@link Stocking.Encoded} for the cases tagged `Active` and `Inactive` among others
 * @category models
 */
export const Stocking = StockingKind.mapMembers(() => Tuple.make(Active, Inactive, Discontinued)).pipe(
  $I.annotate("Stocking", { description: "Whether the item is in use, and since when it is not stocked" }),
  S.toTaggedUnion("kind"),
  withStatics((Cases) => {
    type Cases = typeof Cases.Type
    return {
      discontinuedOn: (stocking: Cases): O.Option<IsoDate> =>
        Cases.guards.Discontinued(stocking) ? O.some(stocking.on) : O.none()
    }
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type Stocking = typeof Stocking.Type
export declare namespace Stocking {
  /**
   * `Stocking` on the wire.
   *
   * @see {@link Stocking} for the schema that checks the cases tagged `Active` and `Inactive` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Active" }
    | { readonly kind: "Inactive" }
    | { readonly kind: "Discontinued"; readonly on: string }
}

/**
 * In use.
 *
 * @category constants
 */
export const active: Stocking = Active.make({})
/**
 * Not in use, with no discontinued date.
 *
 * @category constants
 */
export const inactive: Stocking = Inactive.make({})
/**
 * No longer stocked since `on` (year-month-day).
 *
 * @category constructors
 */
export const discontinued = (on: IsoDate): Stocking => Discontinued.make({ on })

/**
 * The stocking the two stored values say: discontinued when there is a date, else active or not as the flag says.
 *
 * **Example** (Reading an inactive item with a discontinuation date)
 *
 * ```ts
 * import { isoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
 * import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
 *
 * const discontinuedOn = isoDate({ year: 2024, month: 6, day: 19 })
 * const stocking = stockingOf({ isActive: false, discontinuedOn })
 * stocking.kind // => "Discontinued"
 * ```
 *
 * @category converting
 */
export const stockingOf = (stored: {
  readonly isActive: boolean
  readonly discontinuedOn: O.Option<IsoDate>
}): Stocking =>
  O.match(stored.discontinuedOn, {
    onNone: () => (stored.isActive ? active : inactive),
    onSome: discontinued
  })

/**
 * True when the item is in use.
 *
 * @category predicates
 */
export const isActive = Stocking.guards.Active

/**
 * The day the item stopped being stocked, when it did.
 *
 * @category getters
 */
export const discontinuedOn = Stocking.discontinuedOn
