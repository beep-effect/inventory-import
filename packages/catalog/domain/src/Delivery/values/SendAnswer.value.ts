/**
 * What the import said to a command sent for a choice. Every case settles something: a lost answer, an ended session
 * and a role that is too low are failures of the send, and none of them is an answer.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ChoiceRefusal } from "./ChoiceRefusal.value.ts"

/**
 * Recorded: the import has the choice. Refused: the model's rules said no. Withdrawn: it was stopped before it was
 * recorded
 *
 * @see {@link SendAnswerKind.Encoded} for the input alternatives including `"Recorded"` and `"Refused"`
 * @see {@link SendAnswer} for the cases these tags distinguish
 * @category models
 */
export const SendAnswerKind = LiteralKit(["Recorded", "Refused", "Withdrawn"]).pipe(
  $I.annotate("SendAnswerKind", {
    description:
      "Recorded: the import has the choice. Refused: the model's rules said no. Withdrawn: it was stopped before it was recorded"
  })
)
export type SendAnswerKind = typeof SendAnswerKind.Type
export declare namespace SendAnswerKind {
  /**
   * The encoded value of `SendAnswerKind`, written out.
   *
   * @see {@link SendAnswerKind} for the schema that distinguishes cases such as `"Recorded"` and `"Refused"`
   * @category models
   */
  export type Encoded = "Recorded" | "Refused" | "Withdrawn"
}

class SendRecorded extends S.Opaque<SendRecorded, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Recorded"),
    change: Change.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({
        description: "The change that recorded it, or 0 when the import already read that way and nothing was recorded"
      })
    )
  }).pipe(
    $I.annotate("SendRecorded", { description: "The import has the choice. A repeated send is answered the same" })
  )
) {}

class SendRefused extends S.Opaque<SendRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Refused"),
    reason: ChoiceRefusal.annotateKey({ description: "Why the import refused it" })
  }).pipe($I.annotate("SendRefused", { description: "The model's rules refused the command, and recorded nothing" }))
) {}

class SendWithdrawn extends S.Opaque<SendWithdrawn, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Withdrawn") }).pipe(
    $I.annotate("SendWithdrawn", { description: "The choice was withdrawn before it was recorded, and never will be" })
  )
) {}

/**
 * What the import answered to a command sent for a choice
 *
 * @see {@link SendAnswer.Encoded} for the cases tagged `Recorded`, `Refused` and `Withdrawn`
 * @category models
 */
export const SendAnswer = SendAnswerKind.mapMembers(() => Tuple.make(SendRecorded, SendRefused, SendWithdrawn)).pipe(
  $I.annotate("SendAnswer", { description: "What the import answered to a command sent for a choice" }),
  S.toTaggedUnion("kind")
)
export type SendAnswer = typeof SendAnswer.Type
export declare namespace SendAnswer {
  /**
   * The `SendAnswer` shape as it is encoded.
   *
   * @see {@link SendAnswer} for the schema that checks the cases tagged `Recorded`, `Refused` and `Withdrawn`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Recorded"; readonly change: number }
    | { readonly kind: "Refused"; readonly reason: ChoiceRefusal.Encoded }
    | { readonly kind: "Withdrawn" }
}
