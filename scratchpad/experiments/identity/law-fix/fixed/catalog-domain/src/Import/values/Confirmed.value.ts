/**
 * What a confirm's write did, with its four makers: confirmed the import, or why nothing was written.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** What a confirm's write did. */
export const ConfirmedKind = LiteralKit(["confirmed", "closed", "moved", "itemsChanged"]).pipe($I.annotate("ConfirmedKind", {
  description:
    "The confirm was written; or nothing was, because the import was no longer open, because its draft had moved on from the revision the confirm was made on, or because a stored item its judgement read changed since"
}))
/** The decoded value of `ConfirmedKind`. */
export type ConfirmedKind = typeof ConfirmedKind.Type
/** `ConfirmedKind` on the wire. */
export declare namespace ConfirmedKind {
  export type Encoded = "confirmed" | "closed" | "moved" | "itemsChanged"
}

class ConfirmWritten extends S.Opaque<ConfirmWritten, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("confirmed") }).pipe($I.annotate("ConfirmWritten", {
    description: "This write confirmed the import"
  }))
) {}

class ConfirmClosed extends S.Opaque<ConfirmClosed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("closed") }).pipe($I.annotate("ConfirmClosed", {
    description: "Another confirm won, or the import was not open: nothing was written"
  }))
) {}

class ConfirmMoved extends S.Opaque<ConfirmMoved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("moved"),
    revision: S.Int.pipe(S.annotateKey({ description: "The draft's revision now" }))
  }).pipe($I.annotate("ConfirmMoved", {
    description: "The draft is open at another revision than the confirm was made on: nothing was written"
  }))
) {}

class ConfirmItemsChanged extends S.Opaque<ConfirmItemsChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("itemsChanged") }).pipe($I.annotate("ConfirmItemsChanged", {
    description:
      "A stored item the confirm's judgement read was edited, replaced, created or taken back since, or the import's created rows or suggestions changed: nothing was written, and the confirm is judged again"
  }))
) {}

/**
 * Whether a confirm's write was the one that confirmed the import. Told apart with `Confirmed.match` or its `guards`:
 * the description is given before `S.toTaggedUnion`, since annotating after it rebuilds the union without them.
 */
export const Confirmed = ConfirmedKind.mapMembers(() =>
  Tuple.make(ConfirmWritten, ConfirmClosed, ConfirmMoved, ConfirmItemsChanged)
).pipe(
  $I.annotate("Confirmed", { description: "Whether a confirm's write confirmed the import" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `Confirmed`. */
export type Confirmed = typeof Confirmed.Type
/** `Confirmed` on the wire. */
export declare namespace Confirmed {
  export type Encoded =
    | { readonly kind: "confirmed" }
    | { readonly kind: "closed" }
    | { readonly kind: "moved"; readonly revision: number }
    | { readonly kind: "itemsChanged" }
}
