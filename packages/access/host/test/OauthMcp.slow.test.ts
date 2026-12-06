/**
 * OAuth and the read-only MCP grant: a denied consent yields no token, the session-token route is closed, a revoked
 * consent is refused, and removing the member from one organization refuses that grant while the other organization
 * still lists.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import type { oauthProvider } from "@better-auth/oauth-provider"
import type { Auth } from "better-auth"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import type { GrantStore } from "@beep/better-auth/BetterAuth"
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

/** The auth instance as the test reads it: its handler and its API. */
type OpenedAuth = Handled & { readonly api: object }

/** A started auth instance, with the context its grants are read from. */
interface Opened {
  readonly auth: OpenedAuth
  readonly grants: GrantStore
}

/** The cookies a signed-in browser holds, updated as each answer sets more. */
type Jar = MutableRef.MutableRef<Cookies.Cookies>

/** The OAuth provider's endpoints: the plugins are composed at run time, so the instance's own type lists none. */
type OAuthApi = ReturnType<typeof oauthProvider>["endpoints"]

/** Whether the instance's API carries the OAuth provider's endpoints the test calls. */
const isOAuthApi = (api: object): api is OAuthApi =>
  P.hasProperty(api, "adminCreateOAuthClient") &&
  P.hasProperty(api, "getOAuthConsents") &&
  P.hasProperty(api, "deleteOAuthConsent")

const oauthApi = Effect.fnUntraced(function* (auth: OpenedAuth): Effect.fn.Return<OAuthApi, AuthCallFailed> {
  const api = auth.api
  if (isOAuthApi(api)) return api
  return yield* rejectedAuthCall("The auth instance has no OAuth provider endpoints")
})

const jsonText = (value: unknown): Effect.Effect<string, AuthCallFailed> =>
  UnknownValue.FromJson.encodeEffect(value).pipe(Effect.mapError(rejectedAuthCall))

const issuer = loopbackIssuer
const resource = mcpResourceOf(issuer)
const redirectUri = `${issuer}/callback`
const clientFields = {
  client_name: "Items reader",
  redirect_uris: [redirectUri],
  token_endpoint_auth_method: "none",
  grant_types: ["authorization_code"],
  response_types: ["code" as const],
  application_type: "native" as const,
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

type Store = Parameters<typeof memoryAdapter>[0]

const store = Effect.fnUntraced(function* (): Effect.fn.Return<Store, AuthCallFailed> {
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
    oauthRefreshToken: []
  }
})

