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

/** What a save of decisions did. */
export const DecidedKind = LiteralKit(["saved", "closed", "rematched", "moved", "itemsChanged"]).pipe($I.annotate("DecidedKind", {
  description:
    "The save was written; or nothing was, because the import was no longer open, because a column was matched again since the choices its decisions were judged against, because the draft moved on from the revision its rows that waited were compared at, or because a stored item that judgement read changed since"
}))
/** The decoded value of `DecidedKind`. */
export type DecidedKind = typeof DecidedKind.Type
/** `DecidedKind` on the wire. */
export declare namespace DecidedKind {
  export type Encoded = "saved" | "closed" | "rematched" | "moved" | "itemsChanged"
}

class DecisionsSaved extends S.Opaque<DecisionsSaved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("saved"),
    revision: S.Int.pipe(S.annotateKey({ description: "The draft's revision after the save" })),
    changed: S.Boolean.pipe(S.annotateKey({ description: "Whether this save is what moved the draft there" }))
  }).pipe($I.annotate("DecisionsSaved", { description: "The save was written, or changed nothing" }))
) {}

class DecisionsClosed extends S.Opaque<DecisionsClosed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("closed") }).pipe($I.annotate("DecisionsClosed", {
    description: "The import was no longer open: nothing was saved"
  }))
) {}

class DecisionsRematched extends S.Opaque<DecisionsRematched, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("rematched") }).pipe($I.annotate("DecisionsRematched", {
    description:
      "A column was matched again since the draft was read: its decisions were judged against choices it no longer has, and nothing was saved"
  }))
) {}

class DecisionsMoved extends S.Opaque<DecisionsMoved, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("moved") }).pipe($I.annotate("DecisionsMoved", {
    description:
      "The draft moved on from the revision the save's rows that waited were compared at (somebody saved, matched or confirmed in between): nothing was saved"
  }))
) {}

class DecisionsItemsChanged extends S.Opaque<DecisionsItemsChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("itemsChanged") }).pipe($I.annotate("DecisionsItemsChanged", {
    description:
      "A stored item the save's judgement of a Replace or Keep-stored read was edited, replaced, created or taken back since, or the import's created rows or suggestions changed: nothing was saved"
  }))
) {}

/**
 * What a save of decisions did: written (at which revision, and whether it moved the draft), or why not. Told apart
 * with `Decided.match` or its `guards`.
 */
export const Decided = DecidedKind.mapMembers(() =>
  Tuple.make(DecisionsSaved, DecisionsClosed, DecisionsRematched, DecisionsMoved, DecisionsItemsChanged)
).pipe($I.annotate("Decided", { description: "What a save of decisions did" }), S.toTaggedUnion("kind"))
/** The decoded value of `Decided`. */
export type Decided = typeof Decided.Type
/** `Decided` on the wire. */
export declare namespace Decided {
  export type Encoded =
    | { readonly kind: "saved"; readonly revision: number; readonly changed: boolean }
    | { readonly kind: "closed" }
    | { readonly kind: "rematched" }
    | { readonly kind: "moved" }
    | { readonly kind: "itemsChanged" }
}
