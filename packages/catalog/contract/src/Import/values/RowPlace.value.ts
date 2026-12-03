/**
 * Where a row stands by the person's own word: open, kept over its rivals, or left out. A union and its cases are
 * one value, with its constructors and readers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Where a row stands by the person's own word. */
export const RowPlaceKind = LiteralKit(["open", "kept", "leftOut"]).annotate({
  identifier: "RowPlaceKind",
  description: "open: nothing said. kept: kept over the rows that share its SKU. leftOut: left out"
})
/** The decoded value of `RowPlaceKind`. */
export type RowPlaceKind = typeof RowPlaceKind.Type
/** The encoded value of `RowPlaceKind`, written out. */
export declare namespace RowPlaceKind {
  export type Encoded = "open" | "kept" | "leftOut"
}

class PlaceOpen extends S.Opaque<PlaceOpen, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("open") }).annotate({
    identifier: "PlaceOpen",
    description: "The person has not placed the row"
  })
) {}

class PlaceKept extends S.Opaque<PlaceKept, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("kept") }).annotate({
    identifier: "PlaceKept",
    description: "Kept over the other rows that share its SKU"
  })
) {}

class PlaceLeftOut extends S.Opaque<PlaceLeftOut, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("leftOut"),
    wasKept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row had been kept before it was left out: putting it back keeps it" })
    )
  }).annotate({ identifier: "PlaceLeftOut", description: "Left out by the person" })
) {}

/**
 * Where a row stands by the person's own word: open, kept over its rivals, or left out (remembering a keep made
 * before). The same rule as the review region's own (`@inventory/review/Draft/values/RowPlace.value`), which this module cannot
 * import.
 */
export const RowPlace = RowPlaceKind.mapMembers(() => Tuple.make(PlaceOpen, PlaceKept, PlaceLeftOut)).pipe(
  S.annotate({ identifier: "RowPlace", description: "Where a row stands by the person's own word" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `RowPlace`. */
export type RowPlace = typeof RowPlace.Type

/** Nothing said about the row's place. */
export const placeOpen: RowPlace = PlaceOpen.make({})
/** Kept over its rivals. */
export const placeKept: RowPlace = PlaceKept.make({})
/** Left out; `wasKept` remembers a keep made before. */
export const placeLeftOut = (wasKept: boolean): RowPlace => PlaceLeftOut.make({ wasKept })

/** True when the row is left out. */
export const isLeftOut = (decision: { readonly place: RowPlace }): boolean => RowPlace.guards.leftOut(decision.place)

// A place as it is stored, told by its case's own encoded schema.
const isKeptStored = S.is(S.toEncoded(PlaceKept))
const isLeftOutStored = S.is(S.toEncoded(PlaceLeftOut))

/** True when the person kept the row over its rivals, whether or not they then left it out (the stored `kept` flag). */
export const hasKeep = ({ place }: S.Struct.Encoded<{ readonly place: typeof RowPlace }>): boolean =>
  isKeptStored(place) || (isLeftOutStored(place) && place.wasKept)
