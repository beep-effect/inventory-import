/**
 * Send a sign-in code from the trial site to its configured recipient.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"

import type { SendEmail } from "@cloudflare/workers-types/experimental"
import * as Resend from "@distilled.cloud/resend"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import type { InvitationMessage } from "@inventory/access-domain/Session/values/InvitationMessage.value"

const signInSubject = "Your Inventory sign-in code"
const invitationSubject = "Invitation to an Inventory organization"

const signInText = (code: Redacted.Redacted<string>) =>
  A.join(["Your Inventory sign-in code is ", Redacted.value(code), ". It expires in five minutes."], "")

const invitationText = (message: InvitationMessage) =>
  A.join(
    [
      "You are invited to join ",
      message.organization,
      " on Inventory. The invitation id is ",
      Redacted.value(message.invitationId),
      "."
    ],
    ""
  )

type OutboundMail = { readonly to: string; readonly subject: string; readonly text: string }

const resendSink = /^([^+@]+)@resend\.dev$/i
const resendLabeledSink = /^([^+@]+)\+([a-z0-9][a-z0-9._-]{0,31})@resend\.dev$/i

const LowercaseAddress = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const sinkLocal = ({ pattern, address }: { readonly pattern: RegExp; readonly address: string }): O.Option<string> =>
  Str.match(pattern)(address).pipe(O.flatMap((match) => O.fromUndefinedOr(match[1])))

const allowedTrialRecipient = ({ recipient, to }: { readonly recipient: string; readonly to: string }): boolean =>
  O.all({
    target: LowercaseAddress.decodeOption(to),
    configured: LowercaseAddress.decodeOption(recipient)
  }).pipe(
    O.exists(({ target, configured }) => {
      if (target === configured) return true
      const baseLocal = sinkLocal({ pattern: resendSink, address: configured })
      const labeledLocal = sinkLocal({ pattern: resendLabeledSink, address: target })
      return O.isSome(baseLocal) && O.isSome(labeledLocal) && baseLocal.value === labeledLocal.value
    })
  )

const mailDelivery = ({
  prefix,
  send
}: {
  readonly prefix: string
  readonly send: (mail: OutboundMail) => Effect.Effect<void, SignInCodeUndelivered>
}): SignInCodeDeliveryShape => {
  const deliver: SignInCodeDeliveryShape["deliver"] = Effect.fn(`${prefix}.deliver`)((message) =>
    send({ to: Redacted.value(message.to), subject: signInSubject, text: signInText(message.code) })
  )
  const deliverInvitation: SignInCodeDeliveryShape["deliverInvitation"] = Effect.fn(`${prefix}.deliverInvitation`)(
    (message) => send({ to: Redacted.value(message.to), subject: invitationSubject, text: invitationText(message) })
  )
  return { deliver, deliverInvitation }
}

const resendDelivery = ({
  from,
  recipient,
  key,
  http
}: {
  readonly from: string
  readonly recipient: string
  readonly key: Redacted.Redacted<string>
  readonly http: HttpClient.HttpClient
}): SignInCodeDeliveryShape => {
  const provider = Context.make(HttpClient.HttpClient, http).pipe(
    Context.add(Resend.Credentials, Effect.succeed({ apiKey: key, apiBaseUrl: Resend.DEFAULT_API_BASE_URL })),
    Context.add(Resend.Retry.Retry, { while: () => false })
  )
  const refused = () => SignInCodeUndelivered.make({ provider: "Resend" })
  const built = mailDelivery({
    prefix: "Resend",
    send: (mail) => {
      if (!allowedTrialRecipient({ recipient, to: mail.to })) return Effect.fail(refused())
      return Resend.createEmail({ from, to: [mail.to], subject: mail.subject, text: mail.text }).pipe(
        Effect.provideContext(provider),
        Effect.asVoid,
        Effect.mapError(refused)
      )
    }
  })
  const deliver: SignInCodeDeliveryShape["deliver"] = built.deliver
  const deliverInvitation: SignInCodeDeliveryShape["deliverInvitation"] = built.deliverInvitation
  return { deliver, deliverInvitation }
}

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
  const built = mailDelivery({
    prefix: "CloudflareEmail",
    send: (mail) =>
      Effect.tryPromise({
        try: () => binding.send({ from, to: mail.to, subject: mail.subject, text: mail.text }),
        catch: () => SignInCodeUndelivered.make({ provider: "Cloudflare Email" })
      }).pipe(Effect.asVoid)
  })
  const deliver: SignInCodeDeliveryShape["deliver"] = built.deliver
  const deliverInvitation: SignInCodeDeliveryShape["deliverInvitation"] = built.deliverInvitation
  return { deliver, deliverInvitation }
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
  from,
  resendKey,
  recipient,
  http
}: {
  readonly accessOnly: boolean
  readonly binding: SendEmail | undefined
  readonly from: string | undefined
  readonly resendKey?: string | undefined
  readonly recipient?: string | undefined
  readonly http?: HttpClient.HttpClient | undefined
}) => {
  const key = O.fromUndefinedOr(resendKey)
  const to = O.fromUndefinedOr(recipient)
  if (O.isSome(key) || O.isSome(to)) {
    const hasText = S.is(S.NonEmptyString)
    const delivery =
      accessOnly || P.isNotUndefined(binding)
        ? O.none<SignInCodeDeliveryShape>()
        : O.map(
            O.all({
              from: O.liftPredicate(from, hasText),
              recipient: O.filter(to, hasText),
              key: key.pipe(O.filter(hasText), O.map(Redacted.make)),
              http: O.fromUndefinedOr(http)
            }),
            resendDelivery
          )
    return { ready: O.isSome(delivery), delivery }
  }
  if (accessOnly) {
    return { ready: P.isUndefined(binding) && P.isUndefined(from), delivery: O.none<SignInCodeDeliveryShape>() }
  }
  const delivery = O.map(
    O.all({ binding: O.fromUndefinedOr(binding), from: O.liftPredicate(from, S.is(S.NonEmptyString)) }),
    emailSignInDelivery
  )
  return { ready: O.isSome(delivery), delivery }
}
