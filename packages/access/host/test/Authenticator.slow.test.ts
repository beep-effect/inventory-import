/**
 * Exercise enrollment and sign-in through the HTTP handler with a synthetic mailbox and a separate browser cookie jar.
 *
 * @packageDocumentation
 */

import { assert, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { base32 } from "@better-auth/utils/base32"
import { createOTP } from "@better-auth/utils/otp"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { withStatics } from "@beep/schema/SchemaUtils"
import { withJsonText } from "@beep/schema/Wire"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import { $I } from "../src/internal/identity.ts"
import { choices, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const email = "ana@example.test"
const send = "/email-otp/send-verification-otp"
const confirm = "/sign-in/email-otp"
const enable = "/two-factor/enable"
const verify = "/two-factor/verify-totp"
const recovery = "/two-factor/verify-backup-code"
const rotate = "/two-factor/generate-backup-codes"
const original = { "x-inventory-fresh-account": "user_ana" }
const enrollment = { "x-inventory-authenticator": "enroll", ...original }

const AuthenticatorFields = S.Record(S.String, S.Union([S.String, S.Boolean])).pipe(withJsonText)

const browser = (auth: Pick<ReturnType<typeof betterAuth>, "handler">) => {
  let jar = Cookies.empty
  return Effect.fnUntraced(function* (input: {
    readonly path: string
    readonly body?: Record<string, string | boolean>
    readonly headers?: R.ReadonlyRecord<string, string>
  }): Effect.fn.Return<Response, S.SchemaError> {
    const headers = { origin, cookie: Cookies.toCookieHeader(jar), ...input.headers }
    const url = origin + "/api/auth" + input.path
    const request = P.isUndefined(input.body)
      ? new Request(url, { headers })
      : yield* AuthenticatorFields.FromJson.encodeEffect(input.body).pipe(
          Effect.map(
            (body) =>
              new Request(url, {
                method: "POST",
                headers: { ...headers, "content-type": "application/json" },
                body
              })
          )
        )
    const answer = yield* Effect.promise(() => auth.handler(request))
    jar = Cookies.merge(jar, Cookies.fromSetCookie(answer.headers.getSetCookie()))
    return answer
  })
}

const fixture = () => {
  let code = ""
  const db: Parameters<typeof memoryAdapter>[0] = {
    user: [
      {
        id: "user_ana",
        email,
        name: "Ana",
        emailVerified: true,
        twoFactorEnabled: false,
        createdAt: DateTime.toDateUtc(DateTime.makeUnsafe(0)),
        updatedAt: DateTime.toDateUtc(DateTime.makeUnsafe(0))
      }
    ],
    account: [],
    session: [],
    verification: [],
    twoFactor: [],
    member: [],
    organization: []
  }
  const rules = authOptions({
    ...choices,
    secret,
    database: memoryAdapter(db),
    baseURL: O.some(origin),
    rateLimit: false
  })
  const auth = betterAuth(
    composeAuth({
      rules,
      store: AuthStore.Enum.Postgres,
      declared: authPlugins({
        passkeySite: O.none(),
        usernames: O.none(),
        directory: O.none(),
        challenge: O.none(),
        signInCodes: O.some({
          deliver: (message) =>
            Effect.sync(() => {
              code = Redacted.value(message.code)
            }),
          deliverInvitation: () => Effect.void
        })
      })
    })
  )
  return { db, browser: () => browser(auth), code: () => code }
}

class TestAuthenticatorMaterial extends S.Opaque<TestAuthenticatorMaterial, { readonly brand: unique symbol }>()(
  S.Struct({ totpURI: S.String, backupCodes: S.NonEmptyArray(S.String) }).pipe(
    $I.annotate("TestAuthenticatorMaterial", {
      description: "Authenticator enrollment material in the synthetic browser response"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ decodeUnknownEffect: S.decodeUnknownEffect(wire) }))
  )
}

type TestApp = ReturnType<typeof fixture>
const enroll = Effect.fnUntraced(function* (app: TestApp): Effect.fn.Return<
  {
    readonly code: string
    readonly backup: string
    readonly member: ReturnType<TestApp["browser"]>
  },
  S.SchemaError
> {
  const member = app.browser()
  const request = { path: send, body: { email, type: "sign-in" } }
  yield* member(request)
  const first = yield* member({ path: confirm, body: { email, otp: app.code() } })
  expect(first.status).toBe(200)
  const status = yield* member({ path: "/authenticator/settings" })
  expect(status.status).toBe(200)
  const settings = yield* Effect.promise(() => status.json())
  expect(settings).toEqual({ enabled: false, hasPassword: false, userId: "user_ana", email })
  const otherAccount = { "x-inventory-fresh-account": "user_other" }
  const wrongSettings = yield* member({ path: "/authenticator/settings", headers: otherAccount })
  expect(wrongSettings.status).toBe(409)
  const wrongEnrollment = yield* member({ path: enable, body: {}, headers: otherAccount })
  expect(wrongEnrollment.status).toBe(409)
  const stale = yield* member({ path: enable, body: {} })
  expect(stale.status).toBe(403)
  const sent = yield* member({ ...request, headers: enrollment })
  expect(sent.status).toBe(200)
  const fresh = yield* member({ path: confirm, body: { email, otp: app.code() }, headers: enrollment })
  expect(fresh.status).toBe(200)
  const started = yield* member({ path: enable, body: {}, headers: original })
  expect(started.status).toBe(200)
  const details = yield* Effect.promise(() => started.text()).pipe(
    Effect.flatMap(TestAuthenticatorMaterial.FromJson.decodeUnknownEffect)
  )
  expect(details.backupCodes).toHaveLength(10)
  expect(app.db["user"]).toEqual([expect.objectContaining({ twoFactorEnabled: false })])
  const reused = yield* member({ path: enable, body: {} })
  expect(reused.status).toBe(403)
  const key = new URL(details.totpURI).searchParams.get("secret")
  assert.isNotNull(key)
  const authenticator = createOTP(base32.decode(key))
  const code = yield* Effect.promise(() => authenticator.totp())
  const active = yield* member({ path: verify, body: { code }, headers: enrollment })
  expect(active.status).toBe(200)
  expect(app.db["account"]).toEqual([])
  expect(app.db["user"]).toEqual([expect.objectContaining({ twoFactorEnabled: true })])

  const [backup] = details.backupCodes
  return { code, backup, member }
})

const request = { path: send, body: { email, type: "sign-in" } }
it.effect(
  "a passwordless member confirms enrollment by fresh email and signs in again with the authenticator or a single-use recovery code",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const app = fixture()
    const { code, backup } = yield* enroll(app)
    const recipient = app.browser()
    yield* recipient(request)
    const challenge = yield* recipient({ path: confirm, body: { email, otp: app.code() } })
    const offered = yield* Effect.promise(() => challenge.json())
    expect(offered).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] })
    const replacement = yield* recipient({ path: enable, body: {} })
    expect(replacement.status).toBe(403)
    const removal = yield* recipient({ path: "/two-factor/disable", body: {} })
    expect(removal.status).toBe(404)
    const wrongFreshAccount = yield* recipient({
      path: recovery,
      body: { code: backup },
      headers: { "x-inventory-fresh-account": "user_other" }
    })
    expect(wrongFreshAccount.status).toBe(409)
    expect(wrongFreshAccount.headers.getSetCookie()).toEqual([])
    const refusal = yield* Effect.promise(() => wrongFreshAccount.json())
    expect(refusal).toMatchObject({ code: "FRESH_ACCOUNT_CHANGED" })
    const recovered = yield* recipient({ path: recovery, body: { code: backup } })
    expect(recovered.status).toBe(200)
    const other = app.browser()
    yield* other(request)
    yield* other({ path: confirm, body: { email, otp: app.code() } })
    const replay = yield* other({ path: recovery, body: { code: backup } })
    expect(replay.ok).toBe(false)
    const admitted = yield* other({
      path: verify,
      body: { code },
      headers: { "x-inventory-fresh-account": "user_ana" }
    })
    expect(admitted.status).toBe(200)
  })
)

