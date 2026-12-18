/**
 * Exercises the sign-in plugins from {@link authPlugins} with a stubbed OIDC issuer and a SAML assertion
 * signed by {@link samlFixture}. The OIDC tests stub discovery, token, key and userinfo responses.
 * An unverified domain, a foreign domain and another organization's member are refused.
 * Removing the Prairie membership leaves Northline's session usable.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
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
import { hashPassword } from "better-auth/crypto"
import { vi } from "vitest"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"
import { relayState, samlFixture } from "./support/signedSaml.ts"

// No TXT record until a test says which one the domain publishes.
const dns = vi.hoisted(() => ({ resolveTxt: vi.fn().mockResolvedValue([]) }))

vi.mock("node:dns/promises", () => ({
  resolveTxt: dns.resolveTxt,
  default: { resolveTxt: dns.resolveTxt }
}))

const origin = "http://inventory.localhost"
const issuer = "https://idp.prairie.test"
const password = "a-long-password"
const prairie = "org_prairie"
const northline = "org_northline"
const knownAddresses = [
  "ada@prairie.test",
  "ben@prairie.test",
  "dana@prairie.test",
  "elena@prairie.test",
  "tom@northline.test"
]
const known = (email: Redacted.Redacted<string>): boolean => A.contains(knownAddresses, Redacted.value(email))

const earlier = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)
const later = DateTime.makeUnsafe(1000).pipe(DateTime.toDateUtc)
const passwordHash = Effect.promise(() => hashPassword(password))

type Store = Parameters<typeof memoryAdapter>[0]

const cryptoLayer = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

/** A JSON body. */
const jsonBody = (value: UnknownValue) =>
  UnknownValue.FromJson.encodeEffect(value).pipe(Effect.mapError(rejectedAuthCall))

/** The stubbed issuer: the key set it publishes, as JSON, and how it signs an ID token. */
interface Issuer {
  readonly keys: string
  readonly sign: (payload: UnknownValue) => Effect.Effect<string, AuthCallFailed>
}

