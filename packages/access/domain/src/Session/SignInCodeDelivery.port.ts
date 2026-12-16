/**
 * {@link SignInCodeDelivery} accepts a {@link SignInCodeMessage} with a redacted address and code.
 * The same provider accepts an {@link InvitationMessage} for an organization invitation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import type { InvitationMessage } from "./values/InvitationMessage.value.ts"
import type { SignInCodeMessage } from "./values/SignInCode.value.ts"

/**
 * A sign-in code was not accepted for sending
 *
 * @see {@link SignInCodeUndelivered.Encoded} for the provider and error tag recorded on failure
 * @category errors
 */
export class SignInCodeUndelivered extends S.TaggedError<SignInCodeUndelivered, { readonly brand: unique symbol }>(
  $I.id("SignInCodeUndelivered")
)(
  "SignInCodeUndelivered",
  { provider: S.String.pipe(S.annotateKey({ description: "The provider that refused or could not be reached" })) },
  { description: "A sign-in code was not accepted for sending" }
) {}

export declare namespace SignInCodeUndelivered {
  /**
   * The provider that refused delivery and its error tag.
   *
   * @see {@link SignInCodeUndelivered} for the schema that reconstructs a delivery failure
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SignInCodeUndelivered"
    readonly provider: string
  }
}

/**
 * The operations a provider implements for {@link SignInCodeDelivery}.
 *
 * @see {@link SignInCodeUndelivered} for the failure a provider reports when it cannot accept a message
 * @category services
 */
export interface SignInCodeDeliveryShape {
  /** Hands one code to the provider for the account's mailbox. Succeeds once the provider accepted it. */
  readonly deliver: (message: SignInCodeMessage) => Effect.Effect<void, SignInCodeUndelivered>
  /** Hands one organization invitation through the same provider. Succeeds once the provider accepted it. */
  readonly deliverInvitation: (message: InvitationMessage) => Effect.Effect<void, SignInCodeUndelivered>
}

/**
 * A delivery that accepts every message and keeps nothing. Schema checks and examples use it where no mailbox is under test.
 *
 * @see {@link SyntheticMailbox} for the test mailbox to use when a test must inspect the messages
 * @category constants
 */
export const quietDelivery: SignInCodeDeliveryShape = {
  deliver: () => Effect.void,
  deliverInvitation: () => Effect.void
}

/**
 * The messages kept by {@link SignInCodeDelivery.synthetic}, oldest first.
 *
 * @category services
 */
export interface SyntheticMailboxShape {
  /** Every code handed over so far, oldest first. */
  readonly received: Effect.Effect<ReadonlyArray<SignInCodeMessage>>
  /** Every invitation handed over so far, oldest first. */
  readonly invitations: Effect.Effect<ReadonlyArray<InvitationMessage>>
}

/**
 * The synthetic provider's kept messages.
 *
 * @see {@link SignInCodeDelivery.synthetic} for the layer that captures messages without sending them
 * @category services
 */
export class SyntheticMailbox extends Context.Service<SyntheticMailbox, SyntheticMailboxShape>()(
  $I.id("SyntheticMailbox")
) {}

/**
 * Carries sign-in codes to existing accounts' mailboxes.
 *
 * @see {@link SignInCodeDeliveryShape} for the messages a provider must accept
 * @category services
 */
export class SignInCodeDelivery extends Context.Service<SignInCodeDelivery, SignInCodeDeliveryShape>()(
  $I.id("SignInCodeDelivery")
) {
  /** Keeps each message in memory, readable through {@link SyntheticMailbox}; nothing is sent. */
  static readonly synthetic: Layer.Layer<SignInCodeDelivery | SyntheticMailbox> = Layer.effectContext(
    Effect.gen(function* () {
      const kept = yield* Ref.make<ReadonlyArray<SignInCodeMessage>>(A.empty())
      const invited = yield* Ref.make<ReadonlyArray<InvitationMessage>>(A.empty())
      const deliver: SignInCodeDeliveryShape["deliver"] = Effect.fn("SignInCodeDelivery.synthetic")(function* (
        message: SignInCodeMessage
      ): Effect.fn.Return<void> {
        yield* Ref.update(kept, A.append(message))
        yield* Effect.logDebug("Kept a sign-in code in the synthetic mailbox")
      })
      const deliverInvitation: SignInCodeDeliveryShape["deliverInvitation"] = Effect.fn(
        "SignInCodeDelivery.syntheticInvitation"
      )(function* (message: InvitationMessage): Effect.fn.Return<void> {
        yield* Ref.update(invited, A.append(message))
        yield* Effect.logDebug("Kept an invitation in the synthetic mailbox")
      })
      const received: SyntheticMailboxShape["received"] = Ref.get(kept)
      const invitations: SyntheticMailboxShape["invitations"] = Ref.get(invited)
      return Context.make(SignInCodeDelivery, SignInCodeDelivery.of({ deliver, deliverInvitation })).pipe(
        Context.add(SyntheticMailbox, SyntheticMailbox.of({ received, invitations }))
      )
    })
  )
}
