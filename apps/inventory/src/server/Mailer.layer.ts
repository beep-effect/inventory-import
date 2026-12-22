/**
 * Deliver event notices through Resend only when a sender and recipient policy are configured.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as HttpClient from "effect/http/HttpClient"

import * as Resend from "@distilled.cloud/resend"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { Mailer } from "./Mailer.external.ts"

type Operation = Context.Service.Shape<typeof Mailer>
type Words = { readonly subject: string; readonly text: string }
type Template = (notice: Parameters<Operation["send"]>[0]) => Words
type Sender = {
  readonly key: Redacted.Redacted<string>
  readonly from: string
  readonly allows: (address: AccountEmail) => boolean
  readonly words: Template
  readonly http: HttpClient.HttpClient
}

/**
 * Provide the mail operations with a restricted sender, or leave them off without one.
 *
 * **Details**
 *
 * A reused key cannot deliver a second copy. Concurrent attempts and other transport failures leave
 * the event available for retry. Neither the address nor a provider response appears in the failure.
 *
 * @see {@link Mailer} for the notices the templates receive
 * @category layers
 */
export const noticeMailer = (sender: O.Option<Sender>) =>
  Mailer.toLayer(
    Effect.sync((): Operation => {
      if (O.isNone(sender)) {
        const off = () => Effect.succeed({ delivery: "NotSent" as const })
        return { send: off }
      }
      const { key, from, allows, words, http } = sender.value
      const provider = Context.make(HttpClient.HttpClient, http).pipe(
        Context.add(Resend.Credentials, Effect.succeed({ apiKey: key, apiBaseUrl: Resend.DEFAULT_API_BASE_URL })),
        Context.add(Resend.Retry.Retry, { while: () => false })
      )
      const send: Operation["send"] = (request) => {
        const { to, key } = request
        if (!allows(to)) return Effect.succeed({ delivery: "NotSent" as const })
        const body = words(request)
        return Resend.createEmail({
          from,
          to: [Redacted.value(to)],
          subject: body.subject,
          text: body.text,
          idempotencyKey: key
        }).pipe(
          Effect.provideContext(provider),
          Effect.asVoid,
          Effect.catchTag("IdempotencyKeyReused", () => Effect.void),
          Effect.catch(() => Effect.die(Invariant.make({ message: "The notice could not be delivered" }))),
          Effect.as({ delivery: "Sent" as const })
        )
      }
      return { send }
    })
  )
