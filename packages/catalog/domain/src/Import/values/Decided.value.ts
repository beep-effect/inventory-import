/**
 * What a save of decisions did, with its five makers: written (at which revision, and whether it moved the draft), or
 * why nothing was saved.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The save was written; or nothing was, because the import was no longer open, because a column was matched again since the choices its decisions were judged against, because the draft moved on from the revision its rows that waited were compared at, or because a stored item that judgement read changed since
 *
 * **Details**
 *
 * What a save of decisions did.
 *
 * @category models
 */
export const DecidedKind = LiteralKit(["Saved", "Closed", "Rematched", "Moved", "ItemsChanged"]).pipe(
  $I.annotate("DecidedKind", {
    description:
      "The save was written; or nothing was, because the import was no longer open, because a column was matched again since the choices its decisions were judged against, because the draft moved on from the revision its rows that waited were compared at, or because a stored item that judgement read changed since"
  })
)
export type DecidedKind = typeof DecidedKind.Type
export declare namespace DecidedKind {
  /**
   * The `DecidedKind` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Saved" | "Closed" | "Rematched" | "Moved" | "ItemsChanged"
}

class DecisionsSaved extends S.Opaque<DecisionsSaved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Saved"),
    revision: S.Int.pipe(S.annotateKey({ description: "The draft's revision after the save" })),
    changed: S.Boolean.pipe(S.annotateKey({ description: "Whether this save is what moved the draft there" }))
  }).pipe($I.annotate("DecisionsSaved", { description: "The save was written, or changed nothing" }))
) {}

class DecisionsClosed extends S.Opaque<DecisionsClosed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Closed") }).pipe(
    $I.annotate("DecisionsClosed", {
      description: "The import was no longer open: nothing was saved"
    })
  )
) {}

class DecisionsRematched extends S.Opaque<DecisionsRematched, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Rematched") }).pipe(
    $I.annotate("DecisionsRematched", {
      description:
        "A column was matched again since the draft was read: its decisions were judged against choices it no longer has, and nothing was saved"
    })
  )
) {}

class DecisionsMoved extends S.Opaque<DecisionsMoved, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Moved") }).pipe(
    $I.annotate("DecisionsMoved", {
      description:
        "The draft moved on from the revision the save's rows that waited were compared at (somebody saved, matched or confirmed in between): nothing was saved"
    })
  )
) {}

class DecisionsItemsChanged extends S.Opaque<DecisionsItemsChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("ItemsChanged") }).pipe(
    $I.annotate("DecisionsItemsChanged", {
      description:
        "A stored item the save's judgement of a Replace or Keep-stored read was edited, replaced, created or taken back since, or the import's created rows or suggestions changed: nothing was saved"
    })
  )
) {}

/**
 * What a save of decisions did
 *
 * **Details**
 *
 * What a save of decisions did: written (at which revision, and whether it moved the draft), or why not. Told apart
 * with `Decided.match` or its `guards`.
 *
 * @category models
 */
export const Decided = DecidedKind.mapMembers(() =>
  Tuple.make(DecisionsSaved, DecisionsClosed, DecisionsRematched, DecisionsMoved, DecisionsItemsChanged)
).pipe($I.annotate("Decided", { description: "What a save of decisions did" }), S.toTaggedUnion("kind"))
export type Decided = typeof Decided.Type
export declare namespace Decided {
  /**
   * The `Decided` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Saved"; readonly revision: number; readonly changed: boolean }
    | { readonly kind: "Closed" }
    | { readonly kind: "Rematched" }
    | { readonly kind: "Moved" }
    | { readonly kind: "ItemsChanged" }
}
