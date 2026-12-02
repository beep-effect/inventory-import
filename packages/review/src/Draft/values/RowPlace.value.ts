/**
 * Where a row stands by the person's own word, the three places it can be in, and what is worked out of one. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewDecision")

/**
 * Where a row stands by the person's own word: open (nothing said), kept over the rows that share its key, or left
 * out. A left-out row remembers whether it had been kept, so putting it back returns it to "kept".
 *
 * @category schemas
 */
export const RowPlaceKind = LiteralKit(["open", "kept", "leftOut"]).pipe(
  $I.annoteSchema("RowPlaceKind", { description: "open, kept over its rivals, or left out" })
)

/**
 * The decoded value of `RowPlaceKind`.
 *
 * @category models
 */
export type RowPlaceKind = typeof RowPlaceKind.Type
/**
 * `RowPlaceKind` as it is stored.
 *
 * @category models
 */
export declare namespace RowPlaceKind {
  export type Encoded = "open" | "kept" | "leftOut"
}

class Open extends S.Opaque<Open, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("open") }).pipe($I.annoteSchema("Open", { description: "The person has not placed the row" }))
) {}

class Kept extends S.Opaque<Kept, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("kept") }).pipe(
    $I.annoteSchema("Kept", { description: "Kept over the other rows that share its key" })
  )
) {}

class LeftOut extends S.Opaque<LeftOut, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("leftOut"),
    wasKept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row had been kept before it was left out: putting it back keeps it" })
    )
  }).pipe($I.annoteSchema("LeftOut", { description: "Left out by the person" }))
) {}

/**
 * Where a row stands by the person's own word. Branch with `RowPlace.match`.
 *
 * @category schemas
 */
export const RowPlace = RowPlaceKind.mapMembers(() => Tuple.make(Open, Kept, LeftOut)).pipe(
  S.toTaggedUnion("kind"),
  $I.annoteSchema("RowPlace", { description: "Where a row stands by the person's own word" })
)

/**
 * The decoded value of `RowPlace`.
 *
 * @category models
 */
export type RowPlace = typeof RowPlace.Type
/**
 * Each case of `RowPlace`, and `RowPlace` as it is stored.
 *
 * @category models
 */
export declare namespace RowPlace {
  /** Nothing said about the row's place. */
  export type Open = Extract<RowPlace, { readonly kind: "open" }>
  /** Kept over its rivals. */
  export type Kept = Extract<RowPlace, { readonly kind: "kept" }>
  /** Left out by the person. */
  export type LeftOut = Extract<RowPlace, { readonly kind: "leftOut" }>
  export type Encoded = Open.Encoded | Kept.Encoded | LeftOut.Encoded
  export namespace Open {
    export interface Encoded {
      readonly kind: "open"
    }
  }
  export namespace Kept {
    export interface Encoded {
      readonly kind: "kept"
    }
  }
  export namespace LeftOut {
    export interface Encoded {
      readonly kind: "leftOut"
      readonly wasKept: boolean
    }
  }
}

/** Nothing said about the row's place. */
export const open: RowPlace = Open.make({ kind: "open" })
/** Kept over its rivals. */
export const kept: RowPlace = Kept.make({ kind: "kept" })
/** Left out; `wasKept` remembers a keep made before. */
export const leftOut = (wasKept: boolean): RowPlace => LeftOut.make({ kind: "leftOut", wasKept })

/**
 * The place a row returns to when it is put back: kept when it had been kept, otherwise open; a row that is not left
 * out stays where it is.
 *
 * @example putBack(leftOut(true)).kind // "kept"
 */
export const putBack: (place: RowPlace) => RowPlace = RowPlace.match({
  open: identity<RowPlace>,
  kept: identity<RowPlace>,
  leftOut: (place) => (place.wasKept ? kept : open)
})

/** True when the row is left out. */
export const isLeftOut = RowPlace.isAnyOf(["leftOut"])

/** True when the row is kept now or remembers a keep from before it was left out. */
export const remembersKeep: (place: RowPlace) => boolean = RowPlace.match({
  open: () => false,
  kept: () => true,
  leftOut: (place) => place.wasKept
})

/** True when the row is kept over its rivals (and not left out). */
export const isKept = RowPlace.isAnyOf(["kept"])
