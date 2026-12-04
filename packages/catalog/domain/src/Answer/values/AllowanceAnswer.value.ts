/**
 * Whether a model call was taken from the day's allowance, as the catalog reads it, with its makers. The one thing not
 * to break: a call is taken before a model is asked, so the model is asked only on `Taken`; on `usedUp` and
 * `uncounted` the rules answer.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * A call was taken, the day's calls are used, or they could not be counted
 *
 * **Details**
 *
 * The three answers to taking a call.
 *
 * @category models
 */
export const AllowanceAnswerKind = LiteralKit(["Taken", "UsedUp", "Uncounted"]).annotate({
  identifier: "CatalogAllowanceAnswerKind",
  description: "A call was taken, the day's calls are used, or they could not be counted"
})
export type AllowanceAnswerKind = typeof AllowanceAnswerKind.Type
export declare namespace AllowanceAnswerKind {
  /**
   * The `AllowanceAnswerKind` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Taken" | "UsedUp" | "Uncounted"
}

class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Taken") }).annotate({
    identifier: "CatalogAllowanceTaken",
    description: "One call was taken from the day's allowance"
  })
) {}

class UsedUp extends S.Opaque<UsedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("UsedUp"),
    dailyCalls: S.OptionFromOptionalKey(S.Natural.check(S.isGreaterThan(0))).annotateKey({
      description: "The daily call limit, when the allowance reports it"
    }),
    reason: S.String.pipe(
      S.annotateKey({ description: "That the day's calls are used, in the words an answer begins with" })
    )
  }).annotate({ identifier: "CatalogAllowanceUsedUp", description: "The day's calls are used: the rules answer" })
) {}

class Uncounted extends S.Opaque<Uncounted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Uncounted"),
    reason: S.String.pipe(S.annotateKey({ description: "That the calls could not be counted, as a whole sentence" }))
  }).annotate({
    identifier: "CatalogAllowanceUncounted",
    description: "The day's calls could not be counted: the rules answer"
  })
) {}

/**
 * Whether a model call was taken
 *
 * **Details**
 *
 * Whether a call was taken: the catalog's own union of the usage context's three cases.
 *
 * @category models
 */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp, Uncounted)).pipe(
  S.annotate({ identifier: "CatalogAllowanceAnswer", description: "Whether a model call was taken" }),
  S.toTaggedUnion("kind")
)
export type AllowanceAnswer = typeof AllowanceAnswer.Type
export declare namespace AllowanceAnswer {
  /**
   * The `AllowanceAnswer` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Taken" }
    | { readonly kind: "UsedUp"; readonly reason: string; readonly dailyCalls?: number }
    | { readonly kind: "Uncounted"; readonly reason: string }
}

/**
 * A call was taken.
 *
 * @category constructors
 */
export const taken: AllowanceAnswer = Taken.make({})
/**
 * The day's calls are used; `reason` says so.
 *
 * @category constructors
 */
export const usedUp = (input: { readonly reason: string; readonly dailyCalls: number }): AllowanceAnswer =>
  UsedUp.make({ reason: input.reason, dailyCalls: O.some(input.dailyCalls) })
/**
 * The day's calls could not be counted; `reason` says so, a whole sentence.
 *
 * @category constructors
 */
export const uncounted = (reason: string): AllowanceAnswer => Uncounted.make({ reason })
