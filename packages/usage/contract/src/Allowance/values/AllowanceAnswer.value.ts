/**
 * What asking for a model call comes to: one call was taken, the day's calls are used up, or they could not be
 * counted (the usage model's Worker unreachable or failing). The `ModelAllowance` gateway answers with it.
 *
 * **Details**
 *
 * The one thing not to break: the model is asked only on `taken`, and `usedUp` and `uncounted` carry the sentence a
 * person reads. On either refusal, a caller with a rules-based path uses it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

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

export type AllowanceAnswerKind = typeof AllowanceAnswerKind.Type
export declare namespace AllowanceAnswerKind {
  /**
   * The three outcomes sent back when a caller asks to take a call.
   *
   * @category models
   */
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

export declare namespace Taken {
  /**
   * A call was counted and the caller can continue.
   *
   * @category models
   */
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

export declare namespace UsedUp {
  /**
   * No call remains today, with a sentence explaining when the allowance resets.
   *
   * @category models
   */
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

export declare namespace Uncounted {
  /**
   * The allowance could not be read or updated, with an explanation for the caller.
   *
   * @category models
   */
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
 * decision: 2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer
 *
 * @category models
 */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp, Uncounted)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("AllowanceAnswer", {
    description: "A call was taken, the day's calls are used up, or they could not be counted"
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type AllowanceAnswer = typeof AllowanceAnswer.Type
export declare namespace AllowanceAnswer {
  /**
   * The allowance service's answer as sent over its boundary.
   *
   * @category models
   */
  export type Encoded = Taken.Encoded | UsedUp.Encoded | Uncounted.Encoded
}

/**
 * One call was taken.
 *
 * @category constructors
 */
export const taken: AllowanceAnswer = Taken.make({})
/**
 * The day's calls are used; `reason` says so for the person.
 *
 * @category constructors
 */
export const usedUp = (reason: Sentence): AllowanceAnswer => UsedUp.make({ reason })
/**
 * The day's calls could not be counted; `reason` says so for the person.
 *
 * @category constructors
 */
export const uncounted = (reason: Sentence): AllowanceAnswer => Uncounted.make({ reason })
