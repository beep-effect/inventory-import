/**
 * Device authorization for the read-only items grant: a member approves, a denial and an expired code yield no token,
 * polling again too soon is refused, a second exchange is refused, revoking the consent stops the next read, and a
 * Prairie token does not name Northline.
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

import { MembershipLink, MemoryMembership, accessMemory } from "@inventory/access-domain/Access.memory"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { deviceGrantType, deviceMembershipRefusal } from "@inventory/access-host/DeviceGrant"
import { itemsReadScope, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource, McpRefused, listGrantedItems } from "@inventory/access-host/McpItems"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

/** The auth instance as the test drives it: its handler, and the stored rows the checks read and change. */
type OpenedAuth = Pick<Auth, "handler" | "$context">

/** A browser against one auth instance: its handler and the cookies it has been given. */
interface Browser {
  readonly auth: OpenedAuth
  readonly jar: Ref.Ref<Cookies.Cookies>
}

/** One JSON request a browser sends: the path under the auth base and its body. */
interface Posted {
  readonly path: string
  readonly body: unknown
}

const issuer = loopbackIssuer
const resource = mcpResourceOf(issuer)
const prairie = "org_prairie"
const northline = "org_northline"
const ana = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }
const ed = { id: "user_ed", email: "ed@example.test" }
const clientFields = {
  client_name: "Items reader",
  redirect_uris: [`${issuer}/callback`],
  token_endpoint_auth_method: "none",
  grant_types: ["authorization_code", deviceGrantType],
  response_types: ["code"],
  application_type: "native",
  require_pkce: true,
  scope: itemsReadScope
}

const at = (millis: number): Date => DateTime.toDateUtc(DateTime.makeUnsafe(millis))

class IssuedCode extends S.Opaque<IssuedCode, { readonly brand: unique symbol }>()(
  S.Struct({
    device_code: S.String.pipe(S.annotateKey({ description: "The secret the device polls with" })),
    user_code: S.String.pipe(S.annotateKey({ description: "The code the member approves" }))
  }).pipe($I.annotate("IssuedCode", { description: "A device code answer, as far as the test reads it" }))
) {}

class IssuedToken extends S.Opaque<IssuedToken, { readonly brand: unique symbol }>()(
  S.Struct({ access_token: S.String }).pipe(
    $I.annotate("DeviceIssuedToken", { description: "A token answer, as far as the test reads it" })
  )
) {}

class ProtocolError extends S.Opaque<ProtocolError, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String.pipe(S.annotateKey({ description: "The protocol error" }))
  }).pipe($I.annotate("DeviceProtocolError", { description: "An OAuth error answer, as far as the test reads it" }))
) {}

class GrantClaims extends S.Opaque<GrantClaims, { readonly brand: unique symbol }>()(
  S.Struct({
    organization_id: S.String.pipe(S.annotateKey({ description: "The organization the member approved" })),
    scope: S.String.pipe(S.annotateKey({ description: "The granted scope" }))
  }).pipe($I.annotate("DeviceGrantClaims", { description: "The claims of a device-granted token" }))
) {}

class RegisteredClient extends S.Opaque<RegisteredClient, { readonly brand: unique symbol }>()(
  S.Struct({ client_id: S.String }).pipe(
    $I.annotate("DeviceRegisteredClient", { description: "A registered OAuth client, as far as the test reads it" })
  )
) {}

class StoredConsent extends S.Opaque<StoredConsent, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String }).pipe(
    $I.annotate("DeviceStoredConsent", { description: "One consent the signed-in person has given" })
  )
) {}

