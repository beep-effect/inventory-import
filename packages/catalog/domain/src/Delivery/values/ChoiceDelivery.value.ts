/**
 * How far one choice made offline has come on its way to the shared import. Every answer can be lost, late or
 * repeated, so a choice that was sent keeps what it was sent with until it is settled.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ChoiceHold, ShownImport } from "./ChoiceHold.value.ts"
import { ChoiceRefusal } from "./ChoiceRefusal.value.ts"
import { FrozenCommand } from "./FrozenCommand.value.ts"
import { WithdrawalAnswer } from "./WithdrawalAnswer.value.ts"

/**
 * Unsent: it never left the device. Sent: its outcome is unknown. Cancelling: it is being withdrawn. Accepted: the
 * import has it. TakeBackOwed: the import has it and it has to be taken back. TakeBackSent: the outcome of that is
 * unknown. TakenBack: the import no longer holds it. Cancelled: the import never will. Refused: the import said no.
 * Dropped: the import was confirmed before the choice, or its take-back, reached it
 *
 * @see {@link ChoiceDeliveryKind.Encoded} for the input alternatives including `"Unsent"` and `"Sent"`
 * @see {@link ChoiceDelivery} for the cases these tags distinguish
 * @category models
 */
export const ChoiceDeliveryKind = LiteralKit([
  "Unsent",
  "Sent",
  "Cancelling",
  "Accepted",
  "TakeBackOwed",
  "TakeBackSent",
  "TakenBack",
  "Cancelled",
  "Refused",
  "Dropped"
]).pipe(
  $I.annotate("ChoiceDeliveryKind", {
    description:
      "Unsent: it never left the device. Sent: its outcome is unknown. Cancelling: it is being withdrawn. Accepted: the import has it. TakeBackOwed: the import has it and it has to be taken back. TakeBackSent: the outcome of that is unknown. TakenBack: the import no longer holds it. Cancelled: the import never will. Refused: the import said no. Dropped: the import was confirmed before the choice, or its take-back, reached it"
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
  export type Encoded =
    | "Unsent"
    | "Sent"
    | "Cancelling"
    | "Accepted"
    | "TakeBackOwed"
    | "TakeBackSent"
    | "TakenBack"
    | "Cancelled"
    | "Refused"
    | "Dropped"
}

const sent = {
  sent: FrozenCommand.annotateKey({ description: "What was sent. Every later send repeats it" })
}

const held = {
  held: S.OptionFromNullOr(ChoiceHold).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "What it waits for the person with, or null while it can go out by itself" })
  ),
  allowed: S.OptionFromNullOr(ShownImport).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "What the person was shown when they chose their own value, or null before that" })
  )
}
const recorded = {
  ...sent,
  change: Change.check(S.isGreaterThanOrEqualTo(1)).annotateKey({
    description: "The change that recorded the choice"
  })
}

class ChoiceUnsent extends S.Opaque<ChoiceUnsent, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Unsent"), ...held }).pipe(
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
      description: "The change that recorded it, or 0 when the import answered that it already read that way"
    })
  }).pipe($I.annotate("ChoiceAccepted", { description: "The import has the choice" }))
) {}

class ChoiceTakeBackOwed extends S.Opaque<ChoiceTakeBackOwed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TakeBackOwed"),
    ...recorded,
    ...held,
    refusal: S.OptionFromNullOr(ChoiceRefusal).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Why the import refused the last take-back, or null while it refused none" })
    )
  }).pipe(
    $I.annotate("ChoiceTakeBackOwed", {
      description: "The choice was recorded before its withdrawal, so the person's Undo has still to reach the import"
    })
  )
) {}

class ChoiceTakeBackSent extends S.Opaque<ChoiceTakeBackSent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TakeBackSent"),
    ...recorded,
    undo: FrozenCommand.annotateKey({ description: "The command that takes it back. Every later send repeats it" })
  }).pipe($I.annotate("ChoiceTakeBackSent", { description: "The take-back may have been recorded" }))
) {}

class ChoiceTakenBack extends S.Opaque<ChoiceTakenBack, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TakenBack"),
    change: Change.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
      description: "The change that was taken back, or 0 when the choice had recorded nothing"
    }),
    undo: S.OptionFromNullOr(
      S.Struct({
        sent: FrozenCommand.annotateKey({ description: "The command that took it back" }),
        change: Change.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
          description: "The change that recorded the take-back, or 0 when nothing was recorded"
        })
      })
    ).annotateKey({ description: "What was sent to take it back, or null when nothing had to be" })
  }).pipe(
    $I.annotate("ChoiceTakenBack", { description: "The import no longer holds anything that this choice recorded" })
  )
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

class ChoiceDropped extends S.Opaque<ChoiceDropped, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Dropped"),
    recorded: S.OptionFromNullOr(S.Struct(recorded)).annotateKey({
      description:
        "The choice as the import has it, when only its take-back came too late, or null when it never got in"
    })
  }).pipe(
    $I.annotate("ChoiceDropped", {
      description: "The import was confirmed before the choice, or its take-back, reached it, and takes neither since"
    })
  )
) {}

/**
 * How one choice made offline stands with the shared import
 *
 * **Details**
 *
 * A choice that was sent keeps the command and its id as they were first sent. A choice that waits for the person
 * stays `Unsent` or `TakeBackOwed`, with what it waits for in `held`.
 *
 * @see {@link ChoiceDelivery.Encoded} for the cases, including those tagged `Unsent` and `Sent`
 * @category models
 */
export const ChoiceDelivery = ChoiceDeliveryKind.mapMembers(() =>
  Tuple.make(
    ChoiceUnsent,
    ChoiceSent,
    ChoiceCancelling,
    ChoiceAccepted,
    ChoiceTakeBackOwed,
    ChoiceTakeBackSent,
    ChoiceTakenBack,
    ChoiceCancelled,
    ChoiceRefused,
    ChoiceDropped
  )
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
    | {
        readonly kind: "Unsent"
        readonly held: ChoiceHold.Encoded | null
        readonly allowed: ShownImport.Encoded | null
      }
    | { readonly kind: "Sent"; readonly sent: FrozenCommand.Encoded }
    | {
        readonly kind: "Cancelling"
        readonly sent: FrozenCommand.Encoded
        readonly withdrawal: { readonly id: string; readonly answer: WithdrawalAnswer.Encoded }
      }
    | { readonly kind: "Accepted"; readonly sent: FrozenCommand.Encoded; readonly change: number }
    | {
        readonly kind: "TakeBackOwed"
        readonly sent: FrozenCommand.Encoded
        readonly change: number
        readonly held: ChoiceHold.Encoded | null
        readonly allowed: ShownImport.Encoded | null
        readonly refusal: ChoiceRefusal.Encoded | null
      }
    | {
        readonly kind: "TakeBackSent"
        readonly sent: FrozenCommand.Encoded
        readonly change: number
        readonly undo: FrozenCommand.Encoded
      }
    | {
        readonly kind: "TakenBack"
        readonly change: number
        readonly undo: { readonly sent: FrozenCommand.Encoded; readonly change: number } | null
      }
    | { readonly kind: "Cancelled" }
    | { readonly kind: "Refused"; readonly sent: FrozenCommand.Encoded; readonly reason: ChoiceRefusal.Encoded }
    | {
        readonly kind: "Dropped"
        readonly recorded: { readonly sent: FrozenCommand.Encoded; readonly change: number } | null
      }
}
