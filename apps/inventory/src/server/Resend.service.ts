/**
 * A single attempt through the configured Resend client. Each caller decides whether a retry is safe.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as HttpClient from "effect/http/HttpClient"

import * as Resend from "@distilled.cloud/resend"

/**
 * Bind a single sender and transport. Callers check the recipient before handing over the message.
 *
 * @category constructors
 */
export const sendThroughResend = ({
  from,
  key,
  http
}: {
  readonly from: string
  readonly key: Redacted.Redacted<string>
  readonly http: HttpClient.HttpClient
}) => {
  const provider = Context.make(HttpClient.HttpClient, http).pipe(
    Context.add(Resend.Credentials, Effect.succeed({ apiKey: key, apiBaseUrl: Resend.DEFAULT_API_BASE_URL })),
    Context.add(Resend.Retry.Retry, { while: () => false })
  )
  return (mail: {
    readonly to: string
    readonly subject: string
    readonly text: string
    readonly idempotencyKey: O.Option<string>
  }) =>
    Resend.createEmail({
      from,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      ...O.match(mail.idempotencyKey, { onNone: () => ({}), onSome: (idempotencyKey) => ({ idempotencyKey }) })
    }).pipe(Effect.provideContext(provider), Effect.asVoid)
}
