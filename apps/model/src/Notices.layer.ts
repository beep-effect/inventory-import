/**
 * Deliver event notices through Resend only when a sender is configured.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { Email } from "@beep/schema/Email"

import { MailerOff } from "@inventory/access-domain/AccessModel.memory"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import { NoticeRecipientsD1 } from "@inventory/access-host/NoticeRecipientsD1"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { ImportMailerOff } from "@inventory/catalog-domain/Import/TeamChannel.memory"
import { noticeKey } from "@inventory/catalog-host/AiSettings"
import { Invariant } from "@inventory/kernel/Invariant"
import type { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import { NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"

import { importWords, membershipWords } from "./NoticeWords.rules.ts"
import { sendThroughResend } from "./Resend.service.ts"

/** The address every notice is sent from. No Reply-To is set: replies are not read. */
const noticeSender = "Inventory <inventory@updates.krieg.cloud>"

type Letter = { readonly to: Email; readonly key: string; readonly subject: string; readonly text: string }
type Sender = {
  readonly key: Redacted.Redacted<string>
  readonly allows: (address: Email) => boolean
  readonly http: HttpClient.HttpClient
}

const deliveryBy = ({ key: apiKey, allows, http }: Sender) => {
  const send = sendThroughResend({ from: noticeSender, key: apiKey, http })
  return ({ to, key, subject, text }: Letter) => {
    if (!allows(to)) return Effect.succeed({ delivery: "NotSent" } as const)
    return send({ to: Redacted.value(to), subject, text, idempotencyKey: O.some(key) }).pipe(
      Effect.catchTag("IdempotencyKeyReused", () => Effect.void),
      Effect.catch(() => Effect.die(Invariant.make({ message: "The notice could not be delivered" }))),
      Effect.as({ delivery: "Sent" } as const)
    )
  }
}

/**
 * Provide the mail operations with one sender, which may refuse an address.
 *
 * **Details**
 *
 * Resend returns the original success for an identical retry. If the address or wording changes after
 * the first send, the same key with a different body means the first notice already went out and no
 * second copy is sent. Concurrent attempts and other transport failures leave the event available for
 * retry. Neither the address nor a provider response appears in the failure.
 *
 * @see {@link Mailer} for the membership notice
 * @category layers
 */
export const noticeMailer = (sender: Sender) => {
  const deliver = deliveryBy(sender)
  return Layer.merge(
    Mailer.toLayer(
      Effect.succeed({ added: (notice) => deliver({ to: notice.to, key: notice.key, ...membershipWords(notice) }) })
    ),
    ImportMailer.toLayer(
      Effect.succeed({ send: (notice) => deliver({ to: notice.to, key: notice.key, ...importWords(notice) }) })
    )
  )
}

/**
 * Both mailers over the sender this Worker is given. Without a key neither sends.
 *
 * **Details**
 *
 * decision: 2026-12-24-inventory-sends-automatic-notices
 *
 * @see {@link NoticeRecipientsFromSettings} for the lookup the same key switches on
 * @category layers
 */
export const NoticeMailersFromSettings = Layer.unwrap(
  Effect.gen(function* () {
    const key = yield* noticeKey
    const http = yield* HttpClient.HttpClient
    return O.match(key, {
      onNone: () => Layer.merge(MailerOff, ImportMailerOff),
      onSome: (given) => noticeMailer({ key: given, allows: () => true, http })
    })
  })
).pipe(Layer.provide(FetchHttpClient.layer), Layer.orDie)

/**
 * The recipient lookup, or one that reads nothing when this Worker is given no key.
 *
 * @see {@link NoticeMailersFromSettings} for the senders the same key switches on
 * @category layers
 */
export const NoticeRecipientsFromSettings: Layer.Layer<NoticeRecipients, never, BetterAuth> = Layer.unwrap(
  Effect.gen(function* () {
    const key = yield* noticeKey
    return O.isNone(key) ? NoticeRecipientsEmpty : NoticeRecipientsD1
  })
).pipe(Layer.orDie)
