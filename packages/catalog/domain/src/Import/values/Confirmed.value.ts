/**
 * What a confirm's write did, with its four makers: confirmed the import, or why nothing was written.
 *
 * @packageDocumentation
 */
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as Tuple from "effect/Tuple"
import * as S from "effect/Schema"

/** What a confirm's write did. */
export const ConfirmedKind = LiteralKit(["confirmed", "closed", "moved", "itemsChanged"]).annotate({
  identifier: "ConfirmedKind",
  description:
    "The confirm was written; or nothing was, because the import was no longer open, because its draft had moved on from the revision the confirm was made on, or because a stored item its judgement read changed since"
})
/** The decoded value of `ConfirmedKind`. */
export type ConfirmedKind = typeof ConfirmedKind.Type
/** `ConfirmedKind` as it is encoded. */
export declare namespace ConfirmedKind {
  export type Encoded = "confirmed" | "closed" | "moved" | "itemsChanged"
}

class ConfirmWritten extends S.Opaque<ConfirmWritten, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("confirmed") }).annotate({
    identifier: "ConfirmWritten",
    description: "This write confirmed the import"
  })
) {}

class ConfirmClosed extends S.Opaque<ConfirmClosed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("closed") }).annotate({
    identifier: "ConfirmClosed",
    description: "Another confirm won, or the import was not open: nothing was written"
  })
) {}

class ConfirmMoved extends S.Opaque<ConfirmMoved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("moved"),
    revision: S.Int.pipe(S.annotateKey({ description: "The draft's revision now" }))
  }).annotate({
    identifier: "ConfirmMoved",
    description: "The draft is open at another revision than the confirm was made on: nothing was written"
  })
) {}

class ConfirmItemsChanged extends S.Opaque<ConfirmItemsChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("itemsChanged") }).annotate({
    identifier: "ConfirmItemsChanged",
    description:
      "A stored item the confirm's judgement read was edited, replaced, created or taken back since, or the import's created rows or suggestions changed: nothing was written, and the confirm is judged again"
  })
) {}

/**
 * Whether a confirm's write was the one that confirmed the import. Told apart with `Confirmed.match` or its `guards`:
 * the description is given before `S.toTaggedUnion`, since annotating after it rebuilds the union without them.
 */
export const Confirmed = ConfirmedKind.mapMembers(() =>
  Tuple.make(ConfirmWritten, ConfirmClosed, ConfirmMoved, ConfirmItemsChanged)
).pipe(
  S.annotate({ identifier: "Confirmed", description: "Whether a confirm's write confirmed the import" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `Confirmed`. */
export type Confirmed = typeof Confirmed.Type
/** `Confirmed` as it is encoded. */
export declare namespace Confirmed {
  export type Encoded =
    | { readonly kind: "confirmed" }
    | { readonly kind: "closed" }
    | { readonly kind: "moved"; readonly revision: number }
    | { readonly kind: "itemsChanged" }
}
/** This write confirmed the import. */
export const confirmWritten: Confirmed = ConfirmWritten.make({})
/** The import was no longer open: nothing was written. */
export const confirmClosed: Confirmed = ConfirmClosed.make({})
/** The draft had moved on to `revision`: nothing was written. */
export const confirmMoved = (revision: number): Confirmed => ConfirmMoved.make({ revision })
/** A stored item, created row or suggestion the confirm's judgement read changed since: nothing was written. */
export const confirmItemsChanged: Confirmed = ConfirmItemsChanged.make({})
