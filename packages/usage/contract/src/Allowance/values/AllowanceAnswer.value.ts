/**
 * What asking for a model call comes to: one call was taken, the day's calls are used up, or they could not be
 * counted (the usage model's Worker unreachable or failing). The `ModelAllowance` gateway answers with it.
 *
 * The one thing not to break: the model is asked only on `taken`, and `usedUp` and `uncounted` carry the sentence a
 * person reads, so nothing that gets them has to write one; on either the askers answer by their rules (decision of
 * 2026-12-01, "When the day's AI calls cannot be counted, the model is not asked and the rules answer").
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * A call was taken, the day's calls are used up, or they could not be counted
 *
 * **Details**
 *
 * The three answers to "may I make a model call": one was taken, the day's are used up, or they could not be
 * counted.
 *
 * @category models
 */
export const AllowanceAnswerKind = LiteralKit(["Taken", "UsedUp", "Uncounted"]).pipe(
  $I.annotate("AllowanceAnswerKind", {
    description: "A call was taken, the day's calls are used up, or they could not be counted"
  })
)

/**
 * The decoded value of `AllowanceAnswerKind`.
 *
 * @category models
 */
export type AllowanceAnswerKind = typeof AllowanceAnswerKind.Type
/**
 * `AllowanceAnswerKind` on the wire.
 *
 * @category models
 */
export declare namespace AllowanceAnswerKind {
  export type Encoded = "Taken" | "UsedUp" | "Uncounted"
}

/**
 * One call was taken from the day's allowance: make the call
 *
 * **Details**
 *
 * One call was taken.
 *
 * @category models
 */
export class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AllowanceAnswerKind.Enum.Taken).pipe(S.annotateKey({ description: "A call taken from the allowance" }))
  }).pipe(
    S.annotateKey({ description: "One call was taken from the day's allowance: make the call" }),
    $I.annotate("Taken", { description: "One call was taken from the day's allowance: make the call" })
  )
) {}

/** `Taken` on the wire. */
export declare namespace Taken {
  export interface Encoded {
    readonly kind: "Taken"
  }
}

/**
 * The day's calls are used: the model must not be asked
 *
 * **Details**
 *
 * The day's calls are used.
 *
 * @category models
 */
export class UsedUp extends S.Opaque<UsedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AllowanceAnswerKind.Enum.UsedUp).pipe(
      S.annotateKey({ description: "A call refused because the allowance is exhausted" })
    ),
    reason: Sentence.pipe(
      S.annotateKey({ description: "That the day's calls are used and when they come back, for the person" })
    )
  }).pipe(
    S.annotateKey({ description: "The day's calls are used: the model must not be asked" }),
    $I.annotate("UsedUp", { description: "The day's calls are used: the model must not be asked" })
  )
) {}

/** `UsedUp` on the wire. */
export declare namespace UsedUp {
  export interface Encoded {
    readonly kind: "UsedUp"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The day's calls could not be counted: the model must not be asked
 *
 * **Details**
 *
 * The day's calls could not be counted.
 *
 * @category models
 */
export class Uncounted extends S.Opaque<Uncounted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AllowanceAnswerKind.Enum.Uncounted).pipe(
      S.annotateKey({ description: "A call not counted because the allowance could not be reached" })
    ),
    reason: Sentence.pipe(S.annotateKey({ description: "That the calls could not be counted, for the person" }))
  }).pipe(
    S.annotateKey({ description: "The day's calls could not be counted: the model must not be asked" }),
    $I.annotate("Uncounted", { description: "The day's calls could not be counted: the model must not be asked" })
  )
) {}

/** `Uncounted` on the wire. */
export declare namespace Uncounted {
  export interface Encoded {
    readonly kind: "Uncounted"
    readonly reason: Sentence.Encoded
  }
}

/**
 * A call was taken, the day's calls are used up, or they could not be counted
 *
 * **Details**
 *
 * What asking for a model call comes to. Branch with `AllowanceAnswer.match`.
 *
 * @category models
 */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp, Uncounted)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("AllowanceAnswer", {
    description: "A call was taken, the day's calls are used up, or they could not be counted"
  })
)

/**
 * The decoded value of `AllowanceAnswer`.
 *
 * @category models
 */
export type AllowanceAnswer = typeof AllowanceAnswer.Type
/**
 * `AllowanceAnswer` on the wire.
 *
 * @category models
 */
export declare namespace AllowanceAnswer {
  export type Encoded = Taken.Encoded | UsedUp.Encoded | Uncounted.Encoded
}

/** One call was taken. */
export const taken: AllowanceAnswer = Taken.make({})
/** The day's calls are used; `reason` says so for the person. */
export const usedUp = (reason: Sentence): AllowanceAnswer => UsedUp.make({ reason })
/** The day's calls could not be counted; `reason` says so for the person. */
export const uncounted = (reason: Sentence): AllowanceAnswer => Uncounted.make({ reason })
