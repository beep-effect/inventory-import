/**
 * What a save of decisions did, with its five makers: written (at which revision, and whether it moved the draft), or
 * why nothing was saved.
 *
 * @packageDocumentation
 */
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as Tuple from "effect/Tuple"
import * as S from "effect/Schema"

/** What a save of decisions did. */
export const DecidedKind = LiteralKit(["saved", "closed", "rematched", "moved", "itemsChanged"]).annotate({
  identifier: "DecidedKind",
  description:
    "The save was written; or nothing was, because the import was no longer open, because a column was matched again since the choices its decisions were judged against, because the draft moved on from the revision its rows that waited were compared at, or because a stored item that judgement read changed since"
})
/** The decoded value of `DecidedKind`. */
export type DecidedKind = typeof DecidedKind.Type
/** `DecidedKind` as it is encoded. */
export declare namespace DecidedKind {
  export type Encoded = "saved" | "closed" | "rematched" | "moved" | "itemsChanged"
}

class DecisionsSaved extends S.Opaque<DecisionsSaved, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("saved"),
    revision: S.Int.pipe(S.annotateKey({ description: "The draft's revision after the save" })),
    changed: S.Boolean.pipe(S.annotateKey({ description: "Whether this save is what moved the draft there" }))
  }).annotate({ identifier: "DecisionsSaved", description: "The save was written, or changed nothing" })
) {}

class DecisionsClosed extends S.Opaque<DecisionsClosed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("closed") }).annotate({
    identifier: "DecisionsClosed",
    description: "The import was no longer open: nothing was saved"
  })
) {}

class DecisionsRematched extends S.Opaque<DecisionsRematched, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("rematched") }).annotate({
    identifier: "DecisionsRematched",
    description:
      "A column was matched again since the draft was read: its decisions were judged against choices it no longer has, and nothing was saved"
  })
) {}

class DecisionsMoved extends S.Opaque<DecisionsMoved, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("moved") }).annotate({
    identifier: "DecisionsMoved",
    description:
      "The draft moved on from the revision the save's rows that waited were compared at (somebody saved, matched or confirmed in between): nothing was saved"
  })
) {}

class DecisionsItemsChanged extends S.Opaque<DecisionsItemsChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("itemsChanged") }).annotate({
    identifier: "DecisionsItemsChanged",
    description:
      "A stored item the save's judgement of a Replace or Keep-stored read was edited, replaced, created or taken back since, or the import's created rows or suggestions changed: nothing was saved"
  })
) {}

/**
 * What a save of decisions did: written (at which revision, and whether it moved the draft), or why not. Told apart
 * with `Decided.match` or its `guards`.
 */
export const Decided = DecidedKind.mapMembers(() =>
  Tuple.make(DecisionsSaved, DecisionsClosed, DecisionsRematched, DecisionsMoved, DecisionsItemsChanged)
).pipe(S.annotate({ identifier: "Decided", description: "What a save of decisions did" }), S.toTaggedUnion("kind"))
/** The decoded value of `Decided`. */
export type Decided = typeof Decided.Type
/** `Decided` as it is encoded. */
export declare namespace Decided {
  export type Encoded =
    | { readonly kind: "saved"; readonly revision: number; readonly changed: boolean }
    | { readonly kind: "closed" }
    | { readonly kind: "rematched" }
    | { readonly kind: "moved" }
    | { readonly kind: "itemsChanged" }
}
/** The save was written at `revision`; `changed` says whether it is what moved the draft there. */
export const decisionsSaved = (saved: { readonly revision: number; readonly changed: boolean }): Decided =>
  DecisionsSaved.make(saved)
/** The import was no longer open: nothing was saved. */
export const decisionsClosed: Decided = DecisionsClosed.make({})
/** A column was matched again since the draft was read: nothing was saved. */
export const decisionsRematched: Decided = DecisionsRematched.make({})
/** The draft moved on from the revision the save's rows that waited were compared at: nothing was saved. */
export const decisionsMoved: Decided = DecisionsMoved.make({})
/** A stored item, created row or suggestion the save's judgement read changed since: nothing was saved. */
export const decisionsItemsChanged: Decided = DecisionsItemsChanged.make({})
