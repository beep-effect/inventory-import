/**
 * Google and Microsoft callbacks, and Google One Tap's token check, against a stubbed provider. No account is created.
 * A verified address links to the existing verified account. An unverified provider address does not.
 *
 * @packageDocumentation
 */

import { createSign, generateKeyPairSync } from "node:crypto"

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { googleOneTap } from "@inventory/access-host/SocialSignIn"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const email = "ada@example.test"
const googleClient = "google-client"
const microsoftClient = "microsoft-client"
const at = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 })
const publicJwk = keys.publicKey.export({ format: "jwk" })

const google = O.some({ clientId: googleClient, clientSecret: Redacted.make("google-secret") })
const microsoft = O.some({ clientId: microsoftClient, clientSecret: Redacted.make("microsoft-secret") })

type Store = Record<string, Array<Record<string, unknown>>>
type ProviderName = "google" | "microsoft"

const signed = (payload: Record<string, unknown>) => {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "inventory-test" })).toString("base64url")
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const data = `${header}.${body}`
  const signer = createSign("RSA-SHA256")
  signer.update(data)
  return `${data}.${signer.sign(keys.privateKey).toString("base64url")}`
}

const claims = ({
  provider,
  verified
}: {
  readonly provider: ProviderName
  readonly verified: boolean
}): Record<string, unknown> => {
  const now = Math.floor(Date.now() / 1000)
  const shared = { email, email_verified: verified, name: "Ada", iat: now, exp: now + 600 }
  if (provider === "microsoft") return { ...shared, oid: "microsoft-subject", aud: microsoftClient }
  return { ...shared, sub: "google-subject", aud: googleClient, iss: "https://accounts.google.com" }
}

const tokenResponse = (token: string) =>
  Response.json({
    access_token: "access",
    refresh_token: "refresh",
    id_token: token,
    token_type: "Bearer",
    expires_in: 3600
  })

const addressOf = (input: RequestInfo | URL) => {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href
  return input.url
}

const withStub = <A, E>(token: string, run: Effect.Effect<A, E>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = globalThis.fetch.bind(globalThis)
      globalThis.fetch = (input, init) => {
        const url = addressOf(input)
        if (url.includes("oauth2.googleapis.com/token") || url.includes("/oauth2/v2.0/token")) {
          return Promise.resolve(tokenResponse(token))
        }
        if (url.includes("googleapis.com/oauth2/v3/certs")) {
          return Promise.resolve(
            Response.json({ keys: [{ ...publicJwk, kid: "inventory-test", alg: "RS256", use: "sig" }] })
          )
        }
        return original(input, init)
      }
      return original
    }),
    () => run,
    (original) =>
      Effect.sync(() => {
        globalThis.fetch = original
      })
  )

const emptyStore = (): Store => ({
  user: [],
  account: [],
  session: [],
  verification: [],
  member: [],
  organization: []
})

const accountStore = (emailVerified: boolean): Store => ({
  ...emptyStore(),
  user: [{ id: "user_ada", name: "Ada", email, emailVerified, createdAt: at, updatedAt: at }],
  account: [
    {
      id: "acct_ada",
      userId: "user_ada",
      accountId: "user_ada",
      providerId: "credential",
      createdAt: at,
      updatedAt: at
    }
  ],
  member: [{ id: "mem_ada", userId: "user_ada", organizationId: "org_ada", role: "editor", createdAt: at }]
})

const makeAuth = (store: Store) =>
  betterAuth(
    composeAuth({
      rules: authOptions({
        ...choices,
        secret,
        database: memoryAdapter(store),
        baseURL: O.some(origin),
        rateLimit: false,
        providers: { google, microsoft }
      }),
      store: AuthStore.Enum.D1,
      declared: authPlugins({
        passkeySite: O.none(),
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none(),
        oneTap: googleOneTap(google)
      })
    })
  )

const providerAccounts = (store: Store, provider: ProviderName) =>
  O.match(O.fromUndefinedOr(store["account"]), {
    onNone: () => [],
    onSome: (rows) => A.filter(rows, (row) => row["providerId"] === provider)
  })

const StartBody = S.Struct({ url: S.NonEmptyString })

const send = Effect.fnUntraced(function* ({
  auth,
  jar,
  request
}: {
  readonly auth: ReturnType<typeof makeAuth>
  readonly jar: Cookies.Cookies
  readonly request: Request
}): Effect.fn.Return<{ readonly response: Response; readonly jar: Cookies.Cookies }, AuthCallFailed> {
  const cookie = Cookies.toCookieHeader(jar)
  if (Str.isNonEmpty(cookie)) request.headers.set("cookie", cookie)
  const response = yield* Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall })
  return { response, jar: Cookies.merge(jar, Cookies.fromSetCookie(response.headers.getSetCookie())) }
})

