/**
 * Named operators on the Admin plugin: an organization admin is refused, an operator cannot set a password or change
 * a membership, and signing in as a person lasts at most an hour and records both people.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const hour = 60 * 60 * 1000
const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)

const operator = {
  id: "user_casey",
  email: "casey@example.test",
  name: "Casey Operator",
  password: "casey-long-password"
}
const person = { id: "user_dana", email: "dana@example.test", name: "Dana Member", password: "dana-long-password" }
const admin = { id: "user_alex", email: "alex@example.test", name: "Alex Admin", password: "alex-long-password" }

interface AccountRow {
  readonly id: string
  readonly name: string
  readonly email: string
  readonly banned?: boolean
}
interface SessionRow {
  readonly userId: string
  readonly impersonatedBy?: string
  readonly createdAt: Date | string
  readonly expiresAt: Date | string
}
interface ActivityRow {
  readonly action: string
  readonly operatorId: string
  readonly operatorName: string
  readonly memberId: string
  readonly memberName: string
}
interface MemberRow {
  readonly id: string
  readonly role: string
}
interface Store {
  readonly user: Array<AccountRow>
  readonly session: Array<SessionRow>
  readonly member: Array<MemberRow>
  readonly operatorActivity?: Array<ActivityRow>
}

const RequestBody = S.fromJsonString(S.Record(S.String, S.String))

const stage = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly store: Store
    readonly browser: () => {
      readonly post: (sent: {
        readonly path: string
        readonly body: Record<string, string>
      }) => Effect.Effect<{ readonly status: number; readonly body: unknown }, AuthCallFailed>
    }
  },
  AuthCallFailed
> {
  const [operatorHash, personHash, adminHash] = yield* Effect.all(
    [operator.password, person.password, admin.password].map((password) =>
      Effect.tryPromise({ try: () => hashPassword(password), catch: rejectedAuthCall })
    ),
    { concurrency: 1 }
  )
  const account = (user: typeof operator, password: string) => ({
    id: `acct_${user.id}`,
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password,
    createdAt: at(0),
    updatedAt: at(0)
  })
  const store = {
    user: [operator, person, admin].map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: true,
      createdAt: at(0),
      updatedAt: at(0)
    })),
    account: [account(operator, operatorHash), account(person, personHash), account(admin, adminHash)],
    session: [],
    verification: [],
    organization: [{ id: "org_prairie", name: "Prairie", slug: "prairie", createdAt: at(0) }],
    member: [
      {
        id: "mem_casey",
        userId: operator.id,
        organizationId: "org_prairie",
        role: "admin",
        name: operator.name,
        createdAt: at(0)
      },
      {
        id: "mem_dana",
        userId: person.id,
        organizationId: "org_prairie",
        role: "editor",
        name: person.name,
        createdAt: at(1)
      },
      {
        id: "mem_alex",
        userId: admin.id,
        organizationId: "org_prairie",
        role: "admin",
        name: admin.name,
        createdAt: at(2)
      }
    ]
  }
  const auth = betterAuth(
    composeAuth({
      rules: authOptions({
        ...choices,
        secret,
        database: memoryAdapter(store),
        baseURL: O.some(origin),
        rateLimit: false
      }),
      store: AuthStore.Enum.Postgres,
      declared: authPlugins({
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none(),
        operators: [operator.email]
      })
    })
  )
  const browser = () => {
    let jar = Cookies.empty
    const post = Effect.fnUntraced(function* (sent: {
      readonly path: string
      readonly body: Record<string, string>
    }): Effect.fn.Return<{ readonly status: number; readonly body: unknown }, AuthCallFailed> {
      const json = yield* S.encodeEffect(RequestBody)(sent.body).pipe(Effect.mapError(rejectedAuthCall))
      const headers = new Headers({ "content-type": "application/json", origin })
      const cookie = Cookies.toCookieHeader(jar)
      if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
      const response = yield* Effect.tryPromise({
        try: () => auth.handler(new Request(`${origin}/api/auth${sent.path}`, { method: "POST", headers, body: json })),
        catch: rejectedAuthCall
      })
      jar = Cookies.merge(jar, Cookies.fromSetCookie(response.headers.getSetCookie()))
      const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
      const body = Str.isEmpty(text) || !Str.startsWith("{")(text) ? text : JSON.parse(text)
      return { status: response.status, body }
    })
    return { post }
  }
  return { store, browser }
})

const signIn = (browser: ReturnType<Effect.Success<ReturnType<typeof stage>>["browser"]>, account: typeof operator) =>
  browser.post({ path: "/sign-in/email", body: { email: account.email, password: account.password } })

describe("named operators", () => {
  it.effect(
    "refuses an organization admin, and refuses an operator setting a password or changing a membership",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { store, browser } = yield* stage()
      const organizationAdmin = browser()
      const signedIn = yield* signIn(organizationAdmin, admin)
      expect(signedIn.status).toBe(200)
      const banned = yield* organizationAdmin.post({ path: "/admin/ban-user", body: { userId: person.id } })
      expect(banned.status).toBe(403)
      expect(banned.body).toMatchObject({ code: "OPERATOR_FORBIDDEN" })
      expect(store.user.find((user) => user.id === person.id)?.banned).not.toBe(true)

      const named = browser()
      expect((yield* signIn(named, operator)).status).toBe(200)
      const password = yield* named.post({
        path: "/admin/set-user-password",
        body: { userId: person.id, newPassword: "another-long-password" }
      })
      expect(password.status).toBe(404)
      const membership = yield* named.post({
        path: "/organization/update-member-role",
        body: { memberId: "mem_dana", role: "viewer" }
      })
      expect(membership.status).toBe(403)
      expect(membership.body).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP" })
      expect(store.member.find((member) => member.id === "mem_dana")?.role).toBe("editor")
    })
  )

  it.effect(
    "ends an impersonation within an hour and records the operator beside the person",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { store, browser } = yield* stage()
      const named = browser()
      expect((yield* signIn(named, operator)).status).toBe(200)
      const impersonated = yield* named.post({ path: "/admin/impersonate-user", body: { userId: person.id } })
      expect(impersonated.status).toBe(200)
      const session = store.session.find((row) => row.impersonatedBy === operator.id)
      expect(session).toBeDefined()
      const instant = (value: Date | string | undefined) =>
        DateTime.makeUnsafe(typeof value === "string" ? value : (value?.toISOString() ?? 0))
      const lived = Duration.toMillis(DateTime.distance(instant(session?.createdAt), instant(session?.expiresAt)))
      expect(lived).toBeGreaterThan(hour - 5_000)
      expect(lived).toBeLessThanOrEqual(hour + 5_000)
      expect(store.operatorActivity).toEqual([
        expect.objectContaining({
          action: "SignedInAs",
          operatorId: operator.id,
          operatorName: operator.name,
          memberId: person.id,
          memberName: person.name
        })
      ])
    })
  )
})