it.effect(
  "rotates the codes only after fresh sign-in and leaves the authenticator enabled",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const app = fixture()
    const { code, backup, member } = yield* enroll(app)
    const storedSessions = app.db["session"]
    assertDefined(storedSessions)
    const staleSince = yield* DateTime.now.pipe(
      Effect.map(DateTime.subtract({ hours: 25 })),
      Effect.map(DateTime.toDateUtc)
    )
    for (const row of storedSessions) row["createdAt"] = staleSince

    const stale = yield* member({ path: rotate, body: {} })
    expect(stale.status).toBe(403)
    const staleBody = yield* Effect.promise(() => stale.json())
    expect(staleBody).toMatchObject({ code: "SESSION_NOT_FRESH" })

    const fresh = app.browser()
    yield* fresh(request)
    yield* fresh({ path: confirm, body: { email, otp: app.code() } })
    const signed = yield* fresh({ path: verify, body: { code }, headers: original })
    expect(signed.status).toBe(200)

    const wrong = yield* fresh({
      path: rotate,
      body: {},
      headers: { "x-inventory-fresh-account": "user_other" }
    })
    expect(wrong.status).toBe(409)
    expect(wrong.headers.getSetCookie()).toEqual([])
    const generated = yield* fresh({ path: rotate, body: {}, headers: original })
    expect(generated.status).toBe(200)
    expect(generated.headers.get("cache-control")).toContain("no-store")
    class Rotation extends S.Opaque<Rotation, { readonly brand: unique symbol }>()(
      S.Struct({ status: S.Boolean, backupCodes: S.NonEmptyArray(S.String) })
    ) {}
    const wire = Rotation.pipe(withJsonText)
    const material = yield* Effect.promise(() => generated.text()).pipe(
      Effect.flatMap(wire.FromJson.decodeUnknownEffect)
    )
    expect(material.status).toBe(true)
    expect(material.backupCodes).toHaveLength(10)
    expect(material.backupCodes).not.toContain(backup)
    const removal = yield* fresh({ path: "/two-factor/disable", body: {} })
    expect(removal.status).toBe(404)
    const secretRead = yield* fresh({ path: "/two-factor/get-totp-uri", body: {} })
    expect(secretRead.status).toBe(404)

    const recipient = app.browser()
    yield* recipient(request)
    yield* recipient({ path: confirm, body: { email, otp: app.code() } })
    const old = yield* recipient({ path: recovery, body: { code: backup } })
    expect(old.ok).toBe(false)
    const replacement = yield* recipient({ path: recovery, body: { code: material.backupCodes[0] } })
    expect(replacement.status).toBe(200)
  })
)

