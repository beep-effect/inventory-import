/**
 * OIDC and SAML sign-in against a stubbed issuer and a signed assertion. An unverified domain, a foreign domain and
 * another organization's member are refused. Removing the Prairie membership leaves Northline's session usable.
 *
 * @packageDocumentation
 */

import { createSign, generateKeyPairSync } from "node:crypto"

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"
import { vi } from "vitest"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"
import { relayState, samlFixture } from "./support/signedSaml.ts"

const dns = vi.hoisted(() => ({ resolveTxt: vi.fn(async () => [] as ReadonlyArray<ReadonlyArray<string>>) }))

vi.mock("node:dns/promises", () => ({
  resolveTxt: dns.resolveTxt,
  default: { resolveTxt: dns.resolveTxt }
}))

const origin = "http://inventory.localhost"
const password = "a-long-password"
const prairie = "org_prairie"
const northline = "org_northline"
const known = (email: string) =>
  email === "ada@prairie.test" ||
  email === "ben@prairie.test" ||
  email === "dana@prairie.test" ||
  email === "elena@prairie.test" ||
  email === "tom@northline.test"

const earlier = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)
const later = DateTime.makeUnsafe(1000).pipe(DateTime.toDateUtc)
const keys = generateKeyPairSync("rsa", { modulusLength: 2048 })
const publicJwk = keys.publicKey.export({ format: "jwk" })
const passwordHash = Effect.promise(() => hashPassword(password))

type Store = Record<string, Array<Record<string, unknown>>>
type Auth = ReturnType<typeof betterAuth>

const signed = (email: string) => {
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "inventory-test" })).toString("base64url")
  const body = Buffer.from(
    JSON.stringify({
      sub: email,
      email,
      email_verified: true,
      name: "Member",
      iss: "https://idp.prairie.test",
      aud: "prairie-client",
      iat: now,
      exp: now + 600
    })
  ).toString("base64url")
  const data = `${header}.${body}`
  const signer = createSign("RSA-SHA256")
  signer.update(data)
  return `${data}.${signer.sign(keys.privateKey).toString("base64url")}`
}

const addressOf = (input: RequestInfo | URL) => {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href
  return input.url
}

const discovery = {
  issuer: "https://idp.prairie.test",
  authorization_endpoint: "https://idp.prairie.test/authorize",
  token_endpoint: "https://idp.prairie.test/token",
  jwks_uri: "https://idp.prairie.test/jwks",
  userinfo_endpoint: "https://idp.prairie.test/userinfo",
  response_types_supported: ["code"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256"]
}

const withIssuer = <A, E>(token: string, run: Effect.Effect<A, E>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = globalThis.fetch.bind(globalThis)
      globalThis.fetch = (input, init) => {
        const url = addressOf(input)
        if (url.includes("/.well-known/openid-configuration")) return Promise.resolve(Response.json(discovery))
        if (url.includes("/token")) {
          return Promise.resolve(
            Response.json({ access_token: "access", id_token: token, token_type: "Bearer", expires_in: 3600 })
          )
        }
        if (url.includes("/jwks")) {
          return Promise.resolve(
            Response.json({ keys: [{ ...publicJwk, kid: "inventory-test", alg: "RS256", use: "sig" }] })
          )
        }
        return original(input, init)
      }
      return original
    }),
    () => run,
    (original) => Effect.sync(() => (globalThis.fetch = original))
  )

const user = (id: string, email: string) => ({
  id,
  name: id,
  email,
  emailVerified: true,
  createdAt: earlier,
  updatedAt: earlier
})

const credential = (id: string, userId: string, hash: string) => ({
  id,
  accountId: userId,
  providerId: "credential",
  userId,
  password: hash,
  createdAt: earlier,
  updatedAt: earlier
})

const membership = (id: string, organizationId: string, userId: string, role: string, createdAt: Date) => ({
  id,
  organizationId,
  userId,
  role,
  name: userId,
  createdAt
})

