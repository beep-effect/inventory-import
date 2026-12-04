/**
 * Delivery of an existing account's sign-in code. The message keeps the address and code redacted until delivery.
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
import type { SignInCodeMessage } from "./values/SignInCode.value.ts"

/**
 * A sign-in code was not accepted for sending.
 *
 * @category errors
 */
export class SignInCodeUndelivered extends S.TaggedError<SignInCodeUndelivered, { readonly brand: unique symbol }>(
  $I.id("SignInCodeUndelivered")
)(
  "SignInCodeUndelivered",
  { provider: S.String.pipe(S.annotateKey({ description: "The provider that refused or could not be reached" })) },
  { description: "A sign-in code was not accepted for sending" }
) {}

/**
 * A sign-in code was not accepted for sending.
 *
 * @category errors
 */
export declare namespace SignInCodeUndelivered {
  /**
   * The provider that refused delivery and its error tag.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SignInCodeUndelivered"
    readonly provider: string
  }
}

/**
 * What delivering sign-in codes does.
 *
 * @category services
 */
export interface SignInCodeDeliveryShape {
  /** Hands one code to the provider for the account's mailbox. Succeeds once the provider accepted it. */
  readonly deliver: (message: SignInCodeMessage) => Effect.Effect<void, SignInCodeUndelivered>
}

/**
 * What the synthetic provider was handed, oldest first: the stand-in for a controlled mailbox.
 *
 * @category services
 */
export interface SyntheticMailboxShape {
  /** Every message handed over so far, oldest first. */
  readonly received: Effect.Effect<ReadonlyArray<SignInCodeMessage>>
}

/**
 * The synthetic provider's kept messages.
 *
 * @category services
 */
export class SyntheticMailbox extends Context.Service<SyntheticMailbox, SyntheticMailboxShape>()(
  $I.id("SyntheticMailbox")
) {}

/**
 * Carries sign-in codes to existing accounts' mailboxes.
 *
 * @category services
 */
export class SignInCodeDelivery extends Context.Service<SignInCodeDelivery, SignInCodeDeliveryShape>()(
  $I.id("SignInCodeDelivery")
) {
  /** Keeps each message in memory, readable through `SyntheticMailbox`; nothing is sent. */
  static readonly synthetic: Layer.Layer<SignInCodeDelivery | SyntheticMailbox> = Layer.effectContext(
    Effect.gen(function* () {
      const kept = yield* Ref.make<ReadonlyArray<SignInCodeMessage>>(A.empty())
      const deliver: SignInCodeDeliveryShape["deliver"] = Effect.fn("SignInCodeDelivery.synthetic")(function* (
        message: SignInCodeMessage
      ): Effect.fn.Return<void> {
        yield* Ref.update(kept, A.append(message))
        yield* Effect.logDebug("Kept a sign-in code in the synthetic mailbox")
      })
      const received: SyntheticMailboxShape["received"] = Ref.get(kept)
      return Context.make(SignInCodeDelivery, SignInCodeDelivery.of({ deliver })).pipe(
        Context.add(SyntheticMailbox, SyntheticMailbox.of({ received }))
      )
    })
  )
}
