/**
 * Where a row stands by the person's own word, the three places it can be in, and what is worked out of one. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * open, kept over its rivals, or left out
 *
 * **Details**
 *
 * Where a row stands by the person's own word: open (nothing said), kept over the rows that share its key, or left
 * out. A left-out row remembers whether it had been kept, so putting it back returns it to "Kept".
 *
 * @category models
 */
export const RowPlaceKind = LiteralKit(["Open", "Kept", "LeftOut"]).pipe(
  $I.annotate("RowPlaceKind", { description: "open, kept over its rivals, or left out" })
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
  /**
   * The encoded form accepted by the `RowPlaceKind` schema, with `brand`.
   *
   * @category models
   */
  export type Encoded = "Open" | "Kept" | "LeftOut"
}

class Open extends S.Opaque<Open, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Open") }).pipe($I.annotate("Open", { description: "The person has not placed the row" }))
) {}

class Kept extends S.Opaque<Kept, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Kept") }).pipe(
    $I.annotate("Kept", { description: "Kept over the other rows that share its key" })
  )
) {}

class LeftOut extends S.Opaque<LeftOut, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("LeftOut"),
    wasKept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row had been kept before it was left out: putting it back keeps it" })
    )
  }).pipe($I.annotate("LeftOut", { description: "Left out by the person" }))
) {}

/**
 * Where a row stands by the person's own word
 *
 * **Details**
 *
 * Where a row stands by the person's own word. Branch with `RowPlace.match`.
 *
 * @category models
 */
export const RowPlace = RowPlaceKind.mapMembers(() => Tuple.make(Open, Kept, LeftOut)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RowPlace", { description: "Where a row stands by the person's own word" })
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
  export type Open = Extract<RowPlace, { readonly kind: "Open" }>
  /** Kept over its rivals. */
  export type Kept = Extract<RowPlace, { readonly kind: "Kept" }>
  /** Left out by the person. */
  export type LeftOut = Extract<RowPlace, { readonly kind: "LeftOut" }>
  /**
   * The encoded form accepted by the `RowPlace` schema.
   *
   * @category models
   */
  export type Encoded = Open.Encoded | Kept.Encoded | LeftOut.Encoded
  export namespace Open {
    /**
     * The `Open` case of `RowPlace` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Open"
    }
  }
  export namespace Kept {
    /**
     * The `Kept` case of `RowPlace` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Kept"
    }
  }
  export namespace LeftOut {
    /**
     * The `LeftOut` case of `RowPlace` in its serialized form, with `wasKept`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "LeftOut"
      readonly wasKept: boolean
    }
  }
}

/** Nothing said about the row's place. */
export const open: RowPlace = Open.make({ kind: "Open" })
/** Kept over its rivals. */
export const kept: RowPlace = Kept.make({ kind: "Kept" })
/** Left out; `wasKept` remembers a keep made before. */
export const leftOut = (wasKept: boolean): RowPlace => LeftOut.make({ kind: "LeftOut", wasKept })

/**
 * The place a row returns to when it is put back: kept when it had been kept, otherwise open; a row that is not left
 * out stays where it is.
 *
 * **Example** (Restoring the previous state of a kept row)
 *
 * ```ts
 * import { leftOut } from "@inventory/review/Draft/values/RowPlace.value"
 * import { putBack } from "@inventory/review/Draft/values/RowPlace.value"
 *
 * putBack(leftOut(true)).kind // => "Kept"
 * ```
 */
export const putBack: (place: RowPlace) => RowPlace = RowPlace.match({
  Open: identity<RowPlace>,
  Kept: identity<RowPlace>,
  LeftOut: (place) => (place.wasKept ? kept : open)
})

/** True when the row is left out. */
export const isLeftOut = RowPlace.isAnyOf(["LeftOut"])

/** True when the row is kept now or remembers a keep from before it was left out. */
export const remembersKeep: (place: RowPlace) => boolean = RowPlace.match({
  Open: () => false,
  Kept: () => true,
  LeftOut: (place) => place.wasKept
})

/** True when the row is kept over its rivals (and not left out). */
export const isKept = RowPlace.isAnyOf(["Kept"])
