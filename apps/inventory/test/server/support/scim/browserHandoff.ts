/**
 * The upgraded authentication store must consume a handoff only once and preserve the surviving D1 membership.
 *
 * @packageDocumentation
 */

import { assert, expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Cookies from "effect/http/Cookies"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../../src/internal/identity.ts"
import type { Served } from "../../../../src/server/App.layer.ts"
import { testOrigin } from "../app.ts"

/** The redacted token in the handoff endpoint's request and response. */
class HandoffTokenBody extends S.Opaque<HandoffTokenBody, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.NonEmptyString.pipe(
      S.RedactedFromValue,
      S.annotateKey({ description: "The one-time browser handoff token" })
    )
  }).pipe($I.annotate("HandoffTokenBody", { description: "A one-time browser handoff token" }))
) {
  static readonly FromJson = S.fromJsonString(HandoffTokenBody).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
}

/** Race two receiving browsers against the deployed handler's PostgreSQL adapter. */
export const checkBrowserHandoff = Effect.fnUntraced(function* (input: {
  readonly site: Served
  readonly cookie: string
}): Effect.fn.Return<void, S.SchemaError> {
  const issuer = yield* input.site.serve(
    new Request(testOrigin + "/api/auth/browser-handoff/start", {
      method: "POST",
      headers: { cookie: input.cookie, origin: testOrigin, "content-type": "application/json" },
      body: "{}"
    })
  )
  expect(issuer.status).toBe(200)
  const text = yield* Effect.promise(() => issuer.text())
  const code = yield* HandoffTokenBody.FromJson.decodeEffect(text)
  const body = yield* HandoffTokenBody.FromJson.encodeEffect(code)
  const send = () =>
    input.site.serve(
      new Request(testOrigin + "/api/auth/browser-handoff/redeem", {
        method: "POST",
        headers: { origin: testOrigin, "content-type": "application/json" },
        body
      })
    )
  const replies = yield* Effect.all([send(), send()], { concurrency: 2 })
  const statuses = A.map(replies, (reply) => reply.status)
  expect(A.sort(statuses, Order.Number)).toEqual([200, 400])
  const [admitted] = A.filter(replies, (reply) => reply.status === 200)
  assert.isDefined(admitted)
  const cookie = Cookies.toCookieHeader(Cookies.fromSetCookie(admitted.headers.getSetCookie()))
  const identity = yield* input.site.serve(
    new Request(testOrigin + "/api/v1/identity/me", { headers: R.singleton("cookie", cookie) })
  )
  expect(identity.status).toBe(200)
  const member = yield* Effect.promise(() => identity.json())
  // The directory's deactivation of Dana in Prairie is held for an admin, so her Prairie membership is the one chosen.
  expect(member).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "admin" })
  const ended = yield* input.site.serve(
    new Request(testOrigin + "/api/auth/sign-out", {
      method: "POST",
      headers: { cookie: input.cookie, origin: testOrigin, "content-type": "application/json" },
      body: "{}"
    })
  )
  expect(ended.status).toBe(200)
  const surviving = yield* input.site.serve(
    new Request(testOrigin + "/api/v1/identity/me", { headers: R.singleton("cookie", cookie) })
  )
  expect(surviving.status).toBe(200)
  const stillNorthline = yield* Effect.promise(() => surviving.json())
  expect(stillNorthline).toMatchObject({ id: "mem_dana_northline", organizationId: "org_northline", role: "viewer" })
})