const storeFor = (hash: string): Store => ({
  user: [
    user("user_ada", "ada@prairie.test"),
    user("user_ben", "ben@prairie.test"),
    user("user_dana", "dana@prairie.test"),
    user("user_elena", "elena@prairie.test"),
    user("user_tom", "tom@northline.test")
  ],
  account: [
    credential("acct_ada", "user_ada", hash),
    credential("acct_ben", "user_ben", hash),
    credential("acct_dana", "user_dana", hash),
    credential("acct_elena", "user_elena", hash),
    credential("acct_tom", "user_tom", hash)
  ],
  session: [],
  verification: [],
  ssoProvider: [],
  invitation: [],
  organization: [
    { id: prairie, name: "Prairie", slug: "prairie", createdAt: earlier },
    { id: northline, name: "Northline", slug: "northline", createdAt: earlier }
  ],
  member: [
    membership("mem_ada", prairie, "user_ada", "admin", earlier),
    membership("mem_ben", prairie, "user_ben", "editor", earlier),
    membership("mem_dana", prairie, "user_dana", "editor", later),
    membership("mem_dana_northline", northline, "user_dana", "viewer", earlier),
    membership("mem_elena", northline, "user_elena", "viewer", earlier),
    membership("mem_tom", northline, "user_tom", "viewer", earlier)
  ]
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
    })
  )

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

const json = Effect.fnUntraced(function* (response: Response): Effect.fn.Return<unknown, AuthCallFailed> {
  return yield* Effect.tryPromise({ try: () => response.json(), catch: rejectedAuthCall })
})

const signIn = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly email: string
}): Effect.fn.Return<Cookies.Cookies, AuthCallFailed> {
  const signedIn = yield* send({
    auth: input.auth,
    jar: Cookies.empty,
    request: new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ email: input.email, password })
    })
  })
  return signedIn.jar
})

const oidcBody = {
  providerId: "prairie-oidc",
  issuer: "https://idp.prairie.test",
  domain: "prairie.test",
  organizationId: prairie,
  oidcConfig: {
    issuer: "https://idp.prairie.test",
    pkce: true,
    clientId: "prairie-client",
    clientSecret: "prairie-secret",
    discoveryEndpoint: "https://idp.prairie.test/.well-known/openid-configuration",
    authorizationEndpoint: "https://idp.prairie.test/authorize",
    tokenEndpoint: "https://idp.prairie.test/token",
    jwksEndpoint: "https://idp.prairie.test/jwks",
    userInfoEndpoint: "https://idp.prairie.test/userinfo"
  }
}

const Registered = S.Struct({ domainVerificationToken: S.NonEmptyString, domainVerified: S.Boolean })
const Started = S.Struct({ url: S.NonEmptyString })
const OpenSession = S.Struct({
  session: S.Struct({
    activeOrganizationId: S.String.pipe(S.OptionFromNullishOr)
  })
})

const locationOf = (response: Response) =>
  O.match(O.fromNullishOr(response.headers.get("location")), { onNone: () => "", onSome: (value) => value })

const refused = (response: Response) =>
  response.status === 401 || response.status === 403 || locationOf(response).includes("error")

const rows = (store: Store, model: string): ReadonlyArray<Record<string, unknown>> =>
  O.match(O.fromUndefinedOr(store[model]), { onNone: () => [], onSome: (value) => value })

const linked = (store: Store, organizationId: string, userId: string) =>
  A.filter(rows(store, "member"), (row) => row["organizationId"] === organizationId && row["userId"] === userId)

