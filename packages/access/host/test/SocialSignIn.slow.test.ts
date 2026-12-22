/**
 * Stubbed Google, Microsoft and Discord callbacks and the token check configured by {@link googleOneTap}.
 * Google and Microsoft can match verified addresses. Discord requires an explicit link for an existing user
 * and checks the registration policy for a new user.
 *
 * @packageDocumentation
 */

import { expect, layer, vi } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as KeyFormat from "effect/crypto/KeyFormat"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { googleOneTap } from "@inventory/access-host/SocialSignIn"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const email = "ada@example.test"
const googleClient = "google-client"
const microsoftClient = "microsoft-client"
const at = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)

const google = O.some({ clientId: googleClient, clientSecret: Redacted.make("google-secret") })
const discord = O.some({ clientId: "discord-client", clientSecret: Redacted.make("discord-secret") })
const microsoft = O.some({ clientId: microsoftClient, clientSecret: Redacted.make("microsoft-secret") })

type Store = Parameters<typeof memoryAdapter>[0]

// literal-case: Better Auth's provider ids, sent to its social sign-in as written
const ProviderName = LiteralKit(["google", "microsoft"])
type ProviderName = typeof ProviderName.Type

/** The stubbed provider: the key set it publishes, as JSON, and how it signs an ID token. */
interface Provider {
  readonly keys: string
  readonly sign: (payload: UnknownValue) => Effect.Effect<string, AuthCallFailed>
}

/** A JSON body. */
const jsonBody = (value: UnknownValue) =>
  UnknownValue.FromJson.encodeEffect(value).pipe(Effect.mapError(rejectedAuthCall))

const cryptoLayer = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

/** A provider with a fresh RSA key, signing RS256 tokens as Google and Microsoft do. */
const makeProvider = Effect.fnUntraced(function* (): Effect.fn.Return<Provider, AuthCallFailed, Signature.Signature> {
  const signature = yield* Signature.Signature
  const pair = yield* signature.generateKeyPair(Signature.rsaPkcs1v15Sha256).pipe(Effect.mapError(rejectedAuthCall))
  const publicKey = yield* KeyFormat.encode(KeyFormat.jwk, pair.publicKey).pipe(Effect.mapError(rejectedAuthCall))
  const segment = (value: UnknownValue) =>
    UnknownValue.FromJson.encodeEffect(value).pipe(
      Effect.mapBoth({ onSuccess: Base64Url.encode, onFailure: rejectedAuthCall })
    )
  const sign = Effect.fnUntraced(function* (payload: UnknownValue): Effect.fn.Return<string, AuthCallFailed> {
    const header = yield* segment({ alg: "RS256", typ: "JWT", kid: "inventory-test" })
    const body = yield* segment(payload)
    const data = `${header}.${body}`
    const signed = yield* signature
      .sign(pair.privateKey, new TextEncoder().encode(data))
      .pipe(Effect.mapError(rejectedAuthCall))
    return `${data}.${Base64Url.encode(signed)}`
  })
  const keys = yield* jsonBody({ keys: [{ ...publicKey, kid: "inventory-test", alg: "RS256", use: "sig" }] })
  return { keys, sign }
})

/** The claims of an ID token for `emailAddress`, valid for ten minutes from the real clock Better Auth checks against. */
const claims = ({
  provider,
  verified,
  emailAddress
}: {
  readonly provider: ProviderName
  readonly verified: boolean
  readonly emailAddress: string
}): UnknownValue => {
  const now = Math.floor(DateTime.toEpochMillis(DateTime.nowUnsafe()) / 1000)
  const shared = { email: emailAddress, email_verified: verified, name: "Ada", iat: now, exp: now + 600 }
  return ProviderName.match(provider, {
    microsoft: () => ({ ...shared, oid: "microsoft-subject", aud: microsoftClient }),
    google: () => ({ ...shared, sub: "google-subject", aud: googleClient, iss: "https://accounts.google.com" })
  })
}