const openAuth = Effect.fnUntraced(function* (): Effect.fn.Return<Opened, AuthCallFailed> {
  const rows = yield* store()
  const database = memoryAdapter(rows)
  const rules = authOptions({ ...choices, baseURL: O.some(issuer), database, secret, rateLimit: false })
  const auth = betterAuth(
    composeAuth({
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
  )
  const grants = yield* Effect.tryPromise({ try: () => auth.$context, catch: rejectedAuthCall })
  return { auth, grants }
})

const withCookie = (input: { readonly jar: Jar; readonly headers: Headers }): Headers => {
  const cookie = input.jar.pipe(MutableRef.get, Cookies.toCookieHeader)
  if (Str.isNonEmpty(cookie)) input.headers.set("cookie", cookie)
  return input.headers
}

const signIn = Effect.fnUntraced(function* (input: {
  readonly auth: Handled
  readonly jar: Jar
  readonly email: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  const headers = withCookie({
    jar: input.jar,
    headers: new Headers({ "content-type": "application/json", origin: issuer })
  })
  const body = yield* jsonText({ email: input.email, password: ana.password })
  const response = yield* Effect.tryPromise({
    try: () => input.auth.handler(new Request(`${issuer}/api/auth/sign-in/email`, { method: "POST", headers, body })),
    catch: rejectedAuthCall
  })
  input.jar.pipe(MutableRef.update((jar) => Cookies.merge(jar, Cookies.fromSetCookie(response.headers.getSetCookie()))))
  return response
})

const registerClient = (input: { readonly api: OAuthApi; readonly jar: Jar }) =>
  Effect.tryPromise({
    try: () =>
      input.api.adminCreateOAuthClient({
        headers: withCookie({ jar: input.jar, headers: new Headers({ origin: issuer }) }),
        body: clientFields
      }),
    catch: rejectedAuthCall
  })

const authorize = Effect.fn("authorize")((input: {
  readonly auth: Handled
  readonly jar: Jar
  readonly clientId: string
  readonly challenge: string
}) => {
  const url = new URL(`${issuer}/api/auth/oauth2/authorize`)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("client_id", input.clientId)
  url.searchParams.set("redirect_uri", redirectUri)
  url.searchParams.set("code_challenge", input.challenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("scope", itemsReadScope)
  url.searchParams.set("resource", resource)
  url.searchParams.set("state", "state-1")
  const headers = withCookie({ jar: input.jar, headers: new Headers({ origin: issuer }) })
  return Effect.tryPromise({
    try: () => input.auth.handler(new Request(url, { headers })),
    catch: rejectedAuthCall
  })
})

const consent = Effect.fnUntraced(function* (input: {
  readonly auth: Handled
  readonly jar: Jar
  readonly location: string
  readonly accept: boolean
}): Effect.fn.Return<Response, AuthCallFailed> {
  const query = new URL(input.location, issuer).searchParams.toString()
  const headers = withCookie({
    jar: input.jar,
    headers: new Headers({ "content-type": "application/json", origin: issuer })
  })
  const body = yield* jsonText({ accept: input.accept, oauth_query: query })
  return yield* Effect.tryPromise({
    try: () => input.auth.handler(new Request(`${issuer}/api/auth/oauth2/consent`, { method: "POST", headers, body })),
    catch: rejectedAuthCall
  })
})

class Redirected extends S.Opaque<Redirected, { readonly brand: unique symbol }>()(
  S.Struct({ url: S.String }).pipe(
    $I.annotate("Redirected", { description: "An authorization answer naming where to go next" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const redirectedTo = (response: Response) =>
  Effect.tryPromise({ try: () => response.json(), catch: rejectedAuthCall }).pipe(
    Effect.flatMap((body) => Redirected.decodeUnknownEffect(body).pipe(Effect.mapError(rejectedAuthCall)))
  )

const exchange = Effect.fn("exchange")((input: {
  readonly auth: Handled
  readonly code: string
  readonly clientId: string
}) => {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: redirectUri,
    client_id: input.clientId,
    code_verifier: verifier,
    resource
  })
  return Effect.tryPromise({
    try: () =>
      input.auth.handler(
        new Request(`${issuer}/api/auth/oauth2/token`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", origin: issuer },
          body
        })
      ),
    catch: rejectedAuthCall
  })
})

const membership = (input: {
  readonly id: string
  readonly organizationId: string
  readonly organizationName: string
}) =>
  MemoryMembership.make({
    member: Member.make({
      id: MemberId.make(input.id),
      name: "Ana",
      role: "editor",
      organizationId: OrganizationId.make(input.organizationId),
      organizationName: input.organizationName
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

const ask = (input: { readonly organizationId: string; readonly consent: boolean }) =>
  listGrantedItems({ consent: input.consent, userId: ana.id, email: ana.email, organizationId: input.organizationId })

const retire = Effect.fn("retire")(function* (organizationId: string): Effect.fn.Return<void, never, AccessMemoryRef> {
  const ref = yield* AccessMemoryRef
  const state = yield* Ref.get(ref)
  const memberships = A.map(state.memberships, (row) =>
    row.member.organizationId === organizationId ? MemoryMembership.retire(row) : row
  )
  yield* Ref.set(ref, AccessMemoryState.make({ accounts: state.accounts, memberships, lines: state.lines }))
})

const registerOverHttp = Effect.fnUntraced(function* (input: {
  readonly auth: Handled
  readonly jar: Jar
}): Effect.fn.Return<Response, AuthCallFailed> {
  const headers = withCookie({
    jar: input.jar,
    headers: new Headers({ "content-type": "application/json", origin: issuer })
  })
  const body = yield* jsonText(clientFields)
  return yield* Effect.tryPromise({
    try: () =>
      input.auth.handler(new Request(`${issuer}/api/auth/oauth2/create-client`, { method: "POST", headers, body })),
    catch: rejectedAuthCall
  })
})

const registrationAttempt = Effect.fn("registrationAttempt")(function* (input: {
  readonly auth: Handled
  readonly email: string
}): Effect.fn.Return<{ readonly status: number; readonly text: string }, AuthCallFailed> {
  const jar = MutableRef.make(Cookies.empty)
  yield* signIn({ auth: input.auth, jar, email: input.email })
  const response = yield* registerOverHttp({ auth: input.auth, jar })
  const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
  return { status: response.status, text }
})

layer(ports)("OAuth and MCP", (it) => {
  it.effect(
    "closes the session-token route",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { auth } = yield* openAuth()
      const response = yield* Effect.tryPromise({
        try: () =>
          auth.handler(new Request(`${issuer}/api/auth/token`, { method: "POST", headers: { origin: issuer } })),
        catch: rejectedAuthCall
      })
      expect(response.status).toBe(404)
    })
  )

  it.effect(
    "refuses an editor and a viewer, and lets an admin register a client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const { auth } = yield* openAuth()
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | Cause.NoSuchElementError> {
      const { auth } = yield* openAuth()
      const api = yield* oauthApi(auth)
      const jar = MutableRef.make(Cookies.empty)
      const signed = yield* signIn({ auth, jar, email: ana.email })
      expect(signed.status).toBe(200)
      const client = yield* registerClient({ api, jar })
      const challenge = yield* codeChallenge
      const started = yield* authorize({ auth, jar, clientId: client.client_id, challenge })
      const location = yield* Effect.fromOption(O.fromNullishOr(started.headers.get("location")))
      const denied = yield* consent({ auth, jar, location, accept: false })
      const next = yield* redirectedTo(denied)
      expect(next.url).toContain("access_denied")
      expect(next.url).not.toContain("code=")
    })
  )

  it.effect(
    "verifies a consented token and refuses it once consent is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AuthCallFailed
      | Cause.NoSuchElementError
      | BetterAuthError
      | McpRefused
      | StorageUnavailable
      | ReadonlyArray<S.Json>,
      MemberDirectory | McpItemSource
    > {
      const { auth, grants } = yield* openAuth()
      const api = yield* oauthApi(auth)
      const jar = MutableRef.make(Cookies.empty)
      yield* signIn({ auth, jar, email: ana.email })
      const client = yield* registerClient({ api, jar })
      const challenge = yield* codeChallenge
      const started = yield* authorize({ auth, jar, clientId: client.client_id, challenge })
      const location = yield* Effect.fromOption(O.fromNullishOr(started.headers.get("location")))
      const allowed = yield* consent({ auth, jar, location, accept: true })
      const next = yield* redirectedTo(allowed)
      const code = yield* Effect.fromOption(O.fromNullishOr(new URL(next.url).searchParams.get("code")))
      const traded = yield* exchange({ auth, code, clientId: client.client_id })
      const token = yield* Effect.tryPromise({ try: () => traded.json(), catch: rejectedAuthCall }).pipe(
        Effect.flatMap((body) =>
          S.decodeUnknownEffect(S.Struct({ access_token: S.String }))(body).pipe(Effect.mapError(rejectedAuthCall))
        )
      )
      const verified = yield* verifyMcpAccessToken({
        grants,
        token: token.access_token,
        rules: { issuer, audience: resource, scope: itemsReadScope }
      })
      expect(McpBearerVerdict.$is("Verified")(verified)).toBe(true)
      const keys = yield* Effect.tryPromise({
        try: () => auth.handler(new Request(`${issuer}/api/auth/jwks`)),
        catch: rejectedAuthCall
      })
      expect(keys.status).toBe(200)
      const stands = yield* oauthConsentStands({
        grants,
        consent: { userId: ana.id, clientId: client.client_id, referenceId: "org_a" }
      })
      expect(stands).toBe(true)
      const listed = yield* ask({ organizationId: "org_a", consent: true })
      expect(listed).toEqual(["org_a"])
      const headers = withCookie({ jar, headers: new Headers({ origin: issuer }) })
      const consents = yield* Effect.tryPromise({
        try: () => api.getOAuthConsents({ headers }),
        catch: rejectedAuthCall
      })
      const first = yield* Effect.fromOption(A.head(consents))
      yield* Effect.tryPromise({
        try: () => api.deleteOAuthConsent({ body: { id: first.id }, headers }),
        catch: rejectedAuthCall
      })
      const after = yield* oauthConsentStands({
        grants,
        consent: { userId: ana.id, clientId: client.client_id, referenceId: "org_a" }
      })
      expect(after).toBe(false)
      const refused = yield* Effect.flip(ask({ organizationId: "org_a", consent: after }))
      expect(McpRefused.is(refused) ? refused.reason : "").toBe("ConsentRevoked")
    })
  )
})

layer(ports)("a removed member", (it) => {
  it.effect(
    "refuses the removed organization and still lists the other",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      McpRefused | StorageUnavailable | ReadonlyArray<S.Json>,
      MemberDirectory | McpItemSource | AccessMemoryRef
    > {
      const first = yield* ask({ organizationId: "org_a", consent: true })
      expect(first).toEqual(["org_a"])
      const second = yield* ask({ organizationId: "org_b", consent: true })
      expect(second).toEqual(["org_b"])
      yield* retire("org_a")
      const removed = yield* ask({ organizationId: "org_a", consent: true }).pipe(Effect.flip)
      expect(McpRefused.is(removed) ? removed.reason : "").toBe("MemberRemoved")
      const kept = yield* ask({ organizationId: "org_b", consent: true })
      expect(kept).toEqual(["org_b"])
    })
  )
})
