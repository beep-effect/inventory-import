/**
 * What a confirm's write did, with its four makers: confirmed the import, or why nothing was written.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The confirm was written; or nothing was, because the import was no longer open, because its draft had moved on from the revision the confirm was made on, or because a stored item its judgement read changed since
 *
 * **Details**
 *
 * What a confirm's write did.
 *
 * @see {@link ConfirmedKind.Encoded} for the input alternatives including `"Confirmed"` and `"Closed"`
 * @category models
 */
export const ConfirmedKind = LiteralKit(["Confirmed", "Closed", "Moved", "ItemsChanged"]).pipe(
  $I.annotate("ConfirmedKind", {
    description:
      "The confirm was written; or nothing was, because the import was no longer open, because its draft had moved on from the revision the confirm was made on, or because a stored item its judgement read changed since"
  })
)
export type ConfirmedKind = typeof ConfirmedKind.Type
export declare namespace ConfirmedKind {
  /**
   * The `ConfirmedKind` shape as it is encoded.
   *
   * @see {@link ConfirmedKind} for the schema that distinguishes the cases including `"Confirmed"` and `"Closed"`
   * @category models
   */
  export type Encoded = "Confirmed" | "Closed" | "Moved" | "ItemsChanged"
}

class ConfirmWritten extends S.Opaque<ConfirmWritten, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Confirmed") }).pipe(
    $I.annotate("ConfirmWritten", {
      description: "This write confirmed the import"
    })
  )
) {}

class ConfirmClosed extends S.Opaque<ConfirmClosed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Closed") }).pipe(
    $I.annotate("ConfirmClosed", {
      description: "Another confirm won, or the import was not open: nothing was written"
    })
  )
) {}

class ConfirmMoved extends S.Opaque<ConfirmMoved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Moved"),
    revision: S.Int.pipe(S.annotateKey({ description: "The draft's revision now" }))
  }).pipe(
    $I.annotate("ConfirmMoved", {
      description: "The draft is open at another revision than the confirm was made on: nothing was written"
    })
  )
) {}

class ConfirmItemsChanged extends S.Opaque<ConfirmItemsChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("ItemsChanged") }).pipe(
    $I.annotate("ConfirmItemsChanged", {
      description:
        "A stored item the confirm's judgement read was edited, replaced, created or taken back since, or the import's created rows or suggestions changed: nothing was written, and the confirm is judged again"
    })
  )
) {}

/**
 * Whether a confirm's write confirmed the import
 *
 * **Details**
 *
 * Whether a confirm's write was the one that confirmed the import. Told apart with `Confirmed.match` or its `guards`:
 * the description is given before `S.toTaggedUnion`, since annotating after it rebuilds the union without them.
 *
 * @see {@link Confirmed.Encoded} for the cases tagged `Confirmed` and `Closed` among others
 * @category models
 */
export const Confirmed = ConfirmedKind.mapMembers(() =>
  Tuple.make(ConfirmWritten, ConfirmClosed, ConfirmMoved, ConfirmItemsChanged)
).pipe(
  $I.annotate("Confirmed", { description: "Whether a confirm's write confirmed the import" }),
  S.toTaggedUnion("kind")
)
export type Confirmed = typeof Confirmed.Type
export declare namespace Confirmed {
  /**
   * The `Confirmed` shape as it is encoded.
   *
   * @see {@link Confirmed} for the schema that checks the cases tagged `Confirmed` and `Closed` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Confirmed" }
    | { readonly kind: "Closed" }
    | { readonly kind: "Moved"; readonly revision: number }
    | { readonly kind: "ItemsChanged" }
}
