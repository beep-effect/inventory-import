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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { McpBearerVerdict, oauthConsentStands, verifyMcpAccessToken } from "@beep/better-auth/BetterAuth"
import { UnknownValue } from "@beep/schema/Wire"

import {
  AccessMemoryRef,
  AccessMemoryState,
  MembershipLink,
  MemoryMembership,
  accessMemory
} from "@inventory/access-domain/Access.memory"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { itemsReadScope, loopbackIssuer, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import { McpItemSource, McpRefused, listGrantedItems } from "@inventory/access-host/McpItems"
import { registrationRefusal } from "@inventory/access-host/McpRegistration"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { $I } from "../src/internal/identity.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const asGrant = (auth: object) => auth as never

type Handled = { readonly handler: (request: Request) => Promise<Response> }

const jsonText = (value: unknown): string =>
  O.match(UnknownValue.FromJson.encodeOption(value), {
    onNone: () => "{}",
    onSome: (text) => text
  })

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

const store = Effect.fnUntraced(function* () {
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

const openAuth = Effect.fnUntraced(function* () {
  const rows = yield* store()
  const database = memoryAdapter(rows)
  const rules = authOptions({ ...choices, baseURL: O.some(issuer), database, secret, rateLimit: false })
  return betterAuth(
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
})

const withCookie = (jar: Cookies.Cookies, headers: Headers) => {
  const cookie = Cookies.toCookieHeader(jar)
  if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
  return headers
}

const signIn = (auth: Handled, jar: { current: Cookies.Cookies }, email: string) => {
  const headers = withCookie(jar.current, new Headers({ "content-type": "application/json", origin: issuer }))
  const request = new Request(`${issuer}/api/auth/sign-in/email`, {
    method: "POST",
    headers,
    body: jsonText({ email, password: ana.password })
  })
  return Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall }).pipe(
    Effect.tap((response) =>
      Effect.sync(() => {
        jar.current = Cookies.merge(jar.current, Cookies.fromSetCookie(response.headers.getSetCookie()))
      })
    )
  )
}

const registerClient = (auth: { readonly api: object }, jar: Cookies.Cookies) =>
  Effect.tryPromise({
    try: () =>
      (
        auth.api as unknown as {
          adminCreateOAuthClient: (input: {
            body: Record<string, unknown>
            headers: Headers
          }) => Promise<{ readonly client_id: string }>
        }
      ).adminCreateOAuthClient({
        headers: withCookie(jar, new Headers({ origin: issuer })),
        body: clientFields
      }),
    catch: rejectedAuthCall
  })

const authorize = Effect.fn("authorize")((auth: Handled, jar: Cookies.Cookies, clientId: string, challenge: string) => {
  const url = new URL(`${issuer}/api/auth/oauth2/authorize`)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("client_id", clientId)
  url.searchParams.set("redirect_uri", redirectUri)
  url.searchParams.set("code_challenge", challenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("scope", itemsReadScope)
  url.searchParams.set("resource", resource)
  url.searchParams.set("state", "state-1")
  const headers = withCookie(jar, new Headers({ origin: issuer }))
  return Effect.tryPromise({
    try: () => auth.handler(new Request(url, { headers })),
    catch: rejectedAuthCall
  })
})

const consent = Effect.fn("consent")((auth: Handled, jar: Cookies.Cookies, location: string, accept: boolean) => {
  const query = new URL(location, issuer).searchParams.toString()
  const headers = withCookie(jar, new Headers({ "content-type": "application/json", origin: issuer }))
  return Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/oauth2/consent`, {
          method: "POST",
          headers,
          body: jsonText({ accept, oauth_query: query })
        })
      ),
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

const exchange = Effect.fn("exchange")((auth: Handled, code: string, clientId: string) => {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: verifier,
    resource
  })
  return Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/oauth2/token`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", origin: issuer },
          body
        })
      ),
    catch: rejectedAuthCall
  })
})

const membership = (id: string, organizationId: string, organizationName: string) =>
  MemoryMembership.make({
    member: Member.make({
      id: MemberId.make(id),
      name: "Ana",
      role: "editor",
      organizationId: OrganizationId.make(organizationId),
      organizationName
    }),
    link: MembershipLink.cases.Linked.make({ userId: UserId.make(ana.id) }),
    joinedAt: O.none()
  })

const ports = Layer.mergeAll(
  accessMemory({
    accounts: [{ userId: ana.id, name: "Ana", email: ana.email }],
    memberships: [membership("mem_a", "org_a", "A"), membership("mem_b", "org_b", "B")]
  }),
  Layer.succeed(McpItemSource, {
    list: Effect.fn("McpItemSource.list")((organizationId: string) =>
      S.decodeEffect(S.Array(S.Json))([organizationId]).pipe(Effect.orDie)
    )
  })
)

const ask = (organizationId: string, consentStands: boolean) =>
  listGrantedItems({ consent: consentStands, userId: ana.id, email: ana.email, organizationId })

const retire = Effect.fn("retire")(function* (organizationId: string) {
  const ref = yield* AccessMemoryRef
  const state = yield* Ref.get(ref)
  const memberships = A.map(state.memberships, (row) =>
    row.member.organizationId === organizationId ? MemoryMembership.retire(row) : row
  )
  yield* Ref.set(ref, AccessMemoryState.make({ accounts: state.accounts, memberships, lines: state.lines }))
})