/** An issuer with a fresh RSA key, signing RS256 tokens. */
const makeIssuer = Effect.fnUntraced(function* (): Effect.fn.Return<Issuer, AuthCallFailed, Signature.Signature> {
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

/** The claims of an ID token for `email`, valid for ten minutes from the real clock Better Auth checks against. */
const claims = (email: string): UnknownValue => {
  const now = Math.floor(DateTime.toEpochMillis(DateTime.nowUnsafe()) / 1000)
  return {
    sub: email,
    email,
    email_verified: true,
    name: "Member",
    iss: issuer,
    aud: "prairie-client",
    iat: now,
    exp: now + 600
  }
}

/** What the stubbed issuer answers, as JSON: its discovery document and its token, key and userinfo endpoints. */
interface Stubbed {
  readonly discovery: string
  readonly tokens: string
  readonly keys: string
  readonly userInfo: string
}

/** The stub's answers when the token endpoint hands out a token for `email`. */
const stubOf = Effect.fnUntraced(function* (input: {
  readonly stub: Issuer
  readonly email: string
}): Effect.fn.Return<Stubbed, AuthCallFailed> {
  const token = yield* input.stub.sign(claims(input.email))
  const discovery = yield* jsonBody({
    issuer,
    authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`,
    jwks_uri: `${issuer}/jwks`,
    userinfo_endpoint: `${issuer}/userinfo`,
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"]
  })
  const tokens = yield* jsonBody({ access_token: "access", id_token: token, token_type: "Bearer", expires_in: 3600 })
  // The userinfo answer names the same subject as the ID token; Better Auth refuses a mismatch.
  const userInfo = yield* jsonBody({ sub: input.email, email: input.email, email_verified: true, name: "Member" })
  return { discovery, tokens, keys: input.stub.keys, userInfo }
})

/** The stub's answer to a request for `url`, when it is one the stub serves. */
const answerOf = ({ url, stubbed }: { readonly url: string; readonly stubbed: Stubbed }): O.Option<string> => {
  if (Str.includes(url, "/.well-known/openid-configuration")) return O.some(stubbed.discovery)
  if (Str.includes(url, `${issuer}/token`)) return O.some(stubbed.tokens)
  if (Str.includes(url, `${issuer}/jwks`)) return O.some(stubbed.keys)
  if (Str.includes(url, `${issuer}/userinfo`)) return O.some(stubbed.userInfo)
  return O.none()
}

/** A data address whose fetch answers `json` as a JSON response, so the stub answers through fetch itself. */
const dataAddress = (json: string) => `data:application/json,${encodeURIComponent(json)}`

/**
 * Runs `run` with the issuer's discovery, token, key and userinfo endpoints stubbed. {@link answerOf} selects a
 * stubbed response and {@link dataAddress} turns it into a URL to fetch. All other requests go out.
 */
const withIssuer = <A, E, R>(input: {
  readonly run: Effect.Effect<A, E, R>
  readonly stubbed: Stubbed
}): Effect.Effect<A, E, R> =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = globalThis.fetch.bind(globalThis)
      return vi.spyOn(globalThis, "fetch").mockImplementation((request, init) =>
        answerOf({
          url: request instanceof Request ? request.url : String(request),
          stubbed: input.stubbed
        }).pipe(
          O.match({
            onNone: () => original(request, init),
            onSome: (json) => original(dataAddress(json))
          })
        )
      )
    }),
    () => input.run,
    (spy) => Effect.sync(() => spy.mockRestore())
  )

const user = (input: { readonly id: string; readonly email: string }) => ({
  id: input.id,
  name: input.id,
  email: input.email,
  emailVerified: true,
  createdAt: earlier,
  updatedAt: earlier
})

const credential = (input: { readonly id: string; readonly userId: string; readonly hash: string }) => ({
  id: input.id,
  accountId: input.userId,
  providerId: "credential",
  userId: input.userId,
  password: input.hash,
  createdAt: earlier,
  updatedAt: earlier
})

const membership = (input: {
  readonly id: string
  readonly organizationId: string
  readonly userId: string
  readonly role: string
  readonly createdAt: Date
}) => ({ ...input, name: input.userId })

const people = [
  { id: "user_ada", email: "ada@prairie.test", account: "acct_ada" },
  { id: "user_ben", email: "ben@prairie.test", account: "acct_ben" },
  { id: "user_dana", email: "dana@prairie.test", account: "acct_dana" },
  { id: "user_elena", email: "elena@prairie.test", account: "acct_elena" },
  { id: "user_tom", email: "tom@northline.test", account: "acct_tom" }
]

const storeFor = (hash: string): Store => ({
  user: A.map(people, (person) => user(person)),
  account: A.map(people, (person) => credential({ id: person.account, userId: person.id, hash })),
  session: [],
  verification: [],
  ssoProvider: [],
  invitation: [],
  organization: [
    { id: prairie, name: "Prairie", slug: "prairie", createdAt: earlier },
    { id: northline, name: "Northline", slug: "northline", createdAt: earlier }
  ],
  member: [
    membership({ id: "mem_ada", organizationId: prairie, userId: "user_ada", role: "admin", createdAt: earlier }),
    membership({ id: "mem_ben", organizationId: prairie, userId: "user_ben", role: "editor", createdAt: earlier }),
    membership({ id: "mem_dana", organizationId: prairie, userId: "user_dana", role: "editor", createdAt: later }),
    membership({
      id: "mem_dana_northline",
      organizationId: northline,
      userId: "user_dana",
      role: "viewer",
      createdAt: earlier
    }),
    membership({
      id: "mem_elena",
      organizationId: northline,
      userId: "user_elena",
      role: "viewer",
      createdAt: earlier
    }),
    membership({ id: "mem_tom", organizationId: northline, userId: "user_tom", role: "viewer", createdAt: earlier })
  ]
})

const rowsOf = (input: { readonly store: Store; readonly model: string }): ReadonlyArray<Record<string, unknown>> => {
  const rows = input.store[input.model]
  assertDefined(rows)
  return rows
}

const duplicateVerification = vi.fn().mockRejectedValue(new Error("duplicate verification id"))

// Better Auth's reserveVerificationValue relies on the database primary-key gate rejecting a duplicate `id` insert on
// `verification` and then confirming the collision via `findOne`. The in-memory adapter skips primary-key checks.
const uniqueVerificationDatabase = (store: Store): ReturnType<typeof memoryAdapter> => {
  const base = memoryAdapter(store)
  return (options) => {
    const adapter = base(options)
    return {
      ...adapter,
      create: (input) => {
        if (
          input.model === "verification" &&
          P.hasProperty(input.data, "id") &&
          Str.isString(input.data.id) &&
          A.some(rowsOf({ store, model: "verification" }), (row) => row["id"] === input.data.id)
        ) {
          return duplicateVerification()
        }
        return adapter.create(input)
      }
    }
  }
}

// Better Auth refuses an OIDC endpoint whose host is not publicly routable unless its origin is trusted, and
// `.test` is a reserved name, so the test's identity provider is trusted beside the app's own origin.
const makeAuth = (store: Store) =>
  betterAuth({
    ...composeAuth({
      rules: authOptions({
        ...choices,
        secret,
        database: uniqueVerificationDatabase(store),
        baseURL: O.some(origin),
        rateLimit: false,
        mayCreateAccount: O.some(known)
      }),
      store: AuthStore.Enum.Postgres,
      declared: authPlugins({
        passkeySite: O.none(),
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none()
      })
    }),
    trustedOrigins: [origin, issuer]
  })

type Auth = ReturnType<typeof makeAuth>

const send = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly request: Request
}): Effect.fn.Return<{ readonly response: Response; readonly jar: Cookies.Cookies }, AuthCallFailed> {
  const cookie = Cookies.toCookieHeader(input.jar)
  if (Str.isNonEmpty(cookie)) input.request.headers.set("cookie", cookie)
  const response = yield* Effect.tryPromise({ try: () => input.auth.handler(input.request), catch: rejectedAuthCall })
  return { response, jar: Cookies.merge(input.jar, Cookies.fromSetCookie(response.headers.getSetCookie())) }
})

const text = (response: Response) => Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })

const post = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly path: string
  readonly body: UnknownValue
}): Effect.fn.Return<{ readonly response: Response; readonly jar: Cookies.Cookies }, AuthCallFailed> {
  const body = yield* jsonBody(input.body)
  return yield* send({
    auth: input.auth,
    jar: input.jar,
    request: new Request(`${origin}${input.path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body
    })
  })
})

const signIn = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly email: string
}): Effect.fn.Return<Cookies.Cookies, AuthCallFailed> {
  const signedIn = yield* post({
    auth: input.auth,
    jar: Cookies.empty,
    path: "/api/auth/sign-in/email",
    body: { email: input.email, password }
  })
  return signedIn.jar
})

