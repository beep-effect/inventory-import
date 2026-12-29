/**
 * Real sign-up, sign-in and organization changes through the browser adapter, confirmed by the server.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { AuthOrganizationId, authSessionOf } from "@beep/better-auth/BetterAuthSession"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { Credentials, NewAccount } from "@beep/better-auth/ClientSchema"

import { authServer, browser } from "./support/browser.ts"

const sessionError = (cause: unknown) => BetterAuthError.make({ operation: "Session", cause })

const dana = Result.getOrThrow(
  NewAccount.decodeResult({ name: "Dana", email: "dana@example-works.test", password: "a-long-password" })
)

describe("Better Auth's signed-in browser client", () => {
  it.effect(
    "creates the named account and signs the same account in from a fresh browser",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | BetterAuthRefused | S.SchemaError> {
      const server = authServer()
      const first = browser(server)
      yield* first.client.signUp(dana)
      const created = yield* first.getSession()
      expect(created.data?.user).toMatchObject({ email: Redacted.value(dana.email), name: dana.name })

      const fresh = browser(server)
      const capitals = yield* Credentials.decodeEffect({
        email: "DANA@EXAMPLE-WORKS.TEST",
        password: Redacted.value(dana.password)
      })
      yield* fresh.client.signIn(capitals)
      const signedIn = yield* fresh.getSession()
      expect(signedIn.data?.user).toMatchObject({
        id: created.data?.user.id,
        email: Redacted.value(dana.email),
        name: dana.name
      })
    })
  )

  it.effect(
    "fails a wrong password with Better Auth's status and sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void | BetterAuthRefused> {
      const server = authServer()
      yield* browser(server).client.signUp(dana)
      const refused = yield* browser(server)
        .client.signIn(Credentials.make({ email: dana.email, password: Redacted.make("not-the-one") }))
        .pipe(Effect.asVoid, Effect.flip)
      assertSome(refused.status, 401)
      assertSome(refused.sentence, "Invalid email or password")
    })
  )

  it.effect(
    "switches between the organizations a person belongs to, and revokes the former session cookie",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | S.SchemaError | BetterAuthRefused> {
      const server = authServer()
      const page = browser(server)
      yield* page.client.signUp(dana)
      const signedUp = yield* page.getSession()
      const userId = signedUp.data?.user.id
      assertDefined(userId)
      const prairie = { name: "Prairie Works", slug: "prairie-works" }
      const meadow = { name: "Meadow Works", slug: "meadow-works" }
      yield* Effect.forEach(
        [prairie, meadow],
        (body) =>
          Effect.tryPromise({
            try: () => server.api.createOrganization({ body: { ...body, userId } }),
            catch: sessionError
          }),
        { concurrency: 1, discard: true }
      )

      const organizations = yield* Effect.tryPromise({
        try: () => server.api.listOrganizations({ headers: page.headers() }),
        catch: sessionError
      })
      const first = A.findFirst(organizations, ({ slug }) => slug === prairie.slug)
      const second = A.findFirst(organizations, ({ slug }) => slug === meadow.slug)
      assertTrue(O.isSome(first), "Prairie Works should be stored")
      assertTrue(O.isSome(second), "Meadow Works should be stored")
      expect(organizations).toHaveLength(2)
      expect(first.value).toMatchObject(prairie)
      expect(second.value).toMatchObject(meadow)
      yield* page.client.setActiveOrganization(second.value.id)
      const before = yield* Effect.tryPromise({
        try: () => server.api.getSession({ headers: page.headers() }),
        catch: sessionError
      })
      const current = yield* authSessionOf(before)
      assertSome(
        O.flatMap(current, (session) => session.activeOrganizationId),
        AuthOrganizationId.make(second.value.id)
      )

      yield* page.client.setActiveOrganization(first.value.id)
      const formerCookie = page.headers()
      const after = yield* Effect.tryPromise({
        try: () => server.api.getSession({ headers: formerCookie }),
        catch: sessionError
      })
      const switched = yield* authSessionOf(after)
      assertSome(
        O.flatMap(switched, (session) => session.activeOrganizationId),
        AuthOrganizationId.make(first.value.id)
      )

      yield* page.client.signOut
      const revoked = yield* Effect.tryPromise({
        try: () => server.api.getSession({ headers: formerCookie }),
        catch: sessionError
      })
      expect(revoked).toBeNull()
    })
  )
})
