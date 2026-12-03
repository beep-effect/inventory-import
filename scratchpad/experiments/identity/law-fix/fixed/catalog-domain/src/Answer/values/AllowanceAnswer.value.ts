/**
 * Whether a model call was taken from the day's allowance, as the catalog reads it, with its makers. The one thing not
 * to break: a call is taken before a model is asked, so the model is asked only on `taken`; on `usedUp` and
 * `uncounted` the rules answer.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** The three answers to taking a call. */
export const AllowanceAnswerKind = LiteralKit(["taken", "usedUp", "uncounted"]).pipe($I.annotate("CatalogAllowanceAnswerKind", {
  description: "A call was taken, the day's calls are used, or they could not be counted"
}))
/** The decoded value of `AllowanceAnswerKind`. */
export type AllowanceAnswerKind = typeof AllowanceAnswerKind.Type
/** `AllowanceAnswerKind` on the wire. */
export declare namespace AllowanceAnswerKind {
  export type Encoded = "taken" | "usedUp" | "uncounted"
}

class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("taken") }).pipe($I.annotate("CatalogAllowanceTaken", {
    description: "One call was taken from the day's allowance"
  }))
) {}

class UsedUp extends S.Opaque<UsedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("usedUp"),
    reason: S.String.pipe(
      S.annotateKey({ description: "That the day's calls are used, in the words an answer begins with" })
    )
  }).pipe($I.annotate("CatalogAllowanceUsedUp", { description: "The day's calls are used: the rules answer" }))
) {}

class Uncounted extends S.Opaque<Uncounted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("uncounted"),
    reason: S.String.pipe(S.annotateKey({ description: "That the calls could not be counted, as a whole sentence" }))
  }).pipe($I.annotate("CatalogAllowanceUncounted", {
    description: "The day's calls could not be counted: the rules answer"
  }))
) {}

/** Whether a call was taken: the catalog's own union of the usage context's three cases. */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp, Uncounted)).pipe(
  $I.annotate("CatalogAllowanceAnswer", { description: "Whether a model call was taken" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `AllowanceAnswer`. */
export type AllowanceAnswer = typeof AllowanceAnswer.Type
/** `AllowanceAnswer` on the wire. */
export declare namespace AllowanceAnswer {
  export type Encoded =
    | { readonly kind: "taken" }
    | { readonly kind: "usedUp"; readonly reason: string }
    | { readonly kind: "uncounted"; readonly reason: string }
}

/** A call was taken. */
export const taken: AllowanceAnswer = Taken.make({})
/** The day's calls are used; `reason` says so. */
export const usedUp = (reason: string): AllowanceAnswer => UsedUp.make({ reason })
/** The day's calls could not be counted; `reason` says so, a whole sentence. */
export const uncounted = (reason: string): AllowanceAnswer => Uncounted.make({ reason })