const oidcBody = {
  providerId: "prairie-oidc",
  issuer,
  domain: "prairie.test",
  organizationId: prairie,
  oidcConfig: {
    issuer,
    // Every endpoint is given, so registration reads no discovery document; the callback still uses the stub.
    skipDiscovery: true,
    pkce: true,
    clientId: "prairie-client",
    clientSecret: "prairie-secret",
    discoveryEndpoint: `${issuer}/.well-known/openid-configuration`,
    authorizationEndpoint: `${issuer}/authorize`,
    tokenEndpoint: `${issuer}/token`,
    jwksEndpoint: `${issuer}/jwks`,
    userInfoEndpoint: `${issuer}/userinfo`
  }
}

/** What Better Auth answers when a provider is registered: the TXT token that proves its domain. */
class Registered extends S.Opaque<Registered, { readonly brand: unique symbol }>()(
  S.Struct({
    domainVerificationToken: S.NonEmptyString.pipe(S.annotateKey({ description: "The domain's TXT token" })),
    domainVerified: S.Boolean.pipe(S.annotateKey({ description: "Whether the domain is verified yet" }))
  }).pipe($I.annotate("Registered", { description: "The answer to registering an SSO provider" }))
) {
  static readonly FromJson = S.fromJsonString(Registered).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

/** What Better Auth answers when an SSO sign-in starts: the provider's address to send the browser to. */
class Started extends S.Opaque<Started, { readonly brand: unique symbol }>()(
  S.Struct({ url: S.NonEmptyString.pipe(S.annotateKey({ description: "The provider's sign-in address" })) }).pipe(
    $I.annotate("Started", { description: "The answer to starting an SSO sign-in" })
  )
) {
  static readonly FromJson = S.fromJsonString(Started).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

/** The session Better Auth reports, as far as the organization it opened in. */
class OpenSession extends S.Opaque<OpenSession, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.Struct({
      activeOrganizationId: S.String.pipe(
        S.annotateKey({ description: "The organization the session is open in" }),
        S.OptionFromNullishOr
      )
    }).pipe(S.annotateKey({ description: "The session" }))
  }).pipe($I.annotate("OpenSession", { description: "The answer to reading the current session" }))
) {
  static readonly FromJson = S.fromJsonString(OpenSession).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

const locationOf = (response: Response): O.Option<string> => O.fromNullishOr(response.headers.get("location"))

/** Whether the response's redirect, when it has one, says `part`. */
const redirectsTo = (input: { readonly response: Response; readonly part: string }): boolean =>
  O.exists(locationOf(input.response), (location) => Str.includes(location, input.part))

const refused = (response: Response) =>
  response.status === 401 || response.status === 403 || redirectsTo({ response, part: "error" })

const hasSessionCookie = (response: Response): boolean =>
  Cookies.fromSetCookie(response.headers.getSetCookie()).pipe(
    Cookies.toRecord,
    R.some((value, name) => Str.endsWith("session_token")(name) && Str.isNonEmpty(value))
  )

const startSaml = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly providerId: string
}): Effect.fn.Return<{ readonly jar: Cookies.Cookies; readonly redirect: string }, AuthCallFailed> {
  const started = yield* post({
    auth: input.auth,
    jar: Cookies.empty,
    path: "/api/auth/sign-in/sso",
    body: { providerId: input.providerId, callbackURL: "/done", errorCallbackURL: "/done" }
  })
  const startedText = yield* text(started.response)
  const redirect = yield* Started.FromJson.decodeEffect(startedText).pipe(Effect.mapError(rejectedAuthCall))
  return { jar: started.jar, redirect: redirect.url }
})

