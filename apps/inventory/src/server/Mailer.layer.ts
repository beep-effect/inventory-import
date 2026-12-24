/**
 * Deliver event notices through Resend only when a sender and recipient policy are configured.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as HttpClient from "effect/http/HttpClient"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { Invariant } from "@inventory/kernel/Invariant"

import { sendThroughResend } from "./Resend.service.ts"

type Request =
  | Parameters<Context.Service.Shape<typeof Mailer>["added"]>[0]
  | Parameters<Context.Service.Shape<typeof ImportMailer>["send"]>[0]
type Words = { readonly subject: string; readonly text: string }
type Template = (notice: Request) => Words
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
 * Resend returns the original success for an identical retry. If the address or wording changes after
 * the first send, the same key with a different body means the first notice already went out and no
 * second copy is sent. Concurrent attempts and other transport failures leave the event available for
 * retry. Neither the address nor a provider response appears in the failure.
 *
 * @see {@link Mailer} for the notices the templates receive
 * @category layers
 */
export const noticeMailer = (sender: O.Option<Sender>) => {
  const deliver = Effect.sync(() => {
    if (O.isNone(sender)) {
      const off = () => Effect.succeed({ delivery: "NotSent" as const })
      return off
    }
    const { key, from, allows, words, http } = sender.value
    const send = sendThroughResend({ from, key, http })
    return (request: Request) => {
      const { to, key } = request
      if (!allows(to)) return Effect.succeed({ delivery: "NotSent" as const })
      const body = words(request)
      return send({
        to: Redacted.value(to),
        subject: body.subject,
        text: body.text,
        idempotencyKey: O.some(key)
      }).pipe(
        Effect.catchTag("IdempotencyKeyReused", () => Effect.void),
        Effect.catch(() => Effect.die(Invariant.make({ message: "The notice could not be delivered" }))),
        Effect.as({ delivery: "Sent" as const })
      )
    }
  })
  return Layer.merge(
    Mailer.toLayer(Effect.map(deliver, (added) => ({ added }))),
    ImportMailer.toLayer(Effect.map(deliver, (send) => ({ send })))
  )
}
