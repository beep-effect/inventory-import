/**
 * Named operators on the Admin plugin: an organization admin is refused, an operator cannot set a password or change
 * a membership, and signing in as a person lasts at most an hour and records both people.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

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
  readonly user: ReadonlyArray<AccountRow>
  readonly session: ReadonlyArray<SessionRow>
  readonly member: ReadonlyArray<MemberRow>
  readonly operatorActivity?: ReadonlyArray<ActivityRow>
}

const RequestBody = S.Record(S.String, S.String).pipe(
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
  }))
)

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
  const hash = (password: string) => Effect.tryPromise({ try: () => hashPassword(password), catch: rejectedAuthCall })
  const operatorHash = yield* hash(operator.password)
  const personHash = yield* hash(person.password)
  const adminHash = yield* hash(admin.password)
  const store = {
    user: A.map([operator, person, admin], (user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: true,
      createdAt: at(0),
      updatedAt: at(0)
    })),
    account: A.map(
      [
        { user: operator, password: operatorHash },
        { user: person, password: personHash },
        { user: admin, password: adminHash }
      ],
      ({ user, password }) => ({
        id: `acct_${user.id}`,
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password,
        createdAt: at(0),
        updatedAt: at(0)
      })
    ),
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
        passkeySite: O.none(),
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
      const json = yield* RequestBody.FromJson.encodeEffect(sent.body).pipe(Effect.mapError(rejectedAuthCall))
      const headers = new Headers({ "content-type": "application/json", origin })
      const cookie = Cookies.toCookieHeader(jar)
      if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
      const response = yield* Effect.tryPromise({
        try: () => auth.handler(new Request(`${origin}/api/auth${sent.path}`, { method: "POST", headers, body: json })),
        catch: rejectedAuthCall
      })
      jar = Cookies.merge(jar, Cookies.fromSetCookie(response.headers.getSetCookie()))
      const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
      const body = yield* Str.isEmpty(text) || !Str.startsWith("{")(text)
        ? Effect.succeed(text)
        : UnknownValue.FromJson.decodeEffect(text).pipe(Effect.mapError(rejectedAuthCall))
      return { status: response.status, body }
    })
    return { post }
  }
  return { store, browser }
})

type Browser = ReturnType<Effect.Success<ReturnType<typeof stage>>["browser"]>
type Answer = Effect.Effect<{ readonly status: number; readonly body: unknown }, AuthCallFailed>

const signIn: {
  (account: typeof operator): (browser: Browser) => Answer
  (browser: Browser, account: typeof operator): Answer
} = dual(2, (browser: Browser, account: typeof operator): Answer =>
  browser.post({ path: "/sign-in/email", body: { email: account.email, password: account.password } })
)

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
      const bannedPerson = A.findFirst(store.user, (user) => user.id === person.id)
      expect(O.exists(bannedPerson, (user) => user.banned === true)).toBe(false)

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
      const dana = A.findFirst(store.member, (member) => member.id === "mem_dana")
      expect(O.exists(dana, (member) => member.role === "editor")).toBe(true)
    })
  )

  it.effect(
    "ends an impersonation within an hour and records the operator beside the person",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | Cause.NoSuchElementError> {
      const { store, browser } = yield* stage()
      const named = browser()
      expect((yield* signIn(named, operator)).status).toBe(200)
      const impersonated = yield* named.post({ path: "/admin/impersonate-user", body: { userId: person.id } })
      expect(impersonated.status).toBe(200)
      const session = yield* Effect.fromOption(A.findFirst(store.session, (row) => row.impersonatedBy === operator.id))
      const instant = (value: Date | string) =>
        DateTime.makeUnsafe(typeof value === "string" ? value : value.toISOString())
      const lived = pipe(DateTime.distance(instant(session.createdAt), instant(session.expiresAt)), Duration.toMillis)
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
