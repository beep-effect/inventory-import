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
 * @category models
 */
export const RowPlaceKind = LiteralKit(["Open", "Kept", "LeftOut"]).pipe(
  $I.annotate("RowPlaceKind", {
    description: "open: nothing said. Kept: kept over the rows that share its SKU. LeftOut: left out"
  })
)
/** The decoded value of `RowPlaceKind`. */
export type RowPlaceKind = typeof RowPlaceKind.Type
export declare namespace RowPlaceKind {
  /**
   * The encoded value of `RowPlaceKind`, written out.
   *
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
) {}

class PlaceLeftOut extends S.Opaque<PlaceLeftOut, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("LeftOut"),
    wasKept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row had been kept before it was left out: putting it back keeps it" })
    )
  }).pipe($I.annotate("PlaceLeftOut", { description: "Left out by the person" }))
) {}

/**
 * Where a row stands by the person's own word
 *
 * **Details**
 *
 * Where a row stands by the person's own word: open, kept over its rivals, or left out (remembering a keep made
 * before). The same rule as the review region's own (`@inventory/review/Draft/values/RowPlace.value`), which this module cannot
 * import.
 *
 * @category models
 */
export const RowPlace = RowPlaceKind.mapMembers(() => Tuple.make(PlaceOpen, PlaceKept, PlaceLeftOut)).pipe(
  $I.annotate("RowPlace", { description: "Where a row stands by the person's own word" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `RowPlace`. */
export type RowPlace = typeof RowPlace.Type
export declare namespace RowPlace {
  /**
   * The cases of `RowPlace` on the wire.
   *
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Open" }
    | { readonly kind: "Kept" }
    | { readonly kind: "LeftOut"; readonly wasKept: boolean }
}

// A place as it is stored, told by its case's own encoded schema.
const isKeptStored = S.is(S.toEncoded(PlaceKept))
const isLeftOutStored = S.is(S.toEncoded(PlaceLeftOut))

/** True when the person kept the row over its rivals, whether or not they then left it out (the stored `kept` flag). */
export const hasKeep = ({ place }: S.Struct.Encoded<{ readonly place: typeof RowPlace }>): boolean =>
  isKeptStored(place) || (isLeftOutStored(place) && place.wasKept)
