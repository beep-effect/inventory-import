/**
 * OAuth and the read-only MCP grant: a denied consent yields no token, the session-token route is closed, a revoked
 * consent is refused, and removing the member from one organization refuses that grant while the other organization
 * still lists.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import type { Auth, BetterAuthOptions } from "better-auth"
import { betterAuth } from "better-auth"
import type { MemoryDB } from "better-auth/adapters/memory"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import {
  McpBearerVerdict,
  loopbackIssuer,
  oauthConsentStands,
  verifyMcpAccessToken
} from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { UnknownValue } from "@beep/schema/Wire"

import {
  AccessMemoryRef,
  AccessMemoryState,
  MembershipLink,
  MemoryMembership,
  accessMemory
} from "@inventory/access-domain/Access.memory"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { itemsReadScope, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource, McpRefused, listGrantedItems } from "@inventory/access-host/McpItems"
import { registrationRefusal } from "@inventory/access-host/McpRegistration"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

type Handled = Pick<Auth, "handler">

/** The auth instance as the test drives it: its handler, and the stored rows the MCP check reads. */
type OpenedAuth = Pick<Auth, "handler" | "$context">

/** A browser against one auth instance: its handler and the cookies it has been given. */
interface Browser {
  readonly auth: Handled
  readonly jar: Ref.Ref<Cookies.Cookies>
}

/** One JSON request a browser sends: the path under the auth base and its body. */
interface Posted {
  readonly path: string
  readonly body: unknown
}

const issuer = loopbackIssuer
const resource = mcpResourceOf(issuer)
const redirectUri = `${issuer}/callback`
const clientFields = {
  client_name: "Items reader",
  redirect_uris: [redirectUri],
  token_endpoint_auth_method: "none",
  grant_types: ["authorization_code"],
  response_types: ["code"],
  application_type: "native",
  require_pkce: true,
  scope: itemsReadScope
}
const ana = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }
const ed = { id: "user_ed", email: "ed@example.test" }
const vie = { id: "user_vie", email: "vie@example.test" }
const verifier = Str.repeat(48)("a")

const at = (millis: number): Date => DateTime.toDateUtc(DateTime.makeUnsafe(millis))

const codeChallenge = Effect.tryPromise({
  try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  catch: rejectedAuthCall
}).pipe(Effect.map((digest) => Buffer.from(digest).toString("base64url")))

const store = Effect.fnUntraced(function* (): Effect.fn.Return<MemoryDB, AuthCallFailed> {
  const password = yield* Effect.tryPromise({ try: () => hashPassword(ana.password), catch: rejectedAuthCall })
  return {
    user: [
      { id: ana.id, name: "Ana", email: ana.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) },
      { id: ed.id, name: "Ed", email: ed.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) },
      { id: vie.id, name: "Vie", email: vie.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) }
    ],
    account: A.map([ana.id, ed.id, vie.id], (id) => ({
      id: `acct_${id}`,
      userId: id,
      accountId: id,
      providerId: "credential",
      password,
      createdAt: at(0),
      updatedAt: at(0)
    })),
    session: [],
    verification: [],
    organization: [
      { id: "org_a", name: "A", slug: "a", createdAt: at(0) },
      { id: "org_b", name: "B", slug: "b", createdAt: at(1) }
    ],
    member: [
      { id: "mem_a", userId: ana.id, organizationId: "org_a", role: "admin", createdAt: at(0) },
      { id: "mem_b", userId: ana.id, organizationId: "org_b", role: "editor", createdAt: at(1) },
      { id: "mem_ed", userId: ed.id, organizationId: "org_a", role: "editor", createdAt: at(2) },
      { id: "mem_vie", userId: vie.id, organizationId: "org_a", role: "viewer", createdAt: at(3) }
    ],
    jwks: [],
    oauthClient: [],
    oauthResource: [],
    oauthClientResource: [],
    oauthClientAssertion: [],
    oauthConsent: [],
    oauthAccessToken: [],
    oauthRefreshToken: [],
    deviceCode: []
  }
})

const openAuth = Effect.fnUntraced(function* (): Effect.fn.Return<OpenedAuth, AuthCallFailed> {
  const rows = yield* store()
  const database = memoryAdapter(rows)
  const rules = authOptions({ ...choices, baseURL: O.some(issuer), database, secret, rateLimit: false })
  const options: BetterAuthOptions = composeAuth({
    rules,
    store: AuthStore.Enum.D1,
    declared: authPlugins({
      challenge: O.none(),
      usernames: O.none(),
      signInCodes: O.none(),
      directory: O.none(),
      passkeySite: O.none(),
      issuer
    })
  })
  return betterAuth(options)
})

