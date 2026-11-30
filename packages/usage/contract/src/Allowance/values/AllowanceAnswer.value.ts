/**
 * What asking for a model call comes to: one call was taken, or the day's calls are used up. The `ModelAllowance`
 * gateway answers with it.
 *
 * The one thing not to break: `usedUp` carries the sentence a person reads, so nothing that gets it has to write one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Sentence } from "@inventory/kernel/Text"

import { $UsageContractId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in ModelAllowance.port.ts: the annotation reads "Allowance/ModelAllowance".
const $I = $UsageContractId.create("Allowance/ModelAllowance")

/**
 * The two answers to "may I make a model call": one was taken, or the day's are used up.
 *
 * @category schemas
 */
export const AllowanceAnswerKind = LiteralKit(["taken", "usedUp"]).pipe(
  $I.annoteSchema("AllowanceAnswerKind", { description: "A call was taken, or the day's calls are used up" })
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
  export type Encoded = "taken" | "usedUp"
}

/** One call was taken. */
export class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AllowanceAnswerKind.Enum.taken).pipe(S.annotateKey({ description: "A call taken from the allowance" }))
  }).pipe(
    S.annotateKey({ description: "One call was taken from the day's allowance: make the call" }),
    $I.annoteSchema("Taken", { description: "One call was taken from the day's allowance: make the call" })
  )
) {}

/** `Taken` on the wire. */
export declare namespace Taken {
  export interface Encoded {
    readonly kind: "taken"
  }
}

/** The day's calls are used. */
export class UsedUp extends S.Opaque<UsedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AllowanceAnswerKind.Enum.usedUp).pipe(
      S.annotateKey({ description: "A call refused because the allowance is exhausted" })
    ),
    reason: Sentence.pipe(
      S.annotateKey({ description: "That the day's calls are used and when they come back, for the person" })
    )
  }).pipe(
    S.annotateKey({ description: "The day's calls are used: the model must not be asked" }),
    $I.annoteSchema("UsedUp", { description: "The day's calls are used: the model must not be asked" })
  )
) {}

/** `UsedUp` on the wire. */
export declare namespace UsedUp {
  export interface Encoded {
    readonly kind: "usedUp"
    readonly reason: Sentence.Encoded
  }
}

/**
 * What asking for a model call comes to. Branch with `AllowanceAnswer.match`.
 *
 * @category schemas
 */
export const AllowanceAnswer = AllowanceAnswerKind.mapMembers(() => Tuple.make(Taken, UsedUp)).pipe(
  S.toTaggedUnion("kind"),
  $I.annoteSchema("AllowanceAnswer", { description: "A call was taken, or the day's calls are used up" })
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
  export type Encoded = Taken.Encoded | UsedUp.Encoded
}

/** One call was taken. */
export const taken: AllowanceAnswer = Taken.make({})
/** The day's calls are used; `reason` says so for the person. */
export const usedUp = (reason: Sentence): AllowanceAnswer => UsedUp.make({ reason })
