/**
 * How a sign-in code reaches the mailbox of the existing account it opens. Better Auth makes and checks the code
 * (`withSignInCodes` in `@inventory/access-host/AuthOptions`); this port only carries it. The synthetic layer keeps
 * every message in memory for a test or a local run to read back, so no mail leaves the machine. A provider that
 * really sends (Cloudflare Email on the integration stage) is a later layer of this same port.
 *
 * The one thing not to break: the message's address and code stay `Redacted` all the way to the provider, so no log,
 * span or error on the way can print either.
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
 * The provider did not accept a sign-in code for sending. Names the provider only, never the address or the code.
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

/** The undelivered-code error at the schema boundary. */
export declare namespace SignInCodeUndelivered {
  export interface Encoded {
    readonly _tag: "SignInCodeUndelivered"
    readonly provider: string
  }
}

/**
 * What delivering sign-in codes does.
 *
 * @category ports
 */
export interface SignInCodeDeliveryShape {
  /** Hands one code to the provider for the account's mailbox. Succeeds once the provider accepted it. */
  readonly deliver: (message: SignInCodeMessage) => Effect.Effect<void, SignInCodeUndelivered>
}

/**
 * What the synthetic provider was handed, oldest first: the stand-in for a controlled mailbox.
 *
 * @category ports
 */
export interface SyntheticMailboxShape {
  /** Every message handed over so far, oldest first. */
  readonly received: Effect.Effect<ReadonlyArray<SignInCodeMessage>>
}

/**
 * The synthetic provider's kept messages.
 *
 * @category ports
 */
export class SyntheticMailbox extends Context.Service<SyntheticMailbox, SyntheticMailboxShape>()(
  $I.id("SyntheticMailbox")
) {}

/**
 * Carries sign-in codes to existing accounts' mailboxes.
 *
 * @category ports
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