const openBrowser = Effect.fn("openBrowser")(function* (auth: Handled): Effect.fn.Return<Browser> {
  const jar = yield* Ref.make(Cookies.empty)
  return { auth, jar }
})

/** Sends one request with the browser's cookies, and keeps the cookies the answer sets. */
const send: {
  (request: Request): (self: Browser) => Effect.Effect<Response, AuthCallFailed>
  (self: Browser, request: Request): Effect.Effect<Response, AuthCallFailed>
} = dual(
  2,
  Effect.fnUntraced(function* (self: Browser, request: Request): Effect.fn.Return<Response, AuthCallFailed> {
    const jar = yield* Ref.get(self.jar)
    const cookie = Cookies.toCookieHeader(jar)
    if (Str.isNonEmpty(cookie)) request.headers.set("cookie", cookie)
    const response = yield* Effect.tryPromise({ try: () => self.auth.handler(request), catch: rejectedAuthCall })
    yield* Ref.update(self.jar, (kept) => Cookies.merge(kept, Cookies.fromSetCookie(response.headers.getSetCookie())))
    return response
  })
)

/** Posts one JSON body to a path under the auth base. */
const post: {
  (posted: Posted): (self: Browser) => Effect.Effect<Response, AuthCallFailed>
  (self: Browser, posted: Posted): Effect.Effect<Response, AuthCallFailed>
} = dual(
  2,
  Effect.fnUntraced(function* (self: Browser, posted: Posted): Effect.fn.Return<Response, AuthCallFailed> {
    const body = yield* UnknownValue.FromJson.encodeEffect(posted.body).pipe(Effect.mapError(rejectedAuthCall))
    return yield* send(
      self,
      new Request(`${issuer}/api/auth${posted.path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: issuer },
        body
      })
    )
  })
)

const readJson = <A, I>(schema: S.Codec<A, I>) =>
  Effect.fnUntraced(function* (response: Response): Effect.fn.Return<A, AuthCallFailed> {
    const body = yield* Effect.tryPromise({ try: () => response.json(), catch: rejectedAuthCall })
    return yield* S.decodeUnknownEffect(schema)(body).pipe(Effect.mapError(rejectedAuthCall))
  })

const readText = S.decodeUnknownEffect(S.String)

/** The text a value must be: a missing header or query value fails the test with the value it was. */
const present = (value: unknown): Effect.Effect<string, AuthCallFailed> =>
  readText(value).pipe(Effect.mapError(rejectedAuthCall))

class Redirected extends S.Opaque<Redirected, { readonly brand: unique symbol }>()(
  S.Struct({ url: S.String }).pipe(
    $I.annotate("Redirected", { description: "An authorization answer naming where to go next" })
  )
) {}

class RegisteredClient extends S.Opaque<RegisteredClient, { readonly brand: unique symbol }>()(
  S.Struct({ client_id: S.String }).pipe(
    $I.annotate("RegisteredClient", { description: "A registered OAuth client, as far as the test reads it" })
  )
) {}

class IssuedToken extends S.Opaque<IssuedToken, { readonly brand: unique symbol }>()(
  S.Struct({ access_token: S.String }).pipe(
    $I.annotate("IssuedToken", { description: "A token answer, as far as the test reads it" })
  )
) {}

class StoredConsent extends S.Opaque<StoredConsent, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String }).pipe(
    $I.annotate("StoredConsent", { description: "One consent the signed-in person has given" })
  )
) {}

class AuthorizationMetadata extends S.Opaque<AuthorizationMetadata, { readonly brand: unique symbol }>()(
  S.Struct({ issuer: S.String, token_endpoint: S.String }).pipe(
    $I.annotate("AuthorizationMetadata", { description: "The published OAuth authorization server metadata" })
  )
) {}

class ResourceMetadata extends S.Opaque<ResourceMetadata, { readonly brand: unique symbol }>()(
  S.Struct({ resource: S.String }).pipe(
    $I.annotate("ResourceMetadata", { description: "The published OAuth protected resource metadata" })
  )
) {}

const redirectedTo = readJson(Redirected)

const signIn = Effect.fn("signIn")(function* (sent: {
  readonly browser: Browser
  readonly email: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  return yield* post(sent.browser, { path: "/sign-in/email", body: { email: sent.email, password: ana.password } })
})

const registerOverHttp = Effect.fn("registerOverHttp")(function* (
  browser: Browser
): Effect.fn.Return<Response, AuthCallFailed> {
  return yield* post(browser, { path: "/oauth2/create-client", body: clientFields })
})

const registerClient = Effect.fn("registerClient")(function* (
  browser: Browser
): Effect.fn.Return<string, AuthCallFailed> {
  const response = yield* registerOverHttp(browser)
  const client = yield* readJson(RegisteredClient)(response)
  return client.client_id
})

const authorize = Effect.fn("authorize")(function* (sent: {
  readonly browser: Browser
  readonly clientId: string
  readonly challenge: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  const url = new URL(`${issuer}/api/auth/oauth2/authorize`)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("client_id", sent.clientId)
  url.searchParams.set("redirect_uri", redirectUri)
  url.searchParams.set("code_challenge", sent.challenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("scope", itemsReadScope)
  url.searchParams.set("resource", resource)
  url.searchParams.set("state", "state-1")
  return yield* send(sent.browser, new Request(url, { headers: { origin: issuer } }))
})

const consent = Effect.fn("consent")(function* (sent: {
  readonly browser: Browser
  readonly location: string
  readonly accept: boolean
}): Effect.fn.Return<Response, AuthCallFailed> {
  const query = new URL(sent.location, issuer).searchParams.toString()
  return yield* post(sent.browser, { path: "/oauth2/consent", body: { accept: sent.accept, oauth_query: query } })
})

const exchange = Effect.fn("exchange")(function* (sent: {
  readonly browser: Browser
  readonly code: string
  readonly clientId: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: sent.code,
    redirect_uri: redirectUri,
    client_id: sent.clientId,
    code_verifier: verifier,
    resource
  })
  return yield* send(
    sent.browser,
    new Request(`${issuer}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: issuer },
      body
    })
  )
})