const registerOverHttp = Effect.fn("registerOverHttp")((auth: Handled, jar: Cookies.Cookies) => {
  const headers = withCookie(jar, new Headers({ "content-type": "application/json", origin: issuer }))
  return Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/oauth2/create-client`, {
          method: "POST",
          headers,
          body: jsonText(clientFields)
        })
      ),
    catch: rejectedAuthCall
  })
})

const registrationAttempt = Effect.fn("registrationAttempt")(function* (auth: Handled, email: string) {
  const jar = { current: Cookies.empty }
  yield* signIn(auth, jar, email)
  const response = yield* registerOverHttp(auth, jar.current)
  const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
  return { status: response.status, text }
})

layer(ports)("OAuth and MCP", (it) => {
  it.effect("closes the session-token route", () =>
    Effect.gen(function* () {
      const auth = yield* openAuth()
      const response = yield* Effect.tryPromise({
        try: () =>
          auth.handler(new Request(`${issuer}/api/auth/token`, { method: "POST", headers: { origin: issuer } })),
        catch: rejectedAuthCall
      })
      expect(response.status).toBe(404)
    })
  )

  it.effect("refuses an editor and a viewer, and lets an admin register a client", () =>
    Effect.gen(function* () {
      const auth = yield* openAuth()
      const editor = yield* registrationAttempt(auth, ed.email)
      expect(editor.status).toBe(403)
      expect(editor.text).toContain(registrationRefusal)
      const viewer = yield* registrationAttempt(auth, vie.email)
      expect(viewer.status).toBe(403)
      expect(viewer.text).toContain(registrationRefusal)
      const admin = yield* registrationAttempt(auth, ana.email)
      expect(admin.status).toBe(201)
    })
  )

  it.effect("gives no token when consent is denied", () =>
    Effect.gen(function* () {
      const auth = yield* openAuth()
      const jar = { current: Cookies.empty }
      const signed = yield* signIn(auth, jar, ana.email)
      expect(signed.status).toBe(200)
      const client = yield* registerClient(auth, jar.current)
      const challenge = yield* codeChallenge
      const started = yield* authorize(auth, jar.current, client.client_id, challenge)
      const location = started.headers.get("location")
      expect(location).toEqual(expect.any(String))
      const denied = yield* consent(auth, jar.current, location ?? "", false)
      const next = yield* redirectedTo(denied)
      expect(next.url).toContain("access_denied")
      expect(next.url).not.toContain("code=")
    })
  )

  it.effect("verifies a consented token and refuses it once consent is gone", () =>
    Effect.gen(function* () {
      const auth = yield* openAuth()
      const jar = { current: Cookies.empty }
      yield* signIn(auth, jar, ana.email)
      const client = yield* registerClient(auth, jar.current)
      const challenge = yield* codeChallenge
      const started = yield* authorize(auth, jar.current, client.client_id, challenge)
      const allowed = yield* consent(auth, jar.current, started.headers.get("location") ?? "", true)
      const next = yield* redirectedTo(allowed)
      const code = new URL(next.url).searchParams.get("code") ?? ""
      const traded = yield* exchange(auth, code, client.client_id)
      const token = yield* Effect.tryPromise({ try: () => traded.json(), catch: rejectedAuthCall }).pipe(
        Effect.flatMap((body) =>
          S.decodeUnknownEffect(S.Struct({ access_token: S.String }))(body).pipe(Effect.mapError(rejectedAuthCall))
        )
      )
      const verified = yield* verifyMcpAccessToken(asGrant(auth), token.access_token, {
        issuer,
        audience: resource,
        scope: itemsReadScope
      })
      expect(McpBearerVerdict.$is("Verified")(verified)).toBe(true)
      const keys = yield* Effect.tryPromise({
        try: () => auth.handler(new Request(`${issuer}/api/auth/jwks`)),
        catch: rejectedAuthCall
      })
      expect(keys.status).toBe(200)
      const stands = yield* oauthConsentStands(asGrant(auth), {
        userId: ana.id,
        clientId: client.client_id,
        referenceId: "org_a"
      })
      expect(stands).toBe(true)
      const listed = yield* ask("org_a", true)
      expect(listed).toEqual(["org_a"])
      const headers = withCookie(jar.current, new Headers({ origin: issuer }))
      const consents = yield* Effect.tryPromise({
        try: () =>
          (
            auth.api as unknown as {
              getOAuthConsents: (input: { headers: Headers }) => Promise<ReadonlyArray<{ id: string }>>
              deleteOAuthConsent: (input: { body: { id: string }; headers: Headers }) => Promise<unknown>
            }
          ).getOAuthConsents({ headers }),
        catch: rejectedAuthCall
      })
      yield* Effect.tryPromise({
        try: () =>
          (
            auth.api as unknown as {
              deleteOAuthConsent: (input: { body: { id: string }; headers: Headers }) => Promise<unknown>
            }
          ).deleteOAuthConsent({ body: { id: consents[0]?.id ?? "" }, headers }),
        catch: rejectedAuthCall
      })
      const after = yield* oauthConsentStands(asGrant(auth), {
        userId: ana.id,
        clientId: client.client_id,
        referenceId: "org_a"
      })
      expect(after).toBe(false)
      const refused = yield* Effect.flip(ask("org_a", after))
      expect(McpRefused.is(refused) ? refused.reason : "").toBe("ConsentRevoked")
    })
  )
})

layer(ports)("a removed member", (it) => {
  it.effect("refuses the removed organization and still lists the other", () =>
    Effect.gen(function* () {
      const first = yield* ask("org_a", true)
      expect(first).toEqual(["org_a"])
      const second = yield* ask("org_b", true)
      expect(second).toEqual(["org_b"])
      yield* retire("org_a")
      const removed = yield* ask("org_a", true).pipe(Effect.flip)
      expect(McpRefused.is(removed) ? removed.reason : "").toBe("MemberRemoved")
      const kept = yield* ask("org_b", true)
      expect(kept).toEqual(["org_b"])
    })
  )
})
