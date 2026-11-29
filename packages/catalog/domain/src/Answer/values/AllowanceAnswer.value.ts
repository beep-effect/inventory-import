/**
 * Whether a model call was taken from the day's allowance, as the catalog reads it, with its two makers. The one thing
 * not to break: a call is taken before a model is asked, so `usedUp` is the only answer that lets the rules answer.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** The two answers to taking a call. */
export const AllowanceAnswerKind = LiteralKit(["taken", "usedUp"]).annotate({
  identifier: "CatalogAllowanceAnswerKind",
  description: "A call was taken, or the day's calls are used"
})
/** The decoded value of `AllowanceAnswerKind`. */
export type AllowanceAnswerKind = typeof AllowanceAnswerKind.Type
/** `AllowanceAnswerKind` on the wire. */
export declare namespace AllowanceAnswerKind {
  export type Encoded = "taken" | "usedUp"
}

class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("taken") }).annotate({
    identifier: "CatalogAllowanceTaken",
    description: "One call was taken from the day's allowance"
  })
) {}

class UsedUp extends S.Opaque<UsedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("usedUp"),
    reason: S.String.pipe(
      S.annotateKey({ description: "That the day's calls are used, in the words an answer begins with" })
    )
  }).annotate({ identifier: "CatalogAllowanceUsedUp", description: "The day's calls are used: the rules answer" })
) {}

/** Whether a call was taken: the catalog's own union of the access context's two cases. */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp)).pipe(
  S.annotate({ identifier: "CatalogAllowanceAnswer", description: "Whether a model call was taken" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `AllowanceAnswer`. */
export type AllowanceAnswer = typeof AllowanceAnswer.Type
/** `AllowanceAnswer` on the wire. */
export declare namespace AllowanceAnswer {
  export type Encoded = { readonly kind: "taken" } | { readonly kind: "usedUp"; readonly reason: string }
}

/** A call was taken. */
export const taken: AllowanceAnswer = Taken.make({})
/** The day's calls are used; `reason` says so. */
export const usedUp = (reason: string): AllowanceAnswer => UsedUp.make({ reason })
