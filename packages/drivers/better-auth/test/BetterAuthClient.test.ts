/**
 * Browser adapter refusals from unauthenticated requests and synthetic upstream answers.
 *
 * @packageDocumentation
 */
import { makeBetterAuthClient } from "@beep/better-auth/Client"
import { ClientAnswer, NewOrganization } from "@beep/better-auth/ClientSchema"
import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import { vi } from "vitest"
import { makeBrowserClient } from "../src/internal/browserClient.ts"
import { authServer, browser, origin } from "./support/browser.ts"

const clientWithFetch = (customFetchImpl: typeof fetch) =>
  makeBetterAuthClient(Effect.sync(() => makeBrowserClient({ baseURL: origin, fetchOptions: { customFetchImpl } })))

const clientWithResponse = (response: Response) => clientWithFetch(vi.fn<typeof fetch>().mockResolvedValue(response))

describe("Better Auth's browser client refusals", () => {
  it.effect("fails what needs a session when the browser sends none", () =>
    Effect.gen(function* () {
      const { client } = browser(authServer())
      const made = yield* Effect.flip(
        client.createOrganization(NewOrganization.make({ name: "Example Works", slug: "example-works" }))
      )
      assertSome(made.status, 401)
      const chosen = yield* Effect.flip(client.setActiveOrganization("org_prairie"))
      assertSome(chosen.status, 401)
    })
  )

  it.effect("fails with no status when no answer comes", () =>
    Effect.gen(function* () {
      const client = clientWithFetch(() => {
        throw new TypeError("Failed to fetch")
      })
      const refused = yield* Effect.flip(client.signOut)
      assertNone(refused.status)
      assertNone(refused.sentence)
    })
  )

  it.effect("fails without a status or sentence when the answer is malformed", () =>
    Effect.gen(function* () {
      const client = clientWithResponse(Response.json({ message: null }, { status: 400 }))
      const refused = yield* Effect.flip(client.signOut)
      assertNone(refused.status)
      assertNone(refused.sentence)
    })
  )

  it.effect("retains a rate-limit status when the server gives no sentence", () =>
    Effect.gen(function* () {
      const client = clientWithResponse(Response.json({}, { status: 429 }))
      const refused = yield* Effect.flip(client.signOut)
      assertSome(refused.status, 429)
      assertNone(refused.sentence)
    })
  )
})

describe("the SDK's message field", () => {
  const decode = S.decodeUnknownEffect(ClientAnswer)

  it.effect("accepts omission and explicit undefined, and encodes None as omission", () =>
    Effect.gen(function* () {
      const omitted = yield* decode({ error: { status: 429 } })
      const explicit = yield* decode({ error: { status: 429, message: undefined } })
      assertSome(omitted.error, { status: 429, message: O.none() })
      assertSome(explicit.error, omitted.error.value)
      const encoded = yield* S.encodeEffect(ClientAnswer)(explicit)
      expect(encoded).toStrictEqual({ error: { status: 429 } })
    })
  )

  it.effect("retains both empty and non-empty strings and rejects null", () =>
    Effect.gen(function* () {
      const empty = yield* decode({ error: { status: 429, message: "" } })
      const text = yield* decode({ error: { status: 429, message: "Try again." } })
      assertSome(empty.error, { status: 429, message: O.some("") })
      assertSome(text.error, { status: 429, message: O.some("Try again.") })
      const issue = yield* Effect.flip(decode({ error: { status: 429, message: null } }))
      expect(issue.message).toContain('["error"]["message"]')
    })
  )
})