it.effect(
  "enrollment is bound to the verified address and the browser that requested the fresh code",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const app = fixture()
    const member = app.browser()
    const other = app.browser()
    const request = { path: send, body: { email, type: "sign-in" } }
    yield* member(request)
    yield* member({ path: confirm, body: { email, otp: app.code() } })
    yield* other(request)
    yield* other({ path: confirm, body: { email, otp: app.code() } })

    const elsewhere = yield* member({
      path: send,
      body: { email: "another@example.test", type: "sign-in" },
      headers: enrollment
    })
    expect(elsewhere.status).toBe(403)
    yield* member({ ...request, headers: enrollment })
    const crossed = yield* other({ path: confirm, body: { email, otp: app.code() }, headers: enrollment })
    expect(crossed.status).toBe(403)
    const denied = yield* other({ path: enable, body: {} })
    expect(denied.status).toBe(403)
    expect(app.db["twoFactor"]).toEqual([])
  })
)

it.effect(
  "an expired enrollment confirmation cannot create an authenticator",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const app = fixture()
    const member = app.browser()
    const request = { path: send, body: { email, type: "sign-in" } }
    yield* member(request)
    yield* member({ path: confirm, body: { email, otp: app.code() } })
    yield* member({ ...request, headers: enrollment })
    yield* member({ path: confirm, body: { email, otp: app.code() }, headers: enrollment })
    const verification = app.db["verification"]
    assertDefined(verification)
    const [proof] = A.filter(
      verification,
      (row) => typeof row["identifier"] === "string" && Str.startsWith(row["identifier"], "authenticator-confirmed-")
    )
    assertDefined(proof)
    proof["expiresAt"] = DateTime.toDateUtc(DateTime.makeUnsafe(0))
    const expired = yield* member({ path: enable, body: {} })
    expect(expired.status).toBe(403)
    expect(app.db["twoFactor"]).toEqual([])
  })
)

it.effect(
  "sign-out withdraws the current browser's trust and leaves another browser trusted for the same account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const app = fixture()
    const { code } = yield* enroll(app)
    const shared = app.browser()
    const personal = app.browser()
    for (const open of [shared, personal]) {
      yield* open(request)
      yield* open({ path: confirm, body: { email, otp: app.code() } })
      const granted = yield* open({ path: verify, body: { code, trustDevice: true } })
      expect(granted.status).toBe(200)
    }

    const trusted = () => {
      const verification = app.db["verification"]
      assertDefined(verification)
      return A.filter(
        verification,
        (row) => typeof row["identifier"] === "string" && Str.startsWith(row["identifier"], "trust-device-")
      )
    }
    expect(trusted()).toHaveLength(2)
    const out = yield* shared({ path: "/sign-out", body: {} })
    expect(out.status).toBe(200)
    expect(trusted()).toHaveLength(1)
    yield* shared(request)
    const challenge = yield* shared({ path: confirm, body: { email, otp: app.code() } })
    const offered = yield* Effect.promise(() => challenge.json())
    expect(offered).toMatchObject({ twoFactorRedirect: true })
    yield* personal(request)
    const session = yield* personal({ path: confirm, body: { email, otp: app.code() } })
    const admitted = yield* Effect.promise(() => session.json())
    expect(admitted).toMatchObject({ user: { id: "user_ana" } })
  })
)
