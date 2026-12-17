/**
 * Deliver private mail through a stage's restricted sender.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"

import type { SendEmail } from "@cloudflare/workers-types/experimental"
import * as Resend from "@distilled.cloud/resend"

import { EmailString } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import type { InvitationMessage } from "@inventory/access-domain/Session/values/InvitationMessage.value"
import type { CodeKind, SignInCodeMessage } from "@inventory/access-domain/Session/values/SignInCode.value"

const codeMail = {
  "sign-in": "Your Inventory sign-in code",
  "forget-password": "Your Inventory password reset code",
  "email-verification": "Your Inventory address verification code",
  "change-email": "Your Inventory email change code"
} satisfies R.ReadonlyRecord<CodeKind, string>
const invitationSubject = "Invitation to an Inventory organization"

const mailFor = (message: SignInCodeMessage): OutboundMail => {
  const subject = codeMail[message.purpose]
  return {
    to: Redacted.value(message.to),
    subject,
    text: A.join([subject, " is ", Redacted.value(message.code), ". It expires in five minutes."], "")
  }
}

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
    send(mailFor(message))
  )
  const deliverInvitation: SignInCodeDeliveryShape["deliverInvitation"] = Effect.fn(`${prefix}.deliverInvitation`)(
    (message) => send({ to: Redacted.value(message.to), subject: invitationSubject, text: invitationText(message) })
  )
  return { deliver, deliverInvitation }
}

/**
 * A sender confined to the addresses chosen by the stage. Never log the address, body or provider response.
 *
 * @category constructors
 */
export const restrictedSender = ({
  from,
  allows,
  key,
  http
}: {
  readonly from: string
  readonly allows: (to: string) => boolean
  readonly key: Redacted.Redacted<string>
  readonly http: HttpClient.HttpClient
}) => {
  const provider = Context.make(HttpClient.HttpClient, http).pipe(
    Context.add(Resend.Credentials, Effect.succeed({ apiKey: key, apiBaseUrl: Resend.DEFAULT_API_BASE_URL })),
    Context.add(Resend.Retry.Retry, { while: () => false })
  )
  const refused = () => SignInCodeUndelivered.make({ provider: "Resend" })
  return (mail: OutboundMail): Effect.Effect<void, SignInCodeUndelivered> => {
    if (!allows(mail.to)) return Effect.fail(refused())
    return Resend.createEmail({ from, to: [mail.to], subject: mail.subject, text: mail.text }).pipe(
      Effect.provideContext(provider),
      Effect.asVoid,
      Effect.mapError(refused)
    )
  }
}

const previewOrigin = /^https:\/\/inventory-website-pr-[1-9][0-9]{0,8}(?:-[a-z0-9]+)?\.[a-z0-9-]+\.workers\.dev\/?$/
const readPreview = S.decodeUnknownOption(
  S.Struct({
    BETTER_AUTH_URL: S.String.check(S.isPattern(previewOrigin)),
    AUTH_PREVIEW_FROM: EmailString,
    AUTH_PREVIEW_RESEND_KEY: S.RedactedFromValue(S.NonEmptyString.check(S.isTrimmed())),
    AUTH_PREVIEW_RECIPIENTS: S.String.pipe(
      S.decodeTo(
        S.NonEmptyArray(AccountEmail),
        SchemaTransformation.transform<A.NonEmptyReadonlyArray<string>, string>({
          decode: Str.split(","),
          encode: A.join(",")
        })
      )
    )
  })
)

/**
 * Only a pull request's Worker with complete mail bindings can send codes. A copied key cannot enable production.
 * The same recipient list that protects the preview also limits its outbound mail.
 *
 * @category constructors
 */
export const previewMail = (bindings: {
  readonly BETTER_AUTH_URL?: string
  readonly AUTH_PREVIEW_FROM?: string
  readonly AUTH_PREVIEW_RESEND_KEY?: string
  readonly AUTH_PREVIEW_RECIPIENTS?: string
}) =>
  O.map(
    readPreview(bindings),
    (settings) => (http: HttpClient.HttpClient) =>
      mailDelivery({
        prefix: "PreviewResend",
        send: restrictedSender({
          http,
          from: settings.AUTH_PREVIEW_FROM,
          key: settings.AUTH_PREVIEW_RESEND_KEY,
          allows: (to) => A.some(settings.AUTH_PREVIEW_RECIPIENTS, (address) => Redacted.value(address) === to)
        })
      })
  )

/**
 * The access-only trial requires both mail bindings to be absent. The inbox trial given a Resend key or recipient, can send a code through Resend only when the binding is absent and it has a nonempty sender address, recipient and key and an HTTP client; otherwise it can send a code only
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
            ({ recipient, ...target }) =>
              mailDelivery({
                prefix: "Resend",
                send: restrictedSender({
                  ...target,
                  allows: (address) => allowedTrialRecipient({ recipient, to: address })
                })
              })
          )
    return { ready: O.isSome(delivery), delivery }
  }
  if (accessOnly) {
    return { ready: P.isUndefined(binding) && P.isUndefined(from), delivery: O.none<SignInCodeDeliveryShape>() }
  }
  // Cloudflare SendEmail binding enforces allowed sender and destination; failures surface only the provider name.
  const delivery = O.map(
    O.all({ binding: O.fromUndefinedOr(binding), from: O.liftPredicate(from, S.is(S.NonEmptyString)) }),
    (target) =>
      mailDelivery({
        prefix: "CloudflareEmail",
        send: (mail) =>
          Effect.tryPromise({
            try: () => target.binding.send({ from: target.from, to: mail.to, subject: mail.subject, text: mail.text }),
            catch: () => SignInCodeUndelivered.make({ provider: "Cloudflare Email" })
          }).pipe(Effect.asVoid)
      })
  )
  return { ready: O.isSome(delivery), delivery }
}