const postSamlAcs = (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly providerId: string
  readonly assertion: string
  readonly state: string
}) =>
  post({
    auth: input.auth,
    jar: input.jar,
    path: `/api/auth/sso/saml2/sp/acs/${input.providerId}`,
    body: { SAMLResponse: input.assertion, RelayState: input.state }
  })

const samlAttempt = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly providerId: string
  readonly serviceProvider: string
  readonly sign: (input: {
    readonly serviceProvider: string
    readonly redirect: string
    readonly email: string
    readonly assertionId: string
  }) => Effect.Effect<string, AuthCallFailed>
  readonly email: string
  readonly assertionId: string
}): Effect.fn.Return<
  {
    readonly startedJar: Cookies.Cookies
    readonly state: string
    readonly assertion: string
    readonly response: Response
    readonly jar: Cookies.Cookies
  },
  AuthCallFailed
> {
  const { jar: startedJar, redirect } = yield* startSaml({ auth: input.auth, providerId: input.providerId })
  const assertion = yield* input.sign({
    serviceProvider: input.serviceProvider,
    redirect,
    email: input.email,
    assertionId: input.assertionId
  })
  const state = yield* Effect.fromOption(relayState(redirect)).pipe(Effect.mapError(rejectedAuthCall))
  const finished = yield* postSamlAcs({
    auth: input.auth,
    jar: startedJar,
    providerId: input.providerId,
    assertion,
    state
  })
  return { startedJar, state, assertion, response: finished.response, jar: finished.jar }
})

