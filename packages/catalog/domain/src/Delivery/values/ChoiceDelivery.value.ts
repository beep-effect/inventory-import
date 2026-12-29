/**
 * How far one choice made offline has come on its way to the shared import. Every answer can be lost, late or
 * repeated, so a choice that was sent keeps what it was sent with until it is settled.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ChoiceRefusal } from "./ChoiceRefusal.value.ts"
import { FrozenCommand } from "./FrozenCommand.value.ts"
import { WithdrawalAnswer } from "./WithdrawalAnswer.value.ts"

/**
 * Unsent: it never left the device. Sent: its outcome is unknown. Cancelling: it is being withdrawn. Accepted: the
 * import has it. Cancelled: the import never will. Refused: the import said no
 *
 * @see {@link ChoiceDeliveryKind.Encoded} for the input alternatives including `"Unsent"` and `"Sent"`
 * @see {@link ChoiceDelivery} for the cases these tags distinguish
 * @category models
 */
export const ChoiceDeliveryKind = LiteralKit(["Unsent", "Sent", "Cancelling", "Accepted", "Cancelled", "Refused"]).pipe(
  $I.annotate("ChoiceDeliveryKind", {
    description:
      "Unsent: it never left the device. Sent: its outcome is unknown. Cancelling: it is being withdrawn. Accepted: the import has it. Cancelled: the import never will. Refused: the import said no"
  })
)
export type ChoiceDeliveryKind = typeof ChoiceDeliveryKind.Type
export declare namespace ChoiceDeliveryKind {
  /**
   * The encoded value of `ChoiceDeliveryKind`, written out.
   *
   * @see {@link ChoiceDeliveryKind} for the schema that distinguishes cases such as `"Unsent"` and `"Sent"`
   * @category models
   */
  export type Encoded = "Unsent" | "Sent" | "Cancelling" | "Accepted" | "Cancelled" | "Refused"
}

const sent = {
  sent: FrozenCommand.annotateKey({ description: "What was sent. Every later send repeats it" })
}

class ChoiceUnsent extends S.Opaque<ChoiceUnsent, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Unsent") }).pipe(
    $I.annotate("ChoiceUnsent", { description: "The choice never left the device, so it can be undone there alone" })
  )
) {}

class ChoiceSent extends S.Opaque<ChoiceSent, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Sent"), ...sent }).pipe(
    $I.annotate("ChoiceSent", { description: "The choice may have been recorded: no answer has settled it" })
  )
) {}

class ChoiceCancelling extends S.Opaque<ChoiceCancelling, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Cancelling"),
    ...sent,
    withdrawal: S.Struct({
      id: RequestId.annotateKey({ description: "The id every send of the withdrawal carries" }),
      answer: WithdrawalAnswer.annotateKey({ description: "What is known of the withdrawal" })
    }).annotateKey({ description: "The request that stops the choice, saved before its first send" })
  }).pipe(
    $I.annotate("ChoiceCancelling", {
      description: "The choice is being withdrawn. It may still turn out to have been recorded first"
    })
  )
) {}

class ChoiceAccepted extends S.Opaque<ChoiceAccepted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Accepted"),
    ...sent,
    change: Change.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
      description: "The change that recorded it, or 0 when the import already read that way and nothing was recorded"
    })
  }).pipe($I.annotate("ChoiceAccepted", { description: "The import has the choice" }))
) {}

class ChoiceCancelled extends S.Opaque<ChoiceCancelled, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Cancelled") }).pipe(
    $I.annotate("ChoiceCancelled", { description: "The choice was not recorded, and a late copy of it is refused" })
  )
) {}

class ChoiceRefused extends S.Opaque<ChoiceRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Refused"),
    ...sent,
    reason: ChoiceRefusal.annotateKey({ description: "Why the import refused it" })
  }).pipe(
    $I.annotate("ChoiceRefused", {
      description: "The import refused the choice. A late copy could still land until the choice is withdrawn"
    })
  )
) {}

/**
 * How one choice made offline stands with the shared import
 *
 * **Details**
 *
 * `Sent`, `Cancelling`, `Accepted` and `Refused` keep the command and its id as they were first sent.
 *
 * @see {@link ChoiceDelivery.Encoded} for the cases, including those tagged `Unsent` and `Sent`
 * @category models
 */
export const ChoiceDelivery = ChoiceDeliveryKind.mapMembers(() =>
  Tuple.make(ChoiceUnsent, ChoiceSent, ChoiceCancelling, ChoiceAccepted, ChoiceCancelled, ChoiceRefused)
).pipe(
  $I.annotate("ChoiceDelivery", { description: "How one choice made offline stands with the shared import" }),
  S.toTaggedUnion("kind")
)
export type ChoiceDelivery = typeof ChoiceDelivery.Type
export declare namespace ChoiceDelivery {
  /**
   * The `ChoiceDelivery` shape as it is encoded.
   *
   * @see {@link ChoiceDelivery} for the schema that checks the cases, including those tagged `Unsent` and `Sent`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Unsent" }
    | { readonly kind: "Sent"; readonly sent: FrozenCommand.Encoded }
    | {
        readonly kind: "Cancelling"
        readonly sent: FrozenCommand.Encoded
        readonly withdrawal: { readonly id: string; readonly answer: WithdrawalAnswer.Encoded }
      }
    | { readonly kind: "Accepted"; readonly sent: FrozenCommand.Encoded; readonly change: number }
    | { readonly kind: "Cancelled" }
    | { readonly kind: "Refused"; readonly sent: FrozenCommand.Encoded; readonly reason: ChoiceRefusal.Encoded }
}