const callback = Effect.fnUntraced(function* ({
  auth,
  provider,
  verified
}: {
  readonly auth: ReturnType<typeof makeAuth>
  readonly provider: ProviderName
  readonly verified: boolean
}): Effect.fn.Return<Response, AuthCallFailed> {
  const token = signed(claims({ provider, verified }))
  const started = yield* send({
    auth,
    jar: Cookies.empty,
    request: new Request(`${origin}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ provider, callbackURL: "/done", errorCallbackURL: "/done" })
    })
  })
  const body = yield* Effect.tryPromise({ try: () => started.response.json(), catch: rejectedAuthCall })
  const decoded = yield* S.decodeUnknownEffect(StartBody)(body).pipe(Effect.mapError(rejectedAuthCall))
  const state = yield* Effect.fromOption(O.fromNullishOr(new URL(decoded.url).searchParams.get("state"))).pipe(
    Effect.mapError(rejectedAuthCall)
  )
  const target = new URL(`/api/auth/callback/${provider}`, origin)
  target.searchParams.set("code", "stub")
  target.searchParams.set("state", state)
  const finished = yield* withStub(
    token,
    send({
      auth,
      jar: started.jar,
      request: new Request(target, { headers: { origin } })
    })
  )
  return finished.response
})

it.effect(
  "leaves Google, Microsoft and One Tap off when their credentials are absent",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const rules = authOptions({
      ...choices,
      secret,
      database: memoryAdapter(emptyStore()),
      rateLimit: false
    })
    expect(rules).not.toHaveProperty("socialProviders")
    const built = composeAuth({
      rules,
      store: AuthStore.Enum.D1,
      declared: authPlugins({
        passkeySite: O.none(),
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none()
      })
    })
    expect(A.map(built.plugins, (plugin) => plugin.id)).not.toContain("one-tap")
  })
)

it.effect(
  "a new verified address creates no account and no membership",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    for (const provider of ["google", "microsoft"] as const) {
      const store = emptyStore()
      const response = yield* callback({ auth: makeAuth(store), provider, verified: true })
      expect(response.status).toBe(302)
      expect(response.headers.get("location")).toContain("signup_disabled")
      expect(store["user"]).toHaveLength(0)
      expect(store["member"]).toHaveLength(0)
    }
  })
)

it.effect(
  "links a verified provider address to the existing verified account and adds no membership",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    for (const provider of ["google", "microsoft"] as const) {
      const store = accountStore(true)
      const response = yield* callback({ auth: makeAuth(store), provider, verified: true })
      expect(response.status).toBe(302)
      expect(response.headers.get("location")).toContain("/done")
      expect(providerAccounts(store, provider)).toHaveLength(1)
      expect(store["user"]).toHaveLength(1)
      expect(store["member"]).toHaveLength(1)
      expect(response.headers.getSetCookie().join(";")).toContain("session_token")
    }
  })
)

it.effect(
  "refuses an unverified provider email and an unverified Inventory account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const unverifiedProvider = accountStore(true)
    const providerRefused = yield* callback({
      auth: makeAuth(unverifiedProvider),
      provider: "google",
      verified: false
    })
    expect(providerRefused.status).toBe(302)
    expect(providerRefused.headers.get("location")).toContain("account_not_linked")
    expect(providerAccounts(unverifiedProvider, "google")).toHaveLength(0)

    const unverifiedAccount = accountStore(false)
    const accountRefused = yield* callback({
      auth: makeAuth(unverifiedAccount),
      provider: "microsoft",
      verified: true
    })
    expect(accountRefused.headers.get("location")).toContain("account_not_linked")
    expect(providerAccounts(unverifiedAccount, "microsoft")).toHaveLength(0)
    expect(unverifiedAccount["member"]).toHaveLength(1)
  })
)

it.effect(
  "One Tap rejects a token that does not verify and accepts a signed token for the verified account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const absent = emptyStore()
    const rejected = yield* send({
      auth: makeAuth(absent),
      jar: Cookies.empty,
      request: new Request(`${origin}/api/auth/one-tap/callback`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ idToken: "not-a-token" })
      })
    })
    expect(rejected.response.status).toBe(400)
    expect(absent["user"]).toHaveLength(0)

    const store = accountStore(true)
    const token = signed(claims({ provider: "google", verified: true }))
    const accepted = yield* withStub(
      token,
      send({
        auth: makeAuth(store),
        jar: Cookies.empty,
        request: new Request(`${origin}/api/auth/one-tap/callback`, {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify({ idToken: token })
        })
      })
    )
    expect(accepted.response.status).toBe(200)
    expect(providerAccounts(store, "google")).toHaveLength(1)
    expect(store["member"]).toHaveLength(1)
    expect(accepted.response.headers.getSetCookie().join(";")).toContain("session_token")
  })
)
