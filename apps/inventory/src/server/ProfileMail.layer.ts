/**
 * A single-address verification mailbox, kept separate from invitations and operator privileges.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import { EmailString } from "@beep/schema/Email"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { CodeKind } from "@inventory/access-domain/Session/values/SignInCode.value"

import { restrictedSender } from "./SignInCodeDelivery.layer.ts"

const site = "https://inventory.beep-effect.com"
const decode = S.decodeUnknownOption(
  S.fromJsonString(
    S.Struct({
      origin: S.Literal(site),
      recipient: AccountEmail,
      from: EmailString,
      key: S.RedactedFromValue(S.NonEmptyString)
    })
  )
)

/**
 * Only a production website with its own matching secret can deliver a Profile code.
 *
 * @category constructors
 */
export const profileMailbox = (env: {
  readonly BETTER_AUTH_URL?: string
  readonly PROFILE_VERIFICATION_MAIL?: string
}) =>
  decode(env.PROFILE_VERIFICATION_MAIL).pipe(
    O.filter(({ origin }) => env.BETTER_AUTH_URL === origin || env.BETTER_AUTH_URL === origin + "/"),
    O.map(({ origin, recipient, from, key }) => ({
      recipient,
      open: (http: HttpClient.HttpClient) => {
        const send = restrictedSender({ http, from, key, allows: (to) => to === Redacted.value(recipient) })
        const deliver: SignInCodeDeliveryShape["deliver"] = ({ to, code, purpose }) =>
          CodeKind.is["email-verification"](purpose)
            ? send({
                to: Redacted.value(to),
                subject: "Verify your Inventory email address",
                text:
                  "Enter " +
                  Redacted.value(code) +
                  " in Inventory under Profile. This code expires in five minutes. If you did not request it, ignore this message."
              })
            : Effect.fail(SignInCodeUndelivered.make({ provider: "Resend" }))
        return { origin, recipient, deliver }
      }
    }))
  )
