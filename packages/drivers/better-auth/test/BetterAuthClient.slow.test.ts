/**
 * Real sign-up, sign-in and organization changes through the browser adapter, confirmed by the server.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { AuthOrganizationId, authSessionOf } from "@beep/better-auth/BetterAuthSession"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { Credentials, NewAccount, NewOrganization } from "@beep/better-auth/ClientSchema"

import { authServer, browser } from "./support/browser.ts"
import { authEmail } from "./support/email.ts"

const sessionError = (cause: unknown) => BetterAuthError.make({ operation: "session", cause })

/** Dana's address as Better Auth stores it and answers it, as text. */
const danaAddress = "dana@example-works.test"
const dana = NewAccount.make({ name: "Dana", email: authEmail(danaAddress), password: "a-long-password" })

describe("Better Auth's signed-in browser client", () => {
  it.effect(
    "creates the named account and signs the same account in from a fresh browser, the email typed in any case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | BetterAuthRefused> {
      const server = authServer()
      const first = browser(server)
      yield* first.client.signUp(dana)
      const created = yield* first.getSession()
      expect(created.data?.user).toMatchObject({ email: danaAddress, name: dana.name })

      const fresh = browser(server)
      yield* fresh.client.signIn(Credentials.make({ email: dana.email, password: dana.password }))
      const signedIn = yield* fresh.getSession()
      expect(signedIn.data?.user).toMatchObject({ id: created.data?.user.id, email: danaAddress, name: dana.name })

      // Typed in capitals with spaces at a second sign-in: the email is read lower-cased, the same account opens.
      const typedInCapitals = browser(server)
      yield* typedInCapitals.client.signIn(
        Credentials.make({ email: authEmail(" DANA@Example-Works.TEST "), password: dana.password })
      )
      const again = yield* typedInCapitals.getSession()
      expect(again.data?.user).toMatchObject({ id: created.data?.user.id, email: danaAddress })
    })
  )

  it.effect(
    "fails a wrong password with Better Auth's status and sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void | BetterAuthRefused> {
      const server = authServer()
      yield* browser(server).client.signUp(dana)
      const refused = yield* Effect.flip(
        browser(server).client.signIn(Credentials.make({ email: dana.email, password: "not-the-one" }))
      )
      assertSome(refused.status, 401)
      assertSome(refused.sentence, "Invalid email or password")
    })
  )

  it.effect(
    "stores the organizations, switches to the other one, and revokes the former session cookie",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | S.SchemaError | BetterAuthRefused> {
      const server = authServer()
      const page = browser(server)
      yield* page.client.signUp(dana)
      const prairie = NewOrganization.make({ name: "Prairie Works", slug: "prairie-works" })
      const meadow = NewOrganization.make({ name: "Meadow Works", slug: "meadow-works" })
      yield* page.client.createOrganization(prairie)
      yield* page.client.createOrganization(meadow)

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