const membership = (seat: {
  readonly id: string
  readonly organizationId: string
  readonly organizationName: string
}) =>
  MemoryMembership.make({
    member: Member.make({
      id: MemberId.make(seat.id),
      name: "Ana",
      role: "editor",
      organizationId: OrganizationId.make(seat.organizationId),
      organizationName: seat.organizationName
    }),
    link: MembershipLink.cases.Linked.make({ userId: UserId.make(ana.id) }),
    joinedAt: O.none()
  })

const list: McpItemSourceShape["list"] = Effect.fn("McpItemSource.list")((organizationId: string) =>
  S.decodeEffect(S.Array(S.Json))([organizationId]).pipe(Effect.orDie)
)

const ports = Layer.mergeAll(
  accessMemory({
    accounts: [{ userId: ana.id, name: "Ana", email: ana.email }],
    memberships: [
      membership({ id: "mem_a", organizationId: "org_a", organizationName: "A" }),
      membership({ id: "mem_b", organizationId: "org_b", organizationName: "B" })
    ]
  }),
  Layer.succeed(McpItemSource, McpItemSource.of({ list }))
)

const ask = (grant: { readonly organizationId: string; readonly consent: boolean }) =>
  listGrantedItems({ consent: grant.consent, userId: ana.id, email: ana.email, organizationId: grant.organizationId })

/** Why a grant is refused, or "Listed" when it is not. */
const refusal = (grant: { readonly organizationId: string; readonly consent: boolean }) =>
  ask(grant).pipe(
    Effect.as("Listed"),
    Effect.catchTag("McpRefused", (refused) => Effect.succeed(refused.reason))
  )

const retire = Effect.fn("retire")(function* (organizationId: string): Effect.fn.Return<void, never, AccessMemoryRef> {
  const ref = yield* AccessMemoryRef
  const state = yield* Ref.get(ref)
  const memberships = A.map(state.memberships, (row) =>
    row.member.organizationId === organizationId ? MemoryMembership.retire(row) : row
  )
  yield* Ref.set(ref, AccessMemoryState.make({ accounts: state.accounts, memberships, lines: state.lines }))
})

const registrationAttempt = Effect.fn("registrationAttempt")(function* (attempt: {
  readonly auth: Handled
  readonly email: string
}): Effect.fn.Return<{ readonly status: number; readonly text: string }, AuthCallFailed> {
  const browser = yield* openBrowser(attempt.auth)
  yield* signIn({ browser, email: attempt.email })
  const response = yield* registerOverHttp(browser)
  const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
  return { status: response.status, text }
})

