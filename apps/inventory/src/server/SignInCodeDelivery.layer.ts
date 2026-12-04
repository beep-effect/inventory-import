/**
 * Sending a sign-in code over the site's recipient-restricted Cloudflare email binding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"

/**
 * Delivers the code to the verified account that requested it. The binding enforces the allowed sender and
 * destination. A provider failure reaches the caller with only the provider name.
 *
 * @category constructors
 */
export const emailSignInDelivery = ({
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