const linked = (input: { readonly store: Store; readonly organizationId: string; readonly userId: string }) =>
  A.filter(
    rowsOf({ store: input.store, model: "member" }),
    (row) => row["organizationId"] === input.organizationId && row["userId"] === input.userId
  )

const register = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly body: UnknownValue
}): Effect.fn.Return<{ readonly status: number; readonly text: string }, AuthCallFailed> {
  const registered = yield* post({ auth: input.auth, jar: input.jar, path: "/api/auth/sso/register", body: input.body })
  const body = yield* text(registered.response)
  return { status: registered.response.status, text: body }
})

const decodeRegistered = (body: string) =>
  Registered.FromJson.decodeEffect(body).pipe(Effect.mapError(rejectedAuthCall))

const verify = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly providerId: string
  readonly token: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  dns.resolveTxt.mockResolvedValueOnce([[input.token]])
  const verified = yield* post({
    auth: input.auth,
    jar: input.jar,
    path: "/api/auth/sso/verify-domain",
    body: { providerId: input.providerId }
  })
  return verified.response
})

const oidc = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly email: string
}): Effect.fn.Return<Response, AuthCallFailed, Signature.Signature> {
  const started = yield* post({
    auth: input.auth,
    jar: Cookies.empty,
    path: "/api/auth/sign-in/sso",
    body: { providerId: "prairie-oidc", email: input.email, callbackURL: "/done", errorCallbackURL: "/done" }
  })
  // A start Better Auth refuses (an unverified domain) sends nowhere: its refusal is the answer.
  if (started.response.status !== 200) return started.response
  const startedText = yield* text(started.response)
  const body = yield* Started.FromJson.decodeEffect(startedText).pipe(Effect.mapError(rejectedAuthCall))
  const state = yield* Effect.fromOption(O.fromNullishOr(new URL(body.url).searchParams.get("state"))).pipe(
    Effect.mapError(rejectedAuthCall)
  )
  const stub = yield* makeIssuer()
  const stubbed = yield* stubOf({ stub, email: input.email })
  const target = new URL("/api/auth/sso/callback/prairie-oidc", origin)
  target.searchParams.set("code", "stub")
  target.searchParams.set("state", state)
  const finished = yield* withIssuer({
    run: send({
      auth: input.auth,
      jar: started.jar,
      request: new Request(target, { headers: R.singleton("origin", origin) })
    }),
    stubbed
  })
  return finished.response
})

const activeOrganization = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
}): Effect.fn.Return<O.Option<string>, AuthCallFailed> {
  const response = yield* send({
    auth: input.auth,
    jar: input.jar,
    request: new Request(`${origin}/api/auth/get-session`, { headers: R.singleton("origin", origin) })
  })
  const body = yield* text(response.response)
  const decoded = yield* OpenSession.FromJson.decodeEffect(body).pipe(Effect.mapError(rejectedAuthCall))
  return decoded.session.activeOrganizationId
})