layer(ports)("OAuth and MCP", (it) => {
  it.effect(
    "closes the session-token route",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const browser = yield* openBrowser(auth)
      const response = yield* send(
        browser,
        new Request(`${issuer}/api/auth/token`, { method: "POST", headers: { origin: issuer } })
      )
      expect(response.status).toBe(404)
    })
  )

  it.effect(
    "serves OAuth authorization server and MCP protected resource metadata",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const browser = yield* openBrowser(auth)
      const serverResponse = yield* send(
        browser,
        new Request(`${issuer}/.well-known/oauth-authorization-server`, { headers: { origin: issuer } })
      )
      expect(serverResponse.status).toBe(200)
      const serverMetadata = yield* readJson(AuthorizationMetadata)(serverResponse)
      expect(serverMetadata.issuer).toBe(issuer)
      expect(serverMetadata.token_endpoint).toBe(`${issuer}/api/auth/oauth2/token`)
      const resourceResponse = yield* send(
        browser,
        new Request(`${issuer}/.well-known/oauth-protected-resource/mcp`, { headers: { origin: issuer } })
      )
      expect(resourceResponse.status).toBe(200)
      const resourceMetadata = yield* readJson(ResourceMetadata)(resourceResponse)
      expect(resourceMetadata.resource).toBe(resource)
    })
  )

  it.effect(
    "refuses an editor and a viewer, and lets an admin register a client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const editor = yield* registrationAttempt({ auth, email: ed.email })
      expect(editor.status).toBe(403)
      expect(editor.text).toContain(registrationRefusal)
      const viewer = yield* registrationAttempt({ auth, email: vie.email })
      expect(viewer.status).toBe(403)
      expect(viewer.text).toContain(registrationRefusal)
      const admin = yield* registrationAttempt({ auth, email: ana.email })
      expect(admin.status).toBe(201)
    })
  )

  it.effect(
    "gives no token when consent is denied",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const browser = yield* openBrowser(auth)
      const signed = yield* signIn({ browser, email: ana.email })
      expect(signed.status).toBe(200)
      const clientId = yield* registerClient(browser)
      const challenge = yield* codeChallenge
      const started = yield* authorize({ browser, clientId, challenge })
      const location = yield* present(started.headers.get("location"))
      const denied = yield* consent({ browser, location, accept: false })
      const next = yield* redirectedTo(denied)
      expect(next.url).toContain("access_denied")
      expect(next.url).not.toContain("code=")
    })
  )

  it.effect(
    "verifies a consented token and refuses it once consent is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AuthCallFailed | BetterAuthError | McpRefused | StorageUnavailable,
      MemberDirectory | McpItemSource
    > {
      const auth = yield* openAuth()
      const browser = yield* openBrowser(auth)
      yield* signIn({ browser, email: ana.email })
      const clientId = yield* registerClient(browser)
      const challenge = yield* codeChallenge
      const started = yield* authorize({ browser, clientId, challenge })
      const location = yield* present(started.headers.get("location"))
      const allowed = yield* consent({ browser, location, accept: true })
      const next = yield* redirectedTo(allowed)
      const code = yield* present(new URL(next.url).searchParams.get("code"))
      const traded = yield* exchange({ browser, code, clientId })
      const token = yield* readJson(IssuedToken)(traded)
      const verified = yield* verifyMcpAccessToken(auth, {
        token: token.access_token,
        issuer,
        audience: resource,
        scope: itemsReadScope
      })
      expect(McpBearerVerdict.$is("Verified")(verified)).toBe(true)
      const keys = yield* send(browser, new Request(`${issuer}/api/auth/jwks`))
      expect(keys.status).toBe(200)
      const query = { userId: ana.id, clientId, referenceId: "org_a" }
      const stands = yield* oauthConsentStands(auth, query)
      expect(stands).toBe(true)
      const listed = yield* ask({ organizationId: "org_a", consent: true })
      expect(listed).toEqual(["org_a"])
      const given = yield* send(
        browser,
        new Request(`${issuer}/api/auth/oauth2/get-consents`, { headers: { origin: issuer } })
      )
      const consents = yield* readJson(S.NonEmptyArray(StoredConsent))(given)
      const removed = yield* post(browser, { path: "/oauth2/delete-consent", body: { id: consents[0].id } })
      expect(removed.status).toBe(200)
      const after = yield* oauthConsentStands(auth, query)
      expect(after).toBe(false)
      const refused = yield* refusal({ organizationId: "org_a", consent: after })
      expect(refused).toBe("ConsentRevoked")
    })
  )
})

layer(ports)("a removed member", (it) => {
  it.effect(
    "refuses the removed organization and still lists the other",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      McpRefused | StorageUnavailable,
      MemberDirectory | McpItemSource | AccessMemoryRef
    > {
      const first = yield* ask({ organizationId: "org_a", consent: true })
      expect(first).toEqual(["org_a"])
      const second = yield* ask({ organizationId: "org_b", consent: true })
      expect(second).toEqual(["org_b"])
      yield* retire("org_a")
      const removed = yield* refusal({ organizationId: "org_a", consent: true })
      expect(removed).toBe("MemberRemoved")
      const kept = yield* ask({ organizationId: "org_b", consent: true })
      expect(kept).toEqual(["org_b"])
    })
  )
})
