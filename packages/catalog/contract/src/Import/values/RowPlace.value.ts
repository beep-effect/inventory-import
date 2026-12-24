/**
 * Where a row stands by the person's own word: open, kept over its rivals, or left out. A union and its cases are
 * one value: a case is made with `RowPlace.cases.<case>.make` and told with `RowPlace.guards`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * open: nothing said. Kept: kept over the rows that share its SKU. LeftOut: left out
 *
 * **Details**
 *
 * Where a row stands by the person's own word.
 *
 * @see {@link RowPlaceKind.Encoded} for the input alternatives including `"Open"` and `"Kept"`
 * @category models
 */
export const RowPlaceKind = LiteralKit(["Open", "Kept", "LeftOut"]).pipe(
  $I.annotate("RowPlaceKind", {
    description: "open: nothing said. Kept: kept over the rows that share its SKU. LeftOut: left out"
  })
)
export type RowPlaceKind = typeof RowPlaceKind.Type
export declare namespace RowPlaceKind {
  /**
   * The encoded value of `RowPlaceKind`, written out.
   *
   * @see {@link RowPlaceKind} for the schema that distinguishes the cases including `"Open"` and `"Kept"`
   * @category models
   */
  export type Encoded = "Open" | "Kept" | "LeftOut"
}

class PlaceOpen extends S.Opaque<PlaceOpen, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Open") }).pipe(
    $I.annotate("PlaceOpen", {
      description: "The person has not placed the row"
    })
  )
) {}

class PlaceKept extends S.Opaque<PlaceKept, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Kept") }).pipe(
    $I.annotate("PlaceKept", {
      description: "Kept over the other rows that share its SKU"
    })
  )
) {
  static readonly isEncoded = this.pipe(S.toEncoded, S.is)
}

class PlaceLeftOut extends S.Opaque<PlaceLeftOut, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("LeftOut"),
    wasKept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row had been kept before it was left out: putting it back keeps it" })
    )
  }).pipe($I.annotate("PlaceLeftOut", { description: "Left out by the person" }))
) {
  static readonly isEncoded = this.pipe(S.toEncoded, S.is)
}

/**
 * Where a row stands by the person's own word
 *
 * **Details**
 *
 * Where a row stands by the person's own word: open, kept over its rivals, or left out (remembering a keep made
 * before). The same rule as the review region's own (`@inventory/review/Draft/values/RowPlace.value`), which this module cannot
 * import.
 *
 * @see {@link RowPlace.Encoded} for the cases tagged `Open` and `Kept` among others
 * @category models
 */
export const RowPlace = RowPlaceKind.mapMembers(() => Tuple.make(PlaceOpen, PlaceKept, PlaceLeftOut)).pipe(
  $I.annotate("RowPlace", { description: "Where a row stands by the person's own word" }),
  S.toTaggedUnion("kind")
)
export type RowPlace = typeof RowPlace.Type
export declare namespace RowPlace {
  /**
   * The cases of `RowPlace` on the wire.
   *
   * @see {@link RowPlace} for the schema that checks the cases tagged `Open` and `Kept` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Open" }
    | { readonly kind: "Kept" }
    | { readonly kind: "LeftOut"; readonly wasKept: boolean }
}

/**
 * True when the person kept the row over its rivals, whether or not they then left it out (the stored `kept` flag).
 *
 * @category predicates
 */
export const hasKeep = ({ place }: S.Struct.Encoded<{ readonly place: typeof RowPlace }>): boolean =>
  PlaceKept.isEncoded(place) || (PlaceLeftOut.isEncoded(place) && place.wasKept)
