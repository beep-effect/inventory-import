/**
 * Independent browser cookie jars exercise the sign-in routes and D1 verification rows through the Worker.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"
import * as SqlClient from "effect/sql/SqlClient"
import type { SqlError } from "effect/sql/SqlError"

import type { TestFetch } from "./support/app.ts"
import { TestDatabase, answerAs, browser, signInApp, signInStart, testOrigin } from "./support/app.ts"

const start = "/api/auth/browser-handoff/start"
const redeem = "/api/auth/browser-handoff/redeem"
const read = { method: "GET", body: O.none(), extra: {} } as const
const post = (body: unknown) => ({ method: "POST", body: O.some(body), extra: {} }) as const
const code = S.Struct({ token: S.NonEmptyString })
const begin = Effect.fnUntraced(function* (
  sender: ReturnType<typeof browser>
): Effect.fn.Return<string, never, TestFetch> {
  const signedIn = yield* sender.signIn("elena@sample-supply.test")
  expect(signedIn.status).toBe(200)
  const issued = yield* sender.send(start, post({}))
  expect(issued.status).toBe(200)
  expect(issued.headers.get("cache-control")).toContain("no-store")
  const result = yield* answerAs(issued, code)
  return result.token
})

layer(Layer.merge(signInApp(signInStart), TestDatabase), { timeout: "60 seconds" })(
  "same-site browser handoff",
  (it) => {
    it.effect(
      "admits exactly one of two waiting browsers as the original member",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
        const sender = browser("10.0.1.1")
        const receivers = [browser("10.0.1.2"), browser("10.0.1.3")]
        const token = yield* begin(sender)
        const results = yield* Effect.forEach(receivers, (receiver) => receiver.send(redeem, post({ token })), {
          concurrency: 2
        })
        const statuses = A.map(results, (result) => result.status)
        expect(A.sort(statuses, Order.Number)).toEqual([200, 400])
        const success = A.filter(results, (result) => result.status === 200)
        expect(A.map(success, (result) => result.json)).toEqual([{ status: true }])
        const self = yield* sender.send("/api/v1/identity/me", read)
        expect(self.status).toBe(200)
        const identities = yield* Effect.forEach(receivers, (receiver) => receiver.send("/api/v1/identity/me", read), {
          concurrency: 2
        })
        const admitted = A.filter(identities, (result) => result.status === 200)
        expect(A.map(admitted, (result) => result.json)).toEqual([self.json])
        const replay = yield* browser("10.0.1.4").send(redeem, post({ token }))
        expect(replay.status).toBe(400)
        assertNone(replay.setCookie)
      })
    )
    it.effect(
      "keeps the receiver signed in after sender sign-out and caps a rolling renewal at the original expiry",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError, TestFetch | SqlClient.SqlClient> {
        const sender = browser("10.0.1.11")
        const receiver = browser("10.0.1.12")
        const token = yield* begin(sender)
        const details = S.Struct({
          session: S.Struct({ id: S.NonEmptyString, expiresAt: S.NonEmptyString, createdAt: S.NonEmptyString })
        })
        const who = "/api/auth/get-session"
        const original = yield* sender.send(who, read).pipe(Effect.flatMap(answerAs(details)))
        const sql = yield* SqlClient.SqlClient
        const expiry = yield* sql`UPDATE session SET "expiresAt"=strftime('%Y-%m-%dT%H:%M:%fZ','now','+2 hours')
          WHERE id=${original.session.id} RETURNING "expiresAt"`
        const admitted = yield* receiver.send(redeem, post({ token }))
        expect(admitted.status).toBe(200)
        // This fixture retains only the main session cookie, so this read exercises renewal even without the remember preference.
        const received = yield* receiver.send(who, read).pipe(Effect.flatMap(answerAs(details)))
        expect(received.session.id).not.toBe(original.session.id)
        expect(received.session.createdAt).toBe(original.session.createdAt)
        expect(expiry).toEqual([{ expiresAt: received.session.expiresAt }])
        const persisted = yield* sql`SELECT "expiresAt" FROM session WHERE id=${received.session.id}`
        expect(persisted).toEqual(expiry)
        const ended = yield* sender.send("/api/auth/sign-out", post({}))
        expect(ended.status).toBe(200)
        const survives = yield* receiver.send("/api/v1/identity/me", read)
        expect(survives.status).toBe(200)
      })
    )
    it.effect(
      "refuses a cross-site request and a code whose original session ended",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
        const sender = browser("10.0.1.5")
        const receiver = browser("10.0.1.6")
        const token = yield* begin(sender)
        const crossSite = yield* receiver.send(redeem, {
          ...post({ token }),
          extra: { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" }
        })
        expect(crossSite.status).toBe(403)
        assertNone(crossSite.setCookie)
        const ended = yield* sender.send("/api/auth/sign-out", post({}))
        expect(ended.status).toBe(200)
        const refused = yield* receiver.send(redeem, post({ token }))
        expect(refused.status).toBe(400)
        assertNone(refused.setCookie)
      })
    )
    it.effect(
      "refuses an expired handoff while the issuing session is still valid",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError, TestFetch | SqlClient.SqlClient> {
        const sender = browser("10.0.1.8")
        const receiver = browser("10.0.1.9")
        const token = yield* begin(sender)
        const digest = yield* Effect.promise(() =>
          crypto.subtle.digest("SHA-256", new TextEncoder().encode(testOrigin + "\n" + token))
        )
        const identifier = "one-time-token:" + Base64Url.encode(new Uint8Array(digest))
        const sql = yield* SqlClient.SqlClient
        const aged = yield* sql`UPDATE verification
        SET "createdAt"='2020-01-01T00:00:00.000Z', "updatedAt"='2020-01-01T00:00:00.000Z',
            "expiresAt"='2020-01-01T00:03:00.000Z' WHERE identifier=${identifier} RETURNING id`
        expect(aged).toHaveLength(1)
        const refused = yield* receiver.send(redeem, post({ token }))
        expect(refused.status).toBe(400)
        assertNone(refused.setCookie)
        const original = yield* sender.send("/api/v1/identity/me", read)
        expect(original.status).toBe(200)
      })
    )
    it.effect(
      "requires a signed-in sender and closes the native routes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
        const guest = browser("10.0.1.7")
        const anonymous = yield* guest.send(start, post({}))
        expect(anonymous.status).toBe(401)
        const generate = yield* guest.send("/api/auth/one-time-token/generate", read)
        expect(generate.status).toBe(404)
        const verify = yield* guest.send("/api/auth/one-time-token/verify", post({ token: "unused" }))
        expect(verify.status).toBe(404)
      })
    )
  }
)
