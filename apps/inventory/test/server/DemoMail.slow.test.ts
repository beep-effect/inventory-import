/**
 * An isolated mailbox on the real D1 invitation ledger, with every provider call captured in memory.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertInstanceOf, assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { vi } from "vitest"

import { D1Binding } from "@beep/d1/D1"

import { DemoTicket, demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { UserId } from "@inventory/kernel/Ids"

import { demoMailbox } from "../../src/server/DemoMail.layer.ts"
import { TestDatabase } from "./support/app.ts"

const origin = "https://inventory-website-pr-999.example.test"
const to = "delivered+invite@resend.dev"
const configFor = S.encodeEffect(
  S.fromJsonString(
    S.Struct({
      origin: S.String,
      key: S.String,
      from: S.String,
      recipients: S.Array(S.String)
    })
  )
)
const settings = { origin, key: "synthetic", from: "reviews@example.test", recipients: [to] }

const fakeModel = { fetch: vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 204 })) }
const site = Effect.gen(function* () {
  const database = yield* D1Binding
  const config = yield* configFor(settings)
  return { DB: database, MODEL: fakeModel, BETTER_AUTH_URL: origin, DEMO_MAIL: config }
})

const fakeOutbox = () => {
  const sent: Array<HttpClientRequest.HttpClientRequest> = []
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      sent.push(request)
      return HttpClientResponse.fromWeb(request, Response.json({ id: "d7ad04a1-2a1b-40b3-91ce-2ddce595eb2b" }))
    })
  )
  return { http, sent }
}

const readMail = S.decodeEffect(
  S.fromJsonString(S.Struct({ text: S.String, to: S.Array(S.String), subject: S.String }))
)
const readProof = Effect.fn("readProof")(function* (
  request: HttpClientRequest.HttpClientRequest
): Effect.fn.Return<
  { readonly message: Effect.Success<ReturnType<typeof readMail>>; readonly ticket: DemoTicket },
  S.SchemaError | Cause.NoSuchElementError
> {
  expect(request.url).toBe("https://api.resend.com/emails")
  assertInstanceOf(request.body, HttpBody.Uint8Array)
  const message = yield* readMail(new TextDecoder().decode(request.body.body))
  expect(message.to).toEqual([to])
  const link = yield* Effect.fromOption(A.get(Str.split(message.text, "\n\n"), 1))
  const url = new URL(link)
  expect(url.origin).toBe(origin)
  expect(url.pathname).toBe("/")
  expect(url.search).toBe("")
  expect(Str.startsWith(demoPaths.fragment)(url.hash)).toBe(true)
  const ticket = yield* DemoTicket.decodeEffect(Str.slice(demoPaths.fragment.length)(url.hash))
  return { message, ticket }
})

layer(TestDatabase, { timeout: "120 seconds" })("demo review mail", (it) => {
  it.effect(
    "requires the private binding, the exact HTTPS site and a provider test inbox on previews",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const bindings = yield* site
      const elsewhere = yield* configFor({ ...settings, recipients: ["someone@example.test"] })
      const mixed = yield* configFor({ ...settings, recipients: [to, "someone@example.test"] })
      const insecure = yield* configFor({ ...settings, origin: "http://inventory.example.test" })
      assertNone(demoMailbox({ DB: bindings.DB }))
      assertNone(demoMailbox({ ...bindings, DEMO_MAIL: "malformed" }))
      assertNone(demoMailbox({ ...bindings, DEMO_MAIL: elsewhere }))
      assertNone(demoMailbox({ ...bindings, DEMO_MAIL: mixed }))
      assertNone(demoMailbox({ ...bindings, BETTER_AUTH_URL: "http://inventory.example.test", DEMO_MAIL: insecure }))
      assertNone(demoMailbox({ ...bindings, BETTER_AUTH_URL: "https://other.example.test" }))
    })
  )

  it.effect(
    "mails an invitation and one short-lived return link only to the configured inbox",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const bindings = yield* site
      const { http, sent } = fakeOutbox()
      const open = yield* Effect.fromOption(demoMailbox(bindings))
      const { allows, invitations } = open(http)
      const email = yield* AccountEmail.decodeEffect(to)
      const different = yield* AccountEmail.decodeEffect("delivered+else@resend.dev")
      expect(allows(email)).toBe(true)
      expect(allows(different)).toBe(false)
      yield* invitations.issue({ email, issuerId: UserId.make("usr_fixture_issuer") })
      const [invitation] = sent
      assertDefined(invitation)
      const initial = yield* readProof(invitation)
      expect(initial.message.text).toContain("seven days")
      const first = yield* invitations.redeem(initial.ticket)
      expect(first.firstUse).toBe(true)
      yield* invitations.request(email)
      yield* invitations.request(email)
      expect(sent).toHaveLength(2)
      const [, signIn] = sent
      assertDefined(signIn)
      const returning = yield* readProof(signIn)
      expect(returning.message.text).toContain("ten minutes")
      const next = yield* invitations.redeem(returning.ticket)
      expect(next).toEqual({ firstUse: false, grant: first.grant })
    })
  )
})
