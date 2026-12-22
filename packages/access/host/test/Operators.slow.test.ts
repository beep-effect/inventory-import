/**
 * An organization admin cannot act as a named operator. {@link closedOperatorPaths} disables admin routes
 * including password changes. A separate check blocks membership changes. Signing in as another person
 * lasts at most an hour and records both people.
 *
 * @packageDocumentation
 */

import { describe, expect, it, vi } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import type { InternalAdapter } from "@better-auth/core"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { readerTags } from "@beep/locale/LocaleTag"
import { UnknownValue } from "@beep/schema/Wire"

import { quietDelivery } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { closedOperatorPaths } from "@inventory/access-host/Operators"
import { Invariant } from "@inventory/kernel/Invariant"

import { changesSignIn } from "../src/internal/changesSignIn.ts"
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
  readonly passkey: ReadonlyArray<{ readonly id: string }>
  readonly session: ReadonlyArray<SessionRow>
  readonly member: ReadonlyArray<MemberRow>
  readonly operatorActivity?: ReadonlyArray<ActivityRow>
}

const declarations = () =>
  authPlugins({
    challenge: O.none(),
    usernames: O.some(Invariant.make({ message: "Support must stop before username lookup." }).pipe(Effect.die)),
    signInCodes: O.some(quietDelivery),
    directory: O.none(),
    passkeySite: O.some(new URL(origin)),
    operators: [operator.email]
  })

const stage = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly store: Store
    readonly adapter: InternalAdapter
    readonly browser: () => {
      readonly saveSpanish: Effect.Effect<void, AuthCallFailed>
      readonly registration: Effect.Effect<Response, AuthCallFailed>
      readonly post: (sent: {
        readonly path: string
        readonly body: unknown
      }) => Effect.Effect<{ readonly status: number; readonly body: unknown }, AuthCallFailed>
    }
  },
  AuthCallFailed
> {
  const hash = (password: string) => Effect.tryPromise({ try: () => hashPassword(password), catch: rejectedAuthCall })
  const operatorHash = yield* hash(operator.password)
  const personHash = yield* hash(person.password)
  const adminHash = yield* hash(admin.password)
  const account = ({ user, password }: { readonly user: typeof operator; readonly password: string }) => ({
    id: `acct_${user.id}`,
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password,
    createdAt: at(0),
    updatedAt: at(0)
  })
  const store = {
    user: A.map([operator, person, admin], (user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: true,
      createdAt: at(0),
      updatedAt: at(0)
    })),
    account: [
      account({ user: operator, password: operatorHash }),
      account({ user: person, password: personHash }),
      account({ user: admin, password: adminHash })
    ],
    session: [],
    verification: [],
    passkey: [
      {
        id: "fixture",
        userId: person.id,
        credentialID: "fixture",
        publicKey: "fixture",
        counter: 0,
        deviceType: "singleDevice",
        backedUp: false,
        createdAt: at(0)
      }
    ],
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
      declared: declarations()
    })
  )
  const browser = () => {
    let jar = Cookies.empty
    const post = Effect.fnUntraced(function* (sent: {
      readonly path: string
      readonly body: unknown
    }): Effect.fn.Return<{ readonly status: number; readonly body: unknown }, AuthCallFailed> {
      const json = yield* UnknownValue.FromJson.encodeEffect(sent.body).pipe(Effect.mapError(rejectedAuthCall))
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
    const registration = Effect.tryPromise({
      try: () =>
        auth.handler(
          new Request(`${origin}/api/auth/passkey/generate-register-options`, {
            headers: { origin, cookie: Cookies.toCookieHeader(jar) }
          })
        ),
      catch: rejectedAuthCall
    })
    // ReaderPreferences.save calls the server API with the acting member's headers.
    const saveSpanish = Effect.tryPromise({
      try: () =>
        auth.api.updateUser({
          body: { language: readerTags.spanish },
          headers: new Headers({ origin, cookie: Cookies.toCookieHeader(jar) })
        }),
      catch: rejectedAuthCall
    }).pipe(Effect.asVoid)
    return { post, registration, saveSpanish }
  }
  const { internalAdapter } = yield* Effect.promise(() => auth.$context)
  return { store, browser, adapter: internalAdapter }
})