const post = (path: string, body: unknown, jar: Cookies.Cookies, auth: Auth) =>
  send({
    auth,
    jar,
    request: new Request(`${origin}${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body)
    })
  })

const register = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly body: unknown
}): Effect.fn.Return<unknown, AuthCallFailed> {
  const response = yield* post("/api/auth/sso/register", input.body, input.jar, input.auth)
  return yield* json(response.response)
})

const verify = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
  readonly providerId: string
  readonly token: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  dns.resolveTxt.mockResolvedValueOnce([[input.token]])
  const response = yield* post("/api/auth/sso/verify-domain", { providerId: input.providerId }, input.jar, input.auth)
  return response.response
})

const oidc = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly email: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  const started = yield* post(
    "/api/auth/sign-in/sso",
    { providerId: "prairie-oidc", email: input.email, callbackURL: "/done", errorCallbackURL: "/done" },
    Cookies.empty,
    input.auth
  )
  const body = yield* json(started.response).pipe(
    Effect.flatMap((value) => S.decodeUnknownEffect(Started)(value)),
    Effect.mapError(rejectedAuthCall)
  )
  const state = yield* Effect.fromOption(O.fromNullishOr(new URL(body.url).searchParams.get("state"))).pipe(
    Effect.mapError(rejectedAuthCall)
  )
  const target = new URL("/api/auth/sso/callback/prairie-oidc", origin)
  target.searchParams.set("code", "stub")
  target.searchParams.set("state", state)
  const finished = yield* withIssuer(
    signed(input.email),
    send({ auth: input.auth, jar: started.jar, request: new Request(target, { headers: { origin } }) })
  )
  return finished.response
})

const activeOrganization = Effect.fnUntraced(function* (input: {
  readonly auth: Auth
  readonly jar: Cookies.Cookies
}): Effect.fn.Return<O.Option<string>, AuthCallFailed> {
  const response = yield* send({
    auth: input.auth,
    jar: input.jar,
    request: new Request(`${origin}/api/auth/get-session`, { headers: { origin } })
  })
  const body = yield* json(response.response).pipe(
    Effect.flatMap((value) => S.decodeUnknownEffect(OpenSession)(value)),
    Effect.mapError(rejectedAuthCall)
  )
  return body.session.activeOrganizationId
})

it.effect(
  "lets an organization admin register a provider and refuses an editor",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const hash = yield* passwordHash
    const store = storeFor(hash)
    const auth = makeAuth(store)
    const editor = yield* signIn({ auth, email: "ben@prairie.test" })
    const refusedEditor = yield* post("/api/auth/sso/register", oidcBody, editor, auth)
    expect(refusedEditor.response.status).toBe(403)
    expect(store["ssoProvider"]).toHaveLength(0)
    const admin = yield* signIn({ auth, email: "ada@prairie.test" })
    const registered = yield* post("/api/auth/sso/register", oidcBody, admin, auth)
    expect(registered.response.status).toBe(200)
    const body = yield* json(registered.response).pipe(
      Effect.flatMap((value) => S.decodeUnknownEffect(Registered)(value)),
      Effect.mapError(rejectedAuthCall)
    )
    expect(body.domainVerified).toBe(false)
    const pending = yield* oidc({ auth, email: "dana@prairie.test" })
    expect(refused(pending)).toBe(true)
    expect(linked(store, prairie, "user_dana")).toHaveLength(1)
    const verified = yield* verify({
      auth,
      jar: admin,
      providerId: "prairie-oidc",
      token: body.domainVerificationToken
    })
    expect(verified.status).toBe(204)
  })
)

it.effect(
  "opens Prairie for a current member and creates no membership for anyone else",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const hash = yield* passwordHash
    const store = storeFor(hash)
    const auth = makeAuth(store)
    const admin = yield* signIn({ auth, email: "ada@prairie.test" })
    const registered = yield* register({ auth, jar: admin, body: oidcBody })
    const body = yield* S.decodeUnknownEffect(Registered)(registered).pipe(Effect.mapError(rejectedAuthCall))
    const verified = yield* verify({
      auth,
      jar: admin,
      providerId: "prairie-oidc",
      token: body.domainVerificationToken
    })
    expect(verified.status).toBe(204)
    const dana = yield* oidc({ auth, email: "dana@prairie.test" })
    expect(dana.status).toBe(302)
    expect(locationOf(dana)).toContain("/done")
    expect(locationOf(dana)).not.toContain("error")
    expect(linked(store, prairie, "user_dana")).toHaveLength(1)
    expect(linked(store, northline, "user_dana")).toHaveLength(1)
    const session = Cookies.fromSetCookie(dana.headers.getSetCookie())
    expect(yield* activeOrganization({ auth, jar: session })).toEqual(O.some(prairie))
    const before = rows(store, "user").length
    const unlisted = yield* oidc({ auth, email: "sam@prairie.test" })
    expect(refused(unlisted)).toBe(true)
    expect(rows(store, "user").length).toBe(before)
    expect(linked(store, prairie, "user_sam")).toHaveLength(0)
    const wrongDomain = yield* oidc({ auth, email: "tom@northline.test" })
    expect(refused(wrongDomain)).toBe(true)
    expect(linked(store, prairie, "user_tom")).toHaveLength(0)
    const northlineJar = yield* signIn({ auth, email: "elena@prairie.test" })
    expect(yield* activeOrganization({ auth, jar: northlineJar })).toEqual(O.some(northline))
    const cross = yield* oidc({ auth, email: "elena@prairie.test" })
    expect(refused(cross)).toBe(true)
    expect(linked(store, prairie, "user_elena")).toHaveLength(0)
    expect(yield* activeOrganization({ auth, jar: northlineJar })).toEqual(O.some(northline))
    const danaNorthline = yield* signIn({ auth, email: "dana@prairie.test" })
    expect(yield* activeOrganization({ auth, jar: danaNorthline })).toEqual(O.some(northline))
    const prairieMember = A.findFirst(rows(store, "member"), (row) => row["id"] === "mem_dana")
    O.map(prairieMember, (row) => (row["userId"] = "removed"))
    const removed = yield* oidc({ auth, email: "dana@prairie.test" })
    expect(refused(removed)).toBe(true)
    expect(linked(store, prairie, "user_dana")).toHaveLength(0)
    expect(linked(store, northline, "user_dana")).toHaveLength(1)
    expect(yield* activeOrganization({ auth, jar: danaNorthline })).toEqual(O.some(northline))
    expect(yield* activeOrganization({ auth, jar: northlineJar })).toEqual(O.some(northline))
  })
)

it.effect(
  "signs in with a signed SAML response for the same organization",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const hash = yield* passwordHash
    const store = storeFor(hash)
    const auth = makeAuth(store)
    const fixture = yield* samlFixture
    const admin = yield* signIn({ auth, email: "ada@prairie.test" })
    const registered = yield* post(
      "/api/auth/sso/register",
      {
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
      },
      admin,
      auth
    )
    expect(registered.response.status).toBe(200)
    const body = yield* json(registered.response).pipe(
      Effect.flatMap((value) => S.decodeUnknownEffect(Registered)(value)),
      Effect.mapError(rejectedAuthCall)
    )
    const verified = yield* verify({
      auth,
      jar: admin,
      providerId: "prairie-saml",
      token: body.domainVerificationToken
    })
    expect(verified.status).toBe(204)
    const started = yield* post(
      "/api/auth/sign-in/sso",
      { providerId: "prairie-saml", callbackURL: "/done", errorCallbackURL: "/done" },
      Cookies.empty,
      auth
    )
    const redirect = yield* json(started.response).pipe(
      Effect.flatMap((value) => S.decodeUnknownEffect(Started)(value)),
      Effect.mapError(rejectedAuthCall)
    )
    const metadata = yield* send({
      auth,
      jar: Cookies.empty,
      request: new Request(`${origin}/api/auth/sso/saml2/sp/metadata?providerId=prairie-saml`, { headers: { origin } })
    })
    const serviceProvider = yield* Effect.tryPromise({ try: () => metadata.response.text(), catch: rejectedAuthCall })
    const assertion = yield* Effect.tryPromise({
      try: () => fixture.sign({ serviceProvider, redirect: redirect.url, email: "dana@prairie.test" }),
      catch: rejectedAuthCall
    })
    const state = yield* Effect.fromOption(relayState(redirect.url)).pipe(Effect.mapError(rejectedAuthCall))
    const finished = yield* send({
      auth,
      jar: started.jar,
      request: new Request(`${origin}/api/auth/sso/saml2/sp/acs/prairie-saml`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ SAMLResponse: assertion, RelayState: state })
      })
    })
    expect(finished.response.status).toBe(302)
    expect(locationOf(finished.response)).toContain("/done")
    expect(linked(store, prairie, "user_dana")).toHaveLength(1)
    expect(yield* activeOrganization({ auth, jar: finished.jar })).toEqual(O.some(prairie))
  })
)
