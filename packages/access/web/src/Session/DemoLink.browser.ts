/**
 * Private sign-in requests made in the current page. Only the request body carries the encoded proof or email.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"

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
const post = <Value>(input: {
  readonly path: string
  readonly body: string
  readonly read: (json: unknown) => O.Option<Value>
}) =>
  Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: (signal) =>
        fetch("/api/auth" + input.path, {
          method: "POST",
          credentials: "same-origin",
          redirect: "error",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: input.body,
          signal
        }),
      catch: unavailable
    })
    if (response.status !== 200) return yield* Effect.fail(refusalOf(response.status))
    const json: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: unavailable })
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
