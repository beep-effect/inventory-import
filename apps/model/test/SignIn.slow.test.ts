/** Site-issued cookies read by the Worker's own Better Auth adapter over the same memory store. */
import { expect, layer, vi } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { AuthStore, modelAuth } from "./support/modelAuth.ts"
import type { SiteAuthError } from "./support/signIn.ts"
import {
  SignUp,
  signedInMember,
  siteAuth,
  siteExpiry,
  siteOperation,
  siteSecret,
  withWorkerSettings
} from "./support/signIn.ts"

const ana = SignUp.make({
  email: "ana@example.test",
  memberId: MemberId.make("mem_ana"),
  organizationId: OrganizationId.make("org_prairie"),
  role: "editor"
})

/** Better Auth reads Date directly. Restore it when the renewal test exits. */
const twoDaysOn = Effect.acquireRelease(
  Effect.sync(() =>
    vi.useFakeTimers({ toFake: ["Date"], now: vi.getRealSystemTime() + Duration.toMillis(Duration.days(2)) })
  ),
  () => Effect.sync(() => vi.useRealTimers())
)

layer(modelAuth({ BETTER_AUTH_SECURE_COOKIES: "false" }), { buildPerTest: true })("insecure site cookies", (it) => {
  it.effect(
    "reads the site's session and acquires the auth database once per execution",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, BetterAuthError | SiteAuthError, BetterAuth | AuthStore> {
        const auth = yield* BetterAuth
        const store = yield* AuthStore
        const signedIn = yield* signedInMember({ store: store.rows, member: ana, secureCookies: false })
        const read = auth.session(new Headers({ cookie: signedIn.cookie }))
        const first = yield* Effect.gen(function* () {
          const session = yield* read
          const again = yield* read
          expect(again).toEqual(session)
          // toEqual passes on any two Redacted values; the email is compared opened.
          expect(O.map(again, (read) => Redacted.value(read.email))).toEqual(
            O.map(session, (read) => Redacted.value(read.email))
          )
          const acquired = yield* Ref.get(store.acquired)
          expect(acquired).toBe(1)
          const released = yield* Ref.get(store.released)
          expect(released).toBe(0)
          return session
        }).pipe(Effect.scoped)
        const releasedAfterFirst = yield* Ref.get(store.released)
        expect(releasedAfterFirst).toBe(1)
        assertSome(
          O.map(first, (session) => session.userId),
          signedIn.userId
        )
        assertSome(
          O.map(first, (session) => Redacted.value(session.email)),
          ana.email
        )
        assertSome(O.flatMap(first, (session) => session.activeOrganizationId).pipe(O.map(String)), ana.organizationId)
        assertTrue(O.isSome(signedIn.sessionEnds), "The site's signed-in session must have an expiry")
        assertSome(
          O.map(first, (session) => session.expiresAt),
          signedIn.sessionEnds.value
        )
        const second = yield* read.pipe(Effect.scoped)
        expect(second).toEqual(first)
        expect(O.map(second, (read) => Redacted.value(read.email))).toEqual(
          O.map(first, (read) => Redacted.value(read.email))
        )
        const acquiredAfterSecond = yield* Ref.get(store.acquired)
        expect(acquiredAfterSecond).toBe(2)
        const releasedAfterSecond = yield* Ref.get(store.released)
        expect(releasedAfterSecond).toBe(2)
      },
      withWorkerSettings(O.some(siteSecret))
    )
  )

  it.effect(
    "reads nobody from a cookie signed with another secret",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, BetterAuthError | SiteAuthError, BetterAuth | AuthStore> {
        const auth = yield* BetterAuth
        const store = yield* AuthStore
        const signedIn = yield* signedInMember({ store: store.rows, member: ana, secureCookies: false })
        const session = yield* auth.session(new Headers({ cookie: signedIn.cookie }))
        assertNone(session)
      },
      Effect.scoped,
      withWorkerSettings(O.some("another-secret-of-thirty-two-characters-or-more"))
    )
  )

  it.effect(
    "leaves renewal and the renewed cookie to the site's next read",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, BetterAuthError | SiteAuthError, BetterAuth | AuthStore | Scope.Scope> {
        const auth = yield* BetterAuth
        const store = yield* AuthStore
        const signedIn = yield* signedInMember({ store: store.rows, member: ana, secureCookies: false })
        yield* twoDaysOn
        const session = yield* auth.session(new Headers({ cookie: signedIn.cookie }))
        assertTrue(O.isSome(signedIn.sessionEnds), "The site's signed-in session must have an expiry")
        assertSome(
          O.map(session, (read) => read.expiresAt),
          signedIn.sessionEnds.value
        )
        const onSite = yield* siteOperation("getSession (renewal)")(() =>
          siteAuth({ store: store.rows, secureCookies: false }).api.getSession({
            headers: new Headers({ cookie: signedIn.cookie }),
            returnHeaders: true
          })
        )
        expect(onSite.headers.get("set-cookie")).toContain("inventory.session_token=")
        const renewed = yield* siteExpiry(onSite.response)
        assertTrue(O.isSome(renewed), "The renewed site session must have an expiry")
        expect(DateTime.isGreaterThan(renewed.value, signedIn.sessionEnds.value)).toBe(true)
      },
      Effect.scoped,
      withWorkerSettings(O.some(siteSecret))
    )
  )
})

for (const [name, settings] of [
  ["explicitly enabled", { BETTER_AUTH_SECURE_COOKIES: "true" }],
  ["unset", {}]
] as const) {
  layer(modelAuth(settings), { buildPerTest: true })(`Secure cookies with the setting ${name}`, (it) => {
    it.effect(
      "reads the HTTPS site's Secure session cookie",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, BetterAuthError | SiteAuthError, BetterAuth | AuthStore> {
          const auth = yield* BetterAuth
          const store = yield* AuthStore
          const signedIn = yield* signedInMember({ store: store.rows, member: ana, secureCookies: true })
          expect(signedIn.cookie).toContain("__Secure-inventory.session_token=")
          const session = yield* auth.session(new Headers({ cookie: signedIn.cookie }))
          assertSome(
            O.map(session, (read) => read.userId),
            signedIn.userId
          )
        },
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )
  })
}