/** What the stubbed provider answers, as JSON: its token endpoint, and its key endpoint. */
interface Stubbed {
  readonly tokens: string
  readonly keys: string
}

/** The stub's answers when the token endpoint hands out `token` and `provider` publishes its keys. */
const stubOf = Effect.fnUntraced(function* ({
  token,
  provider
}: {
  readonly token: string
  readonly provider: Provider
}): Effect.fn.Return<Stubbed, AuthCallFailed> {
  const tokens = yield* jsonBody({
    access_token: "access",
    refresh_token: "refresh",
    id_token: token,
    token_type: "Bearer",
    expires_in: 3600
  })
  return { tokens, keys: provider.keys }
})

/** The stub's answer to a request for `url`, when it is one the stub serves. */
const answerOf = ({ url, stubbed }: { readonly url: string; readonly stubbed: Stubbed }): O.Option<string> => {
  if (url === "https://discord.com/api/oauth2/token") return O.some(stubbed.tokens)
  if (Str.startsWith(url, "https://discord.com/api/users/")) return O.some(stubbed.keys)
  if (Str.startsWith(url, "https://discord.com/")) return O.some("{}")
  if (Str.includes(url, "oauth2.googleapis.com/token") || Str.includes(url, "/oauth2/v2.0/token")) {
    return O.some(stubbed.tokens)
  }
  if (Str.includes(url, "googleapis.com/oauth2/v3/certs")) return O.some(stubbed.keys)
  return O.none()
}

/** A data address whose fetch answers `json` as a JSON response, so the stub answers through fetch itself. */
const dataAddress = (json: string) => `data:application/json,${encodeURIComponent(json)}`

/**
 * Runs `run` while the provider's token and key endpoints answer from the stub; every other request goes out. A stubbed
 * request is fetched again as a data URL built by {@link dataAddress} from the reply selected by {@link answerOf}.
 */
const withStub: {
  (stubbed: Stubbed): <A, E, R>(run: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A, E, R>(run: Effect.Effect<A, E, R>, stubbed: Stubbed): Effect.Effect<A, E, R>
} = dual(2, <A, E, R>(run: Effect.Effect<A, E, R>, stubbed: Stubbed): Effect.Effect<A, E, R> =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = globalThis.fetch.bind(globalThis)
      return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
        answerOf({ url: input instanceof Request ? input.url : String(input), stubbed }).pipe(
          O.match({
            onNone: () => original(input, init),
            onSome: (json) => original(dataAddress(json))
          })
        )
      )
    }),
    () => run,
    (spy) => Effect.sync(() => spy.mockRestore())
  )
)