const store = Effect.fnUntraced(function* (): Effect.fn.Return<MemoryDB, AuthCallFailed> {
  const password = yield* Effect.tryPromise({ try: () => hashPassword(ana.password), catch: rejectedAuthCall })
  return {
    user: [
      { id: ana.id, name: "Ana", email: ana.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) },
      { id: ed.id, name: "Ed", email: ed.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) }
    ],
    account: A.map([ana.id, ed.id], (id) => ({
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
      { id: prairie, name: "Prairie", slug: "prairie", createdAt: at(0) },
      { id: northline, name: "Northline", slug: "northline", createdAt: at(1) }
    ],
    member: [
      { id: "mem_prairie", userId: ana.id, organizationId: prairie, role: "admin", createdAt: at(0) },
      { id: "mem_northline", userId: ana.id, organizationId: northline, role: "editor", createdAt: at(1) },
      { id: "mem_ed", userId: ed.id, organizationId: prairie, role: "editor", createdAt: at(2) }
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

const openBrowser = Effect.fn("openBrowser")(function* (auth: OpenedAuth): Effect.fn.Return<Browser> {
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

const protocolError = readJson(ProtocolError)

/** A browser signed in as one person, with one organization open. */
const signedIn = Effect.fn("signedIn")(function* (session: {
  readonly auth: OpenedAuth
  readonly email: string
  readonly organizationId: string
}): Effect.fn.Return<Browser, AuthCallFailed> {
  const browser = yield* openBrowser(session.auth)
  const signed = yield* post(browser, {
    path: "/sign-in/email",
    body: { email: session.email, password: ana.password }
  })
  expect(signed.status).toBe(200)
  const opened = yield* post(browser, {
    path: "/organization/set-active",
    body: { organizationId: session.organizationId }
  })
  expect(opened.status).toBe(200)
  return browser
})

/** Registers the device client as Prairie's admin and returns its id. */
const registerClient = Effect.fn("registerClient")(function* (
  auth: OpenedAuth
): Effect.fn.Return<string, AuthCallFailed> {
  const admin = yield* signedIn({ auth, email: ana.email, organizationId: prairie })
  const response = yield* post(admin, { path: "/oauth2/create-client", body: clientFields })
  const client = yield* readJson(RegisteredClient)(response)
  return client.client_id
})

const requestCode = Effect.fn("requestCode")(function* (sent: {
  readonly browser: Browser
  readonly clientId: string
}): Effect.fn.Return<{ readonly device_code: string; readonly user_code: string }, AuthCallFailed> {
  const response = yield* post(sent.browser, {
    path: "/device/code",
    body: { client_id: sent.clientId, scope: itemsReadScope, resource }
  })
  return yield* readJson(IssuedCode)(response)
})

const claim = Effect.fn("claim")(function* (sent: {
  readonly browser: Browser
  readonly userCode: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  return yield* send(
    sent.browser,
    new Request(`${issuer}/api/auth/device?user_code=${encodeURIComponent(sent.userCode)}`, {
      headers: { origin: issuer }
    })
  )
})

const decide = Effect.fn("decide")(function* (sent: {
  readonly browser: Browser
  readonly userCode: string
  readonly approve: boolean
}): Effect.fn.Return<Response, AuthCallFailed> {
  return yield* post(sent.browser, {
    path: `/device/${sent.approve ? "approve" : "deny"}`,
    body: { userCode: sent.userCode }
  })
})

/** Claims the code and approves or denies it, as the member on the approval page. */
const settle = Effect.fn("settle")(function* (sent: {
  readonly browser: Browser
  readonly userCode: string
  readonly approve: boolean
}): Effect.fn.Return<Response, AuthCallFailed> {
  const claimed = yield* claim(sent)
  expect(claimed.status).toBe(200)
  return yield* decide(sent)
})

const poll = Effect.fn("poll")(function* (sent: {
  readonly browser: Browser
  readonly deviceCode: string
  readonly clientId: string
}): Effect.fn.Return<Response, AuthCallFailed> {
  const body = new URLSearchParams({
    grant_type: deviceGrantType,
    device_code: sent.deviceCode,
    client_id: sent.clientId,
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

/** The organization a device-granted token names, once its claims are verified. */
const grantedClaims = Effect.fn("grantedClaims")(function* (sent: {
  readonly auth: OpenedAuth
  readonly response: Response
}): Effect.fn.Return<GrantClaims, AuthCallFailed | BetterAuthError> {
  const token = yield* readJson(IssuedToken)(sent.response)
  const verified = yield* verifyMcpAccessToken(sent.auth, {
    token: token.access_token,
    issuer,
    audience: resource,
    scope: itemsReadScope
  })
  if (!McpBearerVerdict.$is("Verified")(verified)) return yield* rejectedAuthCall(verified)
  return yield* S.decodeUnknownEffect(GrantClaims)(verified.claims).pipe(Effect.mapError(rejectedAuthCall))
})

/** Moves a stored row's clock or organization, as a later moment or another tab would. */
const updateStored = Effect.fn("updateStored")(function* (change: {
  readonly auth: OpenedAuth
  readonly model: string
  readonly where: { readonly field: string; readonly value: string }
  readonly update: Readonly<Record<string, unknown>>
}): Effect.fn.Return<void, AuthCallFailed> {
  const context = yield* Effect.tryPromise({ try: () => change.auth.$context, catch: rejectedAuthCall })
  yield* Effect.tryPromise({
    try: () => context.adapter.update({ model: change.model, where: [change.where], update: change.update }),
    catch: rejectedAuthCall
  })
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
      membership({ id: "mem_prairie", organizationId: prairie, organizationName: "Prairie" }),
      membership({ id: "mem_northline", organizationId: northline, organizationName: "Northline" })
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

layer(ports)("Device authorization", (it) => {
  it.effect(
    "lets an editor approve a code and refuses a second exchange",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | BetterAuthError> {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const editor = yield* signedIn({ auth, email: ed.email, organizationId: prairie })
      const code = yield* requestCode({ browser: device, clientId })
      const approved = yield* settle({ browser: editor, userCode: code.user_code, approve: true })
      expect(approved.status).toBe(200)
      const traded = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      const claims = yield* grantedClaims({ auth, response: traded })
      expect(claims.organization_id).toBe(prairie)
      expect(claims.scope).toContain(itemsReadScope)
      const again = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      const refused = yield* protocolError(again)
      expect(refused.error).toBe("invalid_grant")
    })
  )

  it.effect(
    "gives no token when the member denies the code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const member = yield* signedIn({ auth, email: ed.email, organizationId: prairie })
      const code = yield* requestCode({ browser: device, clientId })
      const denied = yield* settle({ browser: member, userCode: code.user_code, approve: false })
      expect(denied.status).toBe(200)
      const traded = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      const refused = yield* protocolError(traded)
      expect(refused.error).toBe("access_denied")
    })
  )

  it.effect(
    "refuses an expired device code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const code = yield* requestCode({ browser: device, clientId })
      yield* updateStored({
        auth,
        model: "deviceCode",
        where: { field: "deviceCode", value: code.device_code },
        update: { expiresAt: at(0) }
      })
      const traded = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      const refused = yield* protocolError(traded)
      expect(refused.error).toBe("expired_token")
    })
  )

  it.effect(
    "tells a device that polls again too soon to slow down",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const code = yield* requestCode({ browser: device, clientId })
      const first = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      const pending = yield* protocolError(first)
      expect(pending.error).toBe("authorization_pending")
      const second = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      const slowed = yield* protocolError(second)
      expect(slowed.error).toBe("slow_down")
    })
  )

  it.effect(
    "refuses the next read after the consent is revoked",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AuthCallFailed | BetterAuthError | McpRefused | StorageUnavailable,
      MemberDirectory | McpItemSource
    > {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const member = yield* signedIn({ auth, email: ana.email, organizationId: prairie })
      const code = yield* requestCode({ browser: device, clientId })
      yield* settle({ browser: member, userCode: code.user_code, approve: true })
      const traded = yield* poll({ browser: device, deviceCode: code.device_code, clientId })
      yield* grantedClaims({ auth, response: traded })
      const query = { userId: ana.id, clientId, referenceId: prairie }
      const stands = yield* oauthConsentStands(auth, query)
      expect(stands).toBe(true)
      const listed = yield* ask({ organizationId: prairie, consent: stands })
      expect(listed).toEqual([prairie])
      const given = yield* send(
        member,
        new Request(`${issuer}/api/auth/oauth2/get-consents`, { headers: { origin: issuer } })
      )
      const consents = yield* readJson(S.NonEmptyArray(StoredConsent))(given)
      const removed = yield* post(member, { path: "/oauth2/delete-consent", body: { id: consents[0].id } })
      expect(removed.status).toBe(200)
      const after = yield* oauthConsentStands(auth, query)
      expect(after).toBe(false)
      const refused = yield* refusal({ organizationId: prairie, consent: after })
      expect(refused).toBe("ConsentRevoked")
    })
  )

  it.effect(
    "binds a Prairie approval to Prairie and leaves Northline unread",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AuthCallFailed | BetterAuthError | McpRefused | StorageUnavailable,
      MemberDirectory | McpItemSource
    > {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const member = yield* signedIn({ auth, email: ana.email, organizationId: prairie })
      const prairieCode = yield* requestCode({ browser: device, clientId })
      yield* settle({ browser: member, userCode: prairieCode.user_code, approve: true })
      const prairieTrade = yield* poll({ browser: device, deviceCode: prairieCode.device_code, clientId })
      const prairieClaims = yield* grantedClaims({ auth, response: prairieTrade })
      expect(prairieClaims.organization_id).toBe(prairie)
      const opened = yield* post(member, { path: "/organization/set-active", body: { organizationId: northline } })
      expect(opened.status).toBe(200)
      const northlineCode = yield* requestCode({ browser: device, clientId })
      yield* settle({ browser: member, userCode: northlineCode.user_code, approve: true })
      const northlineTrade = yield* poll({ browser: device, deviceCode: northlineCode.device_code, clientId })
      const northlineClaims = yield* grantedClaims({ auth, response: northlineTrade })
      expect(northlineClaims.organization_id).toBe(northline)
      const prairieList = yield* ask({ organizationId: prairieClaims.organization_id, consent: true })
      expect(prairieList).toEqual([prairie])
      const northlineStands = yield* oauthConsentStands(auth, { userId: ana.id, clientId, referenceId: northline })
      expect(northlineStands).toBe(true)
      expect(prairieClaims.organization_id).not.toBe(northline)
    })
  )

  it.effect(
    "refuses a member of another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const auth = yield* openAuth()
      const clientId = yield* registerClient(auth)
      const device = yield* openBrowser(auth)
      const member = yield* signedIn({ auth, email: ed.email, organizationId: prairie })
      const code = yield* requestCode({ browser: device, clientId })
      const claimed = yield* claim({ browser: member, userCode: code.user_code })
      expect(claimed.status).toBe(200)
      yield* updateStored({
        auth,
        model: "session",
        where: { field: "userId", value: ed.id },
        update: { activeOrganizationId: northline }
      })
      const refused = yield* decide({ browser: member, userCode: code.user_code, approve: true })
      const text = yield* Effect.tryPromise({ try: () => refused.text(), catch: rejectedAuthCall })
      expect(refused.status).toBe(403)
      expect(text).toContain(deviceMembershipRefusal)
    })
  )
})
