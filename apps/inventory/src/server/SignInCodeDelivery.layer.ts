/**
 * Sending a sign-in code over the site's recipient-restricted Cloudflare email binding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { SendEmail } from "@cloudflare/workers-types/experimental"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"

/**
 * Delivers the code to the verified account that requested it. The binding enforces the allowed sender and
 * destination. A provider failure reaches the caller with only the provider name.
 *
 * @category constructors
 */
const emailSignInDelivery = ({
  binding,
  from
}: {
  readonly binding: SendEmail
  readonly from: string
}): SignInCodeDeliveryShape => {
  const deliver: SignInCodeDeliveryShape["deliver"] = Effect.fn("CloudflareEmail.deliver")((message) =>
    Effect.tryPromise({
      try: () =>
        binding.send({
          from,
          to: Redacted.value(message.to),
          subject: "Your Inventory sign-in code",
          text: A.join(
            ["Your Inventory sign-in code is ", Redacted.value(message.code), ". It expires in five minutes."],
            ""
          )
        }),
      catch: () => SignInCodeUndelivered.make({ provider: "Cloudflare Email" })
    }).pipe(Effect.asVoid)
  )
  return { deliver }
}

/**
 * The access-only trial requires both mail bindings to be absent. The inbox trial can send a code only
 * when it has both the restricted binding and a nonempty sender address.
 *
 * @category constructors
 */
export const trialMail = ({
  accessOnly,
  binding,
  from
}: {
  readonly accessOnly: boolean
  readonly binding: SendEmail | undefined
  readonly from: string | undefined
}) => {
  if (accessOnly) {
    return { ready: P.isUndefined(binding) && P.isUndefined(from), delivery: O.none<SignInCodeDeliveryShape>() }
  }
  const delivery = O.map(
    O.all({ binding: O.fromUndefinedOr(binding), from: O.liftPredicate(from, S.is(S.NonEmptyString)) }),
    emailSignInDelivery
  )
  return { ready: O.isSome(delivery), delivery }
}