layer(cryptoLayer)("organization single sign-on", (it) => {
  it.effect(
    "lets an organization admin register a provider and refuses an editor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const hash = yield* passwordHash
      const store = storeFor(hash)
      const auth = makeAuth(store)
      const editor = yield* signIn({ auth, email: "ben@prairie.test" })
      const refusedEditor = yield* register({ auth, jar: editor, body: oidcBody })
      expect(refusedEditor.status).toBe(403)
      expect(store["ssoProvider"]).toHaveLength(0)
      const admin = yield* signIn({ auth, email: "ada@prairie.test" })
      const registered = yield* register({ auth, jar: admin, body: oidcBody })
      expect(registered.status).toBe(200)
      const body = yield* decodeRegistered(registered.text)
      expect(body.domainVerified).toBe(false)
      const pending = yield* oidc({ auth, email: "dana@prairie.test" })
      expect(refused(pending)).toBe(true)
      expect(linked({ store, organizationId: prairie, userId: "user_dana" })).toHaveLength(1)
      const missingTxt = yield* post({
        auth,
        jar: admin,
        path: "/api/auth/sso/verify-domain",
        body: { providerId: "prairie-oidc" }
      })
      expect(missingTxt.response.status).toBe(502)
      const missingTxtBody = yield* text(missingTxt.response)
      expect(missingTxtBody).toContain("DOMAIN_VERIFICATION_FAILED")
      dns.resolveTxt.mockResolvedValueOnce([["wrong-token"]])
      const wrongTxt = yield* post({
        auth,
        jar: admin,
        path: "/api/auth/sso/verify-domain",
        body: { providerId: "prairie-oidc" }
      })
      expect(wrongTxt.response.status).toBe(502)
      const wrongTxtBody = yield* text(wrongTxt.response)
      expect(wrongTxtBody).toContain("DOMAIN_VERIFICATION_FAILED")
      const stillPending = yield* oidc({ auth, email: "dana@prairie.test" })
      expect(refused(stillPending)).toBe(true)
      const verified = yield* verify({
        auth,
        jar: admin,
        providerId: "prairie-oidc",
        token: body.domainVerificationToken
      })
      expect(verified.status).toBe(204)
      const alreadyVerified = yield* post({
        auth,
        jar: admin,
        path: "/api/auth/sso/verify-domain",
        body: { providerId: "prairie-oidc" }
      })
      expect(alreadyVerified.response.status).toBe(409)
      const alreadyVerifiedBody = yield* text(alreadyVerified.response)
      expect(alreadyVerifiedBody).toContain("DOMAIN_VERIFIED")
    })
  )

  it.effect(
    "opens Prairie for a current member and creates no membership for anyone else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Signature.Signature> {
      const hash = yield* passwordHash
      const store = storeFor(hash)
      const auth = makeAuth(store)
      const admin = yield* signIn({ auth, email: "ada@prairie.test" })
      const registered = yield* register({ auth, jar: admin, body: oidcBody })
      expect(registered.status).toBe(200)
      const body = yield* decodeRegistered(registered.text)
      const verified = yield* verify({
        auth,
        jar: admin,
        providerId: "prairie-oidc",
        token: body.domainVerificationToken
      })
      expect(verified.status).toBe(204)
      const dana = yield* oidc({ auth, email: "dana@prairie.test" })
      expect(dana.status).toBe(302)
      expect(redirectsTo({ response: dana, part: "/done" })).toBe(true)
      expect(redirectsTo({ response: dana, part: "error" })).toBe(false)
      expect(linked({ store, organizationId: prairie, userId: "user_dana" })).toHaveLength(1)
      expect(linked({ store, organizationId: northline, userId: "user_dana" })).toHaveLength(1)
      const session = Cookies.fromSetCookie(dana.headers.getSetCookie())
      const danaOpened = yield* activeOrganization({ auth, jar: session })
      expect(danaOpened).toEqual(O.some(prairie))
      const before = rowsOf({ store, model: "user" }).length
      const unlisted = yield* oidc({ auth, email: "sam@prairie.test" })
      expect(refused(unlisted)).toBe(true)
      expect(rowsOf({ store, model: "user" })).toHaveLength(before)
      expect(linked({ store, organizationId: prairie, userId: "user_sam" })).toHaveLength(0)
      const wrongDomain = yield* oidc({ auth, email: "tom@northline.test" })
      expect(refused(wrongDomain)).toBe(true)
      expect(linked({ store, organizationId: prairie, userId: "user_tom" })).toHaveLength(0)
      const northlineJar = yield* signIn({ auth, email: "elena@prairie.test" })
      const elenaOpened = yield* activeOrganization({ auth, jar: northlineJar })
      expect(elenaOpened).toEqual(O.some(northline))
      const cross = yield* oidc({ auth, email: "elena@prairie.test" })
      expect(refused(cross)).toBe(true)
      expect(linked({ store, organizationId: prairie, userId: "user_elena" })).toHaveLength(0)
      const elenaAfterCross = yield* activeOrganization({ auth, jar: northlineJar })
      expect(elenaAfterCross).toEqual(O.some(northline))
      const danaNorthline = yield* signIn({ auth, email: "dana@prairie.test" })
      const danaPassword = yield* activeOrganization({ auth, jar: danaNorthline })
      expect(danaPassword).toEqual(O.some(northline))
      // Removing Dana from Prairie: her Prairie row no longer names her.
      store["member"] = A.map(rowsOf({ store, model: "member" }), (row) =>
        row["id"] === "mem_dana" ? { ...row, userId: "removed" } : row
      )
      const removed = yield* oidc({ auth, email: "dana@prairie.test" })
      expect(refused(removed)).toBe(true)
      expect(linked({ store, organizationId: prairie, userId: "user_dana" })).toHaveLength(0)
      expect(linked({ store, organizationId: northline, userId: "user_dana" })).toHaveLength(1)
      const danaAfterRemoval = yield* activeOrganization({ auth, jar: danaNorthline })
      expect(danaAfterRemoval).toEqual(O.some(northline))
      const elenaAtEnd = yield* activeOrganization({ auth, jar: northlineJar })
      expect(elenaAtEnd).toEqual(O.some(northline))
    })
  )

  it.effect(
    "signs in with a signed SAML response for the same organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const hash = yield* passwordHash
      const store = storeFor(hash)
      const auth = makeAuth(store)
      const fixture = yield* samlFixture()
      const admin = yield* signIn({ auth, email: "ada@prairie.test" })
      const registered = yield* register({
        auth,
        jar: admin,
        body: {
          providerId: "prairie-saml",
          issuer: fixture.issuer,
          domain: "prairie.test",
          organizationId: prairie,
          samlConfig: {
            issuer: `${origin}/saml/prairie`,
            entryPoint: `${fixture.issuer}/sso`,
            cert: fixture.certificate,
            wantAssertionsSigned: true,
            authnRequestsSigned: false,
            callbackUrl: "/done",
            idpMetadata: { metadata: fixture.metadata, entityID: fixture.issuer },
            identifierFormat: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
            mapping: { email: "email" }
          }
        }
      })
      expect(registered.status).toBe(200)
      const body = yield* decodeRegistered(registered.text)
      expect(body.domainVerified).toBe(false)
      const pendingSaml = yield* post({
        auth,
        jar: Cookies.empty,
        path: "/api/auth/sign-in/sso",
        body: { providerId: "prairie-saml", callbackURL: "/done", errorCallbackURL: "/done" }
      })
      expect(pendingSaml.response.status).toBe(401)
      const pendingAcs = yield* post({
        auth,
        jar: Cookies.empty,
        path: "/api/auth/sso/saml2/sp/acs/prairie-saml",
        body: { SAMLResponse: "dummy" }
      })
      expect(pendingAcs.response.status).toBe(401)
      const verified = yield* verify({
        auth,
        jar: admin,
        providerId: "prairie-saml",
        token: body.domainVerificationToken
      })
      expect(verified.status).toBe(204)
      const metadata = yield* send({
        auth,
        jar: Cookies.empty,
        request: new Request(`${origin}/api/auth/sso/saml2/sp/metadata?providerId=prairie-saml`, {
          headers: R.singleton("origin", origin)
        })
      })
      const serviceProvider = yield* text(metadata.response)
      const reusedAssertionId = `_${SecureRandom.uuidV4Unsafe()}`
      const firstAttempt = yield* samlAttempt({
        auth,
        providerId: "prairie-saml",
        serviceProvider,
        sign: fixture.sign,
        email: "dana@prairie.test",
        assertionId: reusedAssertionId
      })
      expect(firstAttempt.response.status).toBe(302)
      expect(redirectsTo({ response: firstAttempt.response, part: "/done" })).toBe(true)
      expect(redirectsTo({ response: firstAttempt.response, part: "error" })).toBe(false)
      expect(hasSessionCookie(firstAttempt.response)).toBe(true)
      expect(linked({ store, organizationId: prairie, userId: "user_dana" })).toHaveLength(1)
      const opened = yield* activeOrganization({ auth, jar: firstAttempt.jar })
      expect(opened).toEqual(O.some(prairie))

      // Replaying the exact signed SAML response and RelayState is refused without opening a session.
      const exactReplay = yield* postSamlAcs({
        auth,
        jar: firstAttempt.startedJar,
        providerId: "prairie-saml",
        assertion: firstAttempt.assertion,
        state: firstAttempt.state
      })
      expect(refused(exactReplay.response)).toBe(true)
      expect(hasSessionCookie(exactReplay.response)).toBe(false)

      // Reusing the same Assertion ID on a fresh InResponseTo is refused as replay_detected.
      const idReplay = yield* samlAttempt({
        auth,
        providerId: "prairie-saml",
        serviceProvider,
        sign: fixture.sign,
        email: "dana@prairie.test",
        assertionId: reusedAssertionId
      })
      expect(redirectsTo({ response: idReplay.response, part: "error=replay_detected" })).toBe(true)
      expect(hasSessionCookie(idReplay.response)).toBe(false)

      // An unlisted SAML subject is refused and creates no user or membership.
      const usersBefore = rowsOf({ store, model: "user" }).length
      const unlisted = yield* samlAttempt({
        auth,
        providerId: "prairie-saml",
        serviceProvider,
        sign: fixture.sign,
        email: "sam@prairie.test",
        assertionId: `_${SecureRandom.uuidV4Unsafe()}`
      })
      expect(refused(unlisted.response)).toBe(true)
      expect(hasSessionCookie(unlisted.response)).toBe(false)
      expect(rowsOf({ store, model: "user" })).toHaveLength(usersBefore)
      expect(linked({ store, organizationId: prairie, userId: "user_sam" })).toHaveLength(0)

      // A verified Northline member on the domain with no Prairie membership is refused for Prairie.
      const wrongOrg = yield* samlAttempt({
        auth,
        providerId: "prairie-saml",
        serviceProvider,
        sign: fixture.sign,
        email: "elena@prairie.test",
        assertionId: `_${SecureRandom.uuidV4Unsafe()}`
      })
      expect(refused(wrongOrg.response)).toBe(true)
      expect(hasSessionCookie(wrongOrg.response)).toBe(false)
      expect(linked({ store, organizationId: prairie, userId: "user_elena" })).toHaveLength(0)

      // Removing Dana's Prairie membership refuses Prairie SAML sign-in while her Northline session stays open.
      const danaNorthline = yield* signIn({ auth, email: "dana@prairie.test" })
      const danaBeforeRemoval = yield* activeOrganization({ auth, jar: danaNorthline })
      expect(danaBeforeRemoval).toEqual(O.some(northline))
      store["member"] = A.map(rowsOf({ store, model: "member" }), (row) =>
        row["id"] === "mem_dana" ? { ...row, userId: "removed" } : row
      )
      const afterRemoval = yield* samlAttempt({
        auth,
        providerId: "prairie-saml",
        serviceProvider,
        sign: fixture.sign,
        email: "dana@prairie.test",
        assertionId: `_${SecureRandom.uuidV4Unsafe()}`
      })
      expect(refused(afterRemoval.response)).toBe(true)
      expect(hasSessionCookie(afterRemoval.response)).toBe(false)
      expect(linked({ store, organizationId: prairie, userId: "user_dana" })).toHaveLength(0)
      expect(linked({ store, organizationId: northline, userId: "user_dana" })).toHaveLength(1)
      const danaAfterRemoval = yield* activeOrganization({ auth, jar: danaNorthline })
      expect(danaAfterRemoval).toEqual(O.some(northline))
    })
  )
})