const emptyStore = (): Store => ({
  user: [],
  account: [],
  session: [],
  verification: [],
  oauthResource: [],
  member: [],
  organization: [],
  team: [],
  teamMember: []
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

const authForRegistration = ({ store, registration }: { readonly store: Store; readonly registration: boolean }) =>
  betterAuth(
    composeAuth({
      rules: authOptions({
        ...choices,
        mayCreateAccount: O.some(() => registration),
        secret,
        database: memoryAdapter(store),
        baseURL: O.some(origin),
        rateLimit: false,
        providers: { google, microsoft, discord }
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

const makeAuth = (store: Store) => authForRegistration({ store, registration: true })

/** The accounts `store` holds that `provider` linked. */
const providerAccounts: {
  (provider: ProviderName): (store: Store) => ReadonlyArray<unknown>
  (store: Store, provider: ProviderName): ReadonlyArray<unknown>
} = dual(2, (store: Store, provider: ProviderName): ReadonlyArray<unknown> => {
  const rows = store["account"]
  assertDefined(rows)
  return A.filter(rows, (row) => row["providerId"] === provider)
})

const sessionOwners = (store: Store): ReadonlyArray<unknown> => {
  const rows = store["session"]
  assertDefined(rows)
  return A.map(rows, (row) => row["userId"])
}

/** What Better Auth answers when a social sign-in starts: the provider's address to send the browser to. */
class StartBody extends S.Opaque<StartBody, { readonly brand: unique symbol }>()(
  S.Struct({ url: S.NonEmptyString.pipe(S.annotateKey({ description: "The provider's sign-in address" })) }).pipe(
    $I.annotate("StartBody", { description: "The answer to starting a social sign-in" })
  )
) {
  static readonly FromJson = S.fromJsonString(StartBody).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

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

interface SocialAttempt {
  readonly auth: ReturnType<typeof makeAuth>
  readonly provider: ProviderName | "discord"
  readonly verified: boolean
  readonly emailAddress: string
}

const socialCallback = Effect.fnUntraced(function* ({
  auth,
  jar,
  path,
  beforeCallback,
  provider,
  verified,
  emailAddress
}: SocialAttempt & {
  readonly jar: Cookies.Cookies
  readonly path: string
  readonly beforeCallback?: () => void
}): Effect.fn.Return<Response, AuthCallFailed, Signature.Signature> {
  const stub = yield* makeProvider()
  const stubbed = yield* provider === "discord"
    ? Effect.all(
        {
          tokens: jsonBody({ access_token: "access", token_type: "Bearer", expires_in: 3600 }),
          keys: jsonBody({
            id: "123456",
            username: "Ada",
            email: emailAddress,
            verified,
            avatar: null,
            discriminator: "0"
          })
        },
        { concurrency: 1 }
      )
    : stub
        .sign(claims({ provider, verified, emailAddress }))
        .pipe(Effect.flatMap((token) => stubOf({ token, provider: stub })))
  const body = yield* jsonBody({ provider, callbackURL: "/done", errorCallbackURL: "/done" })
  const started = yield* send({
    auth,
    jar,
    request: new Request(`${origin}/api/auth/${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body
    })
  })
  const text = yield* Effect.tryPromise({ try: () => started.response.text(), catch: rejectedAuthCall })
  const decoded = yield* StartBody.FromJson.decodeEffect(text).pipe(Effect.mapError(rejectedAuthCall))
  const state = yield* Effect.fromOption(O.fromNullishOr(new URL(decoded.url).searchParams.get("state"))).pipe(
    Effect.mapError(rejectedAuthCall)
  )
  const target = new URL(`/api/auth/callback/${provider}`, origin)
  target.searchParams.set("code", "stub")
  target.searchParams.set("state", state)
  beforeCallback?.()
  const finished = yield* withStub(
    send({
      auth,
      jar: started.jar,
      request: new Request(target, { headers: R.singleton("origin", origin) })
    }),
    stubbed
  )
  return finished.response
})

const callback = (attempt: SocialAttempt) => socialCallback({ ...attempt, jar: Cookies.empty, path: "sign-in/social" })

const oneTapCallback = Effect.fnUntraced(function* ({
  auth,
  verified,
  emailAddress
}: {
  readonly auth: ReturnType<typeof makeAuth>
  readonly verified: boolean
  readonly emailAddress: string
}): Effect.fn.Return<Response, AuthCallFailed, Signature.Signature> {
  const provider = yield* makeProvider()
  const token = yield* provider.sign(claims({ provider: "google", verified, emailAddress }))
  const signedToken = yield* jsonBody({ idToken: token })
  const stubbed = yield* stubOf({ token, provider })
  const accepted = yield* withStub(
    send({
      auth,
      jar: Cookies.empty,
      request: new Request(`${origin}/api/auth/one-tap/callback`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: signedToken
      })
    }),
    stubbed
  )
  return accepted.response
})

layer(cryptoLayer)("social sign-in against a stubbed provider", (it) => {
  it.effect(
    "sends a provider return with missing state to the sign-in card",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { response } = yield* send({
        auth: makeAuth(emptyStore()),
        jar: Cookies.empty,
        request: new Request(`${origin}/api/auth/callback/google?code=stub`)
      })
      expect(response.status).toBe(302)
      expect(response.headers.get("location")).toBe("/sign-in?error=state_not_found")
    })
  )

  it.effect("leaves Google, Microsoft and One Tap off when their credentials are absent", () =>
    Effect.sync(() => {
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
    "Discord refuses an unverified profile and never links a password account by matching email",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const fresh = emptyStore()
      const rejected = yield* callback({
        auth: makeAuth(fresh),
        provider: "discord",
        verified: false,
        emailAddress: email
      })
      expect(rejected.headers.get("location")).toContain("discord_email_unverified")
      expect(fresh["user"]).toHaveLength(0)
      expect(fresh["account"]).toHaveLength(0)
      const existing = accountStore(true)
      const refused = yield* callback({
        auth: makeAuth(existing),
        provider: "discord",
        verified: true,
        emailAddress: email
      })
      expect(refused.headers.get("location")).toContain("discord_link_required")
      expect(existing["account"]).toEqual(accountStore(true)["account"])
      expect(existing["user"]).toEqual(accountStore(true)["user"])
      expect(sessionOwners(existing)).toEqual([])
    })
  )

  it.effect(
    "refuses an explicit link during support but lets an ordinary provider sign-in finish",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const store = accountStore(true)
      const auth = makeAuth(store)
      const signedIn = yield* oneTapCallback({ auth, verified: true, emailAddress: email })
      expect(signedIn.status).toBe(200)
      const jar = Cookies.fromSetCookie(signedIn.headers.getSetCookie())
      const attempt = { auth, jar, verified: true, emailAddress: email }
      const refused = yield* socialCallback({
        ...attempt,
        provider: "discord",
        path: "link-social",
        beforeCallback: () => {
          const sessions = store["session"]
          assertDefined(sessions)
          store["session"] = A.map(sessions, (session) => ({ ...session, impersonatedBy: "user_casey" }))
        }
      })
      expect(refused.headers.get("location")).toContain("OPERATOR_CANNOT_CHANGE_SIGN_IN")
      expect(store["account"]).toHaveLength(2)
      const marked = store["session"]
      assertDefined(marked)
      expect(marked).toMatchObject([{ userId: "user_ada", impersonatedBy: "user_casey" }])
      const previous = A.head(marked).pipe(O.map((row) => row["id"]))
      const ordinary = yield* socialCallback({ ...attempt, provider: "google", path: "sign-in/social" })
      expect(ordinary.headers.get("location")).toBe("/done")
      // The same browser replaces its previous session for this account on sign-in.
      expect(sessionOwners(store)).toEqual(["user_ada"])
      const sessions = store["session"]
      assertDefined(sessions)
      const current = A.head(sessions)
      expect(O.map(current, (row) => row["id"])).not.toEqual(previous)
      expect(O.flatMap(current, (row) => O.fromNullishOr(row["impersonatedBy"]))).toEqual(O.none())
    })
  )

  it.effect(
    "a signed-in user can connect a verified Discord account and sign in again without registering",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const store = accountStore(true)
      const auth = authForRegistration({ store, registration: false })
      const signedIn = yield* oneTapCallback({ auth, verified: true, emailAddress: email })
      expect(signedIn.status).toBe(200)
      const link = { jar: Cookies.fromSetCookie(signedIn.headers.getSetCookie()), path: "link-social" }
      const profile = { auth, provider: "discord", emailAddress: email } as const
      const refused = yield* socialCallback({ ...profile, verified: false, ...link })
      expect(refused.headers.get("location")).toContain("discord_email_unverified")
      expect(store["account"]).toHaveLength(2)
      const linked = yield* socialCallback({ ...profile, verified: true, ...link })
      expect(linked.headers.get("location")).toBe("/done")
      expect(store["account"]).toContainEqual(expect.objectContaining({ providerId: "discord", userId: "user_ada" }))
      const returning = yield* callback({ ...profile, verified: true })
      expect(returning.headers.get("location")).toBe("/done")
      expect(sessionOwners(store)).toEqual(["user_ada", "user_ada"])
      expect(store["account"]).toHaveLength(3)
      expect(store["user"]).toHaveLength(1)
      expect(store["member"]).toEqual(accountStore(true)["member"])
    })
  )

  it.effect(
    "Discord respects the sign-up rule for a verified new address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const denied = emptyStore()
      const profile = { provider: "discord", verified: true, emailAddress: email } as const
      const refused = yield* callback({ auth: authForRegistration({ store: denied, registration: false }), ...profile })
      expect(refused.headers.get("location")).toContain("signup_disabled")
      expect(denied["user"]).toHaveLength(0)
      expect(denied["account"]).toHaveLength(0)
      expect(sessionOwners(denied)).toEqual([])
      const allowed = emptyStore()
      const accepted = yield* callback({ auth: makeAuth(allowed), ...profile })
      expect(accepted.headers.get("location")).toBe("/done")
      expect(allowed["user"]).toHaveLength(1)
      expect(allowed["account"]).toMatchObject([{ providerId: "discord" }])
      expect(allowed["member"]).toHaveLength(0)
    })
  )

  it.effect(
    "a new verified address creates no account and no membership",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      for (const provider of ProviderName.literals) {
        const store = emptyStore()
        const response = yield* callback({ auth: makeAuth(store), provider, verified: true, emailAddress: email })
        expect(response.status).toBe(302)
        expect(response.headers.get("location")).toContain("signup_disabled")
        expect(store["user"]).toHaveLength(0)
        expect(store["member"]).toHaveLength(0)
      }
    })
  )

  it.effect(
    "links a verified provider address to the existing verified account and adds no membership",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      for (const provider of ProviderName.literals) {
        const store = accountStore(true)
        const response = yield* callback({ auth: makeAuth(store), provider, verified: true, emailAddress: email })
        expect(response.status).toBe(302)
        expect(response.headers.get("location")).toContain("/done")
        expect(providerAccounts(store, provider)).toHaveLength(1)
        expect(store["user"]).toHaveLength(1)
        expect(store["member"]).toHaveLength(1)
        expect(A.join(response.headers.getSetCookie(), ";")).toContain("session_token")
      }
    })
  )

  it.effect(
    "refuses an unverified provider email and an unverified Inventory account",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const unverifiedProvider = accountStore(true)
      const providerRefused = yield* callback({
        auth: makeAuth(unverifiedProvider),
        provider: "google",
        verified: false,
        emailAddress: email
      })
      expect(providerRefused.status).toBe(302)
      expect(providerRefused.headers.get("location")).toContain("account_not_linked")
      expect(providerAccounts(unverifiedProvider, "google")).toHaveLength(0)

      const unverifiedAccount = accountStore(false)
      const accountRefused = yield* callback({
        auth: makeAuth(unverifiedAccount),
        provider: "microsoft",
        verified: true,
        emailAddress: email
      })
      expect(accountRefused.headers.get("location")).toContain("account_not_linked")
      expect(providerAccounts(unverifiedAccount, "microsoft")).toHaveLength(0)
      expect(unverifiedAccount["member"]).toHaveLength(1)
    })
  )

  it.effect(
    "Microsoft sign-in keeps the same person when the account's email address changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const store = accountStore(true)
      const auth = makeAuth(store)
      const first = yield* callback({ auth, provider: "microsoft", verified: true, emailAddress: email })
      expect(first.status).toBe(302)
      expect(first.headers.get("location")).toContain("/done")

      const renamed = yield* callback({
        auth,
        provider: "microsoft",
        verified: true,
        emailAddress: "ada.renamed@example.test"
      })
      expect(renamed.status).toBe(302)
      expect(renamed.headers.get("location")).toContain("/done")
      expect(A.join(renamed.headers.getSetCookie(), ";")).toContain("session_token")
      expect(store["user"]).toHaveLength(1)
      expect(store["member"]).toHaveLength(1)
      expect(providerAccounts(store, "microsoft")).toHaveLength(1)
      expect(sessionOwners(store)).toEqual(["user_ada", "user_ada"])
    })
  )

  it.effect(
    "One Tap rejects a token that does not verify and accepts a signed token for the verified account",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const absent = emptyStore()
      const notAToken = yield* jsonBody({ idToken: "not-a-token" })
      const rejected = yield* send({
        auth: makeAuth(absent),
        jar: Cookies.empty,
        request: new Request(`${origin}/api/auth/one-tap/callback`, {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: notAToken
        })
      })
      expect(rejected.response.status).toBe(400)
      expect(absent["user"]).toHaveLength(0)

      const store = accountStore(true)
      const accepted = yield* oneTapCallback({ auth: makeAuth(store), verified: true, emailAddress: email })
      expect(accepted.status).toBe(200)
      expect(providerAccounts(store, "google")).toHaveLength(1)
      expect(store["member"]).toHaveLength(1)
      expect(A.join(accepted.headers.getSetCookie(), ";")).toContain("session_token")
    })
  )

  it.effect(
    "Google One Tap and ordinary Google sign-in reach the same user, and One Tap refuses unknown or unverified accounts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const unknownStore = emptyStore()
      const unknownRefused = yield* oneTapCallback({
        auth: makeAuth(unknownStore),
        verified: true,
        emailAddress: email
      })
      expect(unknownRefused.status).toBe(401)
      expect(unknownStore["user"]).toHaveLength(0)
      expect(unknownStore["member"]).toHaveLength(0)
      expect(A.join(unknownRefused.headers.getSetCookie(), ";")).not.toContain("session_token")

      const unverifiedAccount = accountStore(false)
      const accountRefused = yield* oneTapCallback({
        auth: makeAuth(unverifiedAccount),
        verified: true,
        emailAddress: email
      })
      expect(accountRefused.status).toBe(401)
      expect(providerAccounts(unverifiedAccount, "google")).toHaveLength(0)
      expect(A.join(accountRefused.headers.getSetCookie(), ";")).not.toContain("session_token")

      const unverifiedProvider = accountStore(true)
      const providerRefused = yield* oneTapCallback({
        auth: makeAuth(unverifiedProvider),
        verified: false,
        emailAddress: email
      })
      expect(providerRefused.status).toBe(401)
      expect(providerAccounts(unverifiedProvider, "google")).toHaveLength(0)
      expect(A.join(providerRefused.headers.getSetCookie(), ";")).not.toContain("session_token")

      const oauthFirst = accountStore(true)
      const authOauthFirst = makeAuth(oauthFirst)
      const oauthRes = yield* callback({
        auth: authOauthFirst,
        provider: "google",
        verified: true,
        emailAddress: email
      })
      expect(oauthRes.status).toBe(302)
      const tapAfterOauth = yield* oneTapCallback({ auth: authOauthFirst, verified: true, emailAddress: email })
      expect(tapAfterOauth.status).toBe(200)
      expect(A.join(tapAfterOauth.headers.getSetCookie(), ";")).toContain("session_token")
      expect(oauthFirst["user"]).toHaveLength(1)
      expect(providerAccounts(oauthFirst, "google")).toHaveLength(1)
      expect(sessionOwners(oauthFirst)).toEqual(["user_ada", "user_ada"])

      const tapFirst = accountStore(true)
      const authTapFirst = makeAuth(tapFirst)
      const tapRes = yield* oneTapCallback({ auth: authTapFirst, verified: true, emailAddress: email })
      expect(tapRes.status).toBe(200)
      const oauthAfterTap = yield* callback({
        auth: authTapFirst,
        provider: "google",
        verified: true,
        emailAddress: email
      })
      expect(oauthAfterTap.status).toBe(302)
      expect(oauthAfterTap.headers.get("location")).toContain("/done")
      expect(A.join(oauthAfterTap.headers.getSetCookie(), ";")).toContain("session_token")
      expect(tapFirst["user"]).toHaveLength(1)
      expect(providerAccounts(tapFirst, "google")).toHaveLength(1)
      expect(sessionOwners(tapFirst)).toEqual(["user_ada", "user_ada"])
    })
  )
})
