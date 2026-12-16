/**
 * Private sign-in requests made in the current page. Only the request body carries the encoded proof or email.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"

import { browserClient } from "../Access/AuthRequest.browser.ts"
import { DemoSignIn } from "./values/DemoSignIn.value.ts"

const readRequest = S.decodeUnknownOption(S.Struct({ status: S.Literal(true) }))
const encodeEntry = S.encodeEffect(S.fromJsonString(DemoEntry))
const encodeMailbox = S.encodeEffect(S.fromJsonString(DemoMailbox))
const unavailable = () => DemoSignIn.Enum.Unavailable

const refusalOf = (status: number) => {
  if (status === 409) return DemoSignIn.Enum.AccountOpen
  if (status === 429) return DemoSignIn.Enum.SlowDown
  if (status >= 400 && status < 500) return DemoSignIn.Enum.InvalidLink
  return DemoSignIn.Enum.Unavailable
}

// Keep private bodies outside the traced client and discard error bodies before returning to the page.
const post = Effect.fnUntraced(function* <Value>(input: {
  readonly path: string
  readonly body: string
  readonly read: (json: unknown) => O.Option<Value>
}): Effect.fn.Return<Value, DemoSignIn> {
  const client = yield* browserClient()
  const body = HttpBody.raw(input.body, { contentType: "application/json" })
  const response = yield* client.post("/api/auth" + input.path, { body }).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, {
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store"
    }),
    Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
    Effect.mapError(unavailable)
  )
  if (response.status !== 200) return yield* Effect.fail(refusalOf(response.status))
  const json = yield* response.json.pipe(Effect.mapError(unavailable))
  return yield* input.read(json).pipe(Effect.fromOption, Effect.mapError(unavailable))
})

/**
 * Open the workspace bound to the link.
 *
 * @category programs
 */
export const redeemDemoLink = (entry: DemoEntry) =>
  encodeEntry(entry).pipe(
    Effect.mapError(() => DemoSignIn.Enum.InvalidLink),
    Effect.flatMap((body) => post({ path: demoPaths.redeem, body, read: DemoSession.decodeUnknownOption }))
  )

/**
 * Request a sign-in email. The response says only that the request was accepted.
 *
 * @category programs
 */
export const requestDemoLink = (mailbox: DemoMailbox) =>
  encodeMailbox(mailbox).pipe(
    Effect.mapError(unavailable),
    Effect.flatMap((body) => post({ path: demoPaths.request, body, read: readRequest })),
    Effect.asVoid
  )