const signIn = ({
  browser,
  account
}: {
  readonly browser: ReturnType<Effect.Success<ReturnType<typeof stage>>["browser"]>
  readonly account: typeof operator
}) => browser.post({ path: "/sign-in/email", body: { email: account.email, password: account.password } })

describe("named operators", () => {
  it.effect(
    "refuses an organization admin, and refuses an operator setting a password or changing a membership",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { store, browser } = yield* stage()
      const organizationAdmin = browser()
      const signedIn = yield* signIn({ browser: organizationAdmin, account: admin })
      expect(signedIn.status).toBe(200)
      const banned = yield* organizationAdmin.post({ path: "/admin/ban-user", body: { userId: person.id } })
      expect(banned.status).toBe(403)
      expect(banned.body).toMatchObject({ code: "OPERATOR_FORBIDDEN" })
      const bannedPerson = A.findFirst(store.user, (user) => user.id === person.id)
      expect(O.exists(bannedPerson, (user) => user.banned === true)).toBe(false)

      const named = browser()
      expect((yield* signIn({ browser: named, account: operator })).status).toBe(200)
      const password = yield* named.post({
        path: "/admin/set-user-password",
        body: { userId: person.id, newPassword: "another-long-password" }
      })
      expect(password.status).toBe(404)
      const membership = yield* named.post({
        path: "/organization/create-team",
        body: { name: "Refused team", organizationId: "org_prairie" }
      })
      expect(membership.status).toBe(403)
      expect(membership.body).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP" })
      // A member's role is not Better Auth's to write on any stage: the route is closed before the operator is asked.
      const roleWrite = yield* named.post({
        path: "/organization/update-member-role",
        body: { memberId: "mem_dana", role: "viewer" }
      })
      expect(roleWrite.status).toBe(404)
      const dana = A.findFirst(store.member, (member) => member.id === "mem_dana")
      expect(O.exists(dana, (member) => member.role === "editor")).toBe(true)
    })
  )

  it("classifies every route in the configured credential plugins", () => {
    const plugins = A.flatMap(declarations(), (declaration) => declaration.plugins)
    const credentialPlugins = A.filter(plugins, (plugin) =>
      A.contains(["passkey", "two-factor", "member-username", "email-otp"], plugin.id)
    )
    expect(credentialPlugins).toHaveLength(4)
    const endpoints = A.flatMap(credentialPlugins, (plugin) =>
      A.flatMap(O.toArray(O.fromUndefinedOr(plugin.endpoints)), (entries) => R.values(entries))
    )
    const paths = A.getSomes(A.map(endpoints, (endpoint) => O.fromNullishOr(endpoint.path)))
    const unchanged = [
      "/sign-in/username",
      "/sign-in/email-otp",
      "/username/current",
      "/authenticator/settings",
      "/passkey/list-user-passkeys",
      "/passkey/generate-authenticate-options",
      "/passkey/verify-authentication"
    ]
    for (const path of paths) {
      expect(changesSignIn({ path }), path).toBe(!A.contains(unchanged, path))
    }
    expect(
      changesSignIn({ path: "/sign-in/email-otp", headers: new Headers({ "x-inventory-authenticator": "enroll" }) })
    ).toBe(true)
    expect(paths).toEqual(expect.arrayContaining([...unchanged, "/username/claim", "/passkey/verify-registration"]))
  })

  it.effect(
    "keeps the passkey when the support session store fails once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { browser, store, adapter } = yield* stage()
      const support = browser()
      const signedIn = yield* signIn({ browser: support, account: operator })
      expect(signedIn.status).toBe(200)
      const acting = yield* support.post({ path: "/admin/impersonate-user", body: { userId: person.id } })
      expect(acting.status).toBe(200)
      const remove = { path: "/passkey/delete-passkey", body: { id: "fixture" } }
      const reads = vi.spyOn(adapter, "findSession").mockRejectedValueOnce(new Error("store unavailable"))
      const failed = yield* support.post(remove)
      expect(failed.status).toBe(503)
      expect(failed.body).toMatchObject({ code: "SESSION_LOOKUP_UNAVAILABLE" })
      expect(reads).toHaveBeenCalledTimes(1)
      const recovered = yield* support.post(remove)
      expect(recovered.status).toBe(403)
      expect(recovered.body).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_SIGN_IN" })
      expect(store.passkey).toContainEqual(expect.objectContaining({ id: "fixture", userId: person.id }))
    })
  )

  it.effect(
    "lets support save the person's language but refuses an email change in the same session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { browser, store } = yield* stage()
      const support = browser()
      const signedIn = yield* signIn({ browser: support, account: operator })
      expect(signedIn.status).toBe(200)
      const acting = yield* support.post({ path: "/admin/impersonate-user", body: { userId: person.id } })
      expect(acting.status).toBe(200)
      yield* support.saveSpanish
      const closed = yield* support.post({ path: "/update-user", body: { language: readerTags.english } })
      expect(closed.status).toBe(404)
      const change = yield* support.post({ path: "/change-email", body: { newEmail: "new@example.test" } })
      expect(change.status).toBe(403)
      expect(change.body).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_SIGN_IN" })
      expect(store.user).toContainEqual(
        expect.objectContaining({ id: person.id, language: readerTags.spanish, email: person.email })
      )
    })
  )

  it.effect(
    "reserves passkey registration and sign-in changes for the person's own session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { browser } = yield* stage()
      const own = browser()
      const signedIn = yield* signIn({ browser: own, account: person })
      expect(signedIn.status).toBe(200)
      const options = yield* own.registration
      expect(options.status).toBe(200)

      const changed = yield* own.post({
        path: "/change-password",
        body: { currentPassword: person.password, newPassword: "another-long-password" }
      })
      expect(changed.status).toBe(200)

      const support = browser()
      const named = yield* signIn({ browser: support, account: operator })
      expect(named.status).toBe(200)
      const acting = yield* support.post({ path: "/admin/impersonate-user", body: { userId: person.id } })
      expect(acting.status).toBe(200)
      const refused = yield* support.registration
      expect(refused.status).toBe(403)
      for (const sent of [
        { path: "/passkey/verify-registration", body: { response: {} } },
        { path: "/passkey/delete-passkey", body: { id: "fixture" } },
        { path: "/username/claim", body: { username: "fixture", previous: null } },
        { path: "/email-otp/request-email-change", body: { newEmail: "new@example.test" } },
        { path: "/email-otp/change-email", body: { newEmail: "new@example.test", otp: "000000" } },
        { path: "/link-social", body: { provider: "discord" } },
        { path: "/unlink-account", body: { providerId: "discord" } },
        { path: "/two-factor/enable", body: {} },
        { path: "/two-factor/generate-backup-codes", body: {} },
        { path: "/two-factor/verify-totp", body: { code: "000000" } }
      ]) {
        const result = yield* support.post(sent)
        expect(result.status, sent.path).toBe(403)
        expect(result.body, sent.path).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_SIGN_IN" })
      }
    })
  )

  it.effect(
    "ends an impersonation within an hour and records the operator beside the person",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | Cause.NoSuchElementError> {
      const { store, browser } = yield* stage()
      const named = browser()
      const operatorSignedIn = yield* signIn({ browser: named, account: operator })
      expect(operatorSignedIn.status).toBe(200)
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

  it.effect(
    "closes unserved admin routes, refuses self actions, revokes sessions, bans and unbans, and blocks password or membership writes while impersonating an admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { store, browser } = yield* stage()
      const named = browser()
      const operatorSignedIn = yield* signIn({ browser: named, account: operator })
      expect(operatorSignedIn.status).toBe(200)

      for (const path of closedOperatorPaths) {
        const closed = yield* named.post({ path, body: { userId: person.id } })
        expect(closed.status).toBe(404)
      }

      const selfBan = yield* named.post({ path: "/admin/ban-user", body: { userId: operator.id } })
      expect(selfBan.status).toBe(400)
      expect(selfBan.body).toMatchObject({ code: "OPERATOR_FORBIDDEN" })

      const selfImpersonate = yield* named.post({ path: "/admin/impersonate-user", body: { userId: operator.id } })
      expect(selfImpersonate.status).toBe(403)
      expect(selfImpersonate.body).toMatchObject({ code: "OPERATOR_FORBIDDEN" })

      const personBrowser = browser()
      const personSignedIn = yield* signIn({ browser: personBrowser, account: person })
      expect(personSignedIn.status).toBe(200)
      expect(A.some(store.session, (row) => row.userId === person.id)).toBe(true)

      const revoked = yield* named.post({ path: "/admin/revoke-user-sessions", body: { userId: person.id } })
      expect(revoked.status).toBe(200)
      expect(A.some(store.session, (row) => row.userId === person.id)).toBe(false)

      const signedInBeforeBan = yield* signIn({ browser: browser(), account: person })
      expect(signedInBeforeBan.status).toBe(200)

      const banned = yield* named.post({
        path: "/admin/ban-user",
        body: { userId: person.id, banReason: "Policy hold" }
      })
      expect(banned.status).toBe(200)
      expect(A.some(store.session, (row) => row.userId === person.id)).toBe(false)
      const bannedRow = A.findFirst(store.user, (user) => user.id === person.id)
      expect(O.exists(bannedRow, (user) => user.banned === true)).toBe(true)

      const refusedSignIn = yield* signIn({ browser: browser(), account: person })
      expect(refusedSignIn.status).toBe(403)
      expect(refusedSignIn.body).toMatchObject({ code: "BANNED_USER" })

      const unbanned = yield* named.post({ path: "/admin/unban-user", body: { userId: person.id } })
      expect(unbanned.status).toBe(200)
      const restoredRow = A.findFirst(store.user, (user) => user.id === person.id)
      expect(O.exists(restoredRow, (user) => user.banned === false)).toBe(true)

      const restoredSignIn = yield* signIn({ browser: browser(), account: person })
      expect(restoredSignIn.status).toBe(200)

      const asAdmin = yield* named.post({ path: "/admin/impersonate-user", body: { userId: admin.id } })
      expect(asAdmin.status).toBe(200)

      const nested = yield* named.post({ path: "/admin/impersonate-user", body: { userId: person.id } })
      expect(nested.status).toBe(403)
      expect(nested.body).toMatchObject({ code: "OPERATOR_FORBIDDEN" })

      const passwordChange = yield* named.post({
        path: "/change-password",
        body: { currentPassword: admin.password, newPassword: "another-long-password" }
      })
      expect(passwordChange.status).toBe(403)
      expect(passwordChange.body).toMatchObject({ code: "OPERATOR_CANNOT_SET_PASSWORD" })

      // A role change and an invitation are closed routes on every stage: 404 before the operator is asked.
      const roleChange = yield* named.post({
        path: "/organization/update-member-role",
        body: { memberId: "mem_dana", role: "viewer" }
      })
      expect(roleChange.status).toBe(404)

      const invite = yield* named.post({
        path: "/organization/invite-member",
        body: { email: "new@example.test", role: "viewer", organizationId: "org_prairie" }
      })
      expect(invite.status).toBe(404)

      const teamCreate = yield* named.post({
        path: "/organization/create-team",
        body: { name: "Refused team", organizationId: "org_prairie" }
      })
      expect(teamCreate.status).toBe(403)
      expect(teamCreate.body).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP" })

      const roleCreate = yield* named.post({
        path: "/organization/create-role",
        body: {
          organizationId: "org_prairie",
          role: "refused-role",
          permission: { organization: ["update"], member: [], invitation: [], team: [], ac: [] },
          additionalFields: { base: "admin" }
        }
      })
      expect(roleCreate.status).toBe(403)
      expect(roleCreate.body).toMatchObject({ code: "OPERATOR_CANNOT_CHANGE_MEMBERSHIP" })

      const stopped = yield* named.post({ path: "/admin/stop-impersonating", body: {} })
      expect(stopped.status).toBe(200)
      expect(stopped.body).toMatchObject({ session: { userId: operator.id }, user: { id: operator.id } })
      expect(A.some(store.session, (row) => row.impersonatedBy === operator.id)).toBe(false)
      const repeated = yield* named.post({ path: "/admin/stop-impersonating", body: {} })
      expect(repeated.status).toBe(400)
      expect(store.operatorActivity).toEqual([
        expect.objectContaining({ action: "EndedSessions" }),
        expect.objectContaining({ action: "Banned" }),
        expect.objectContaining({ action: "Unbanned" }),
        expect.objectContaining({ action: "SignedInAs" })
      ])
    })
  )
})
