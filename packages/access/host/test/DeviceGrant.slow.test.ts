/**
 * Device authorization for the read-only items grant: a member approves, a denial and an expired code yield no token,
 * polling again too soon is refused, a second exchange is refused, revoking the consent stops the next read, and a
 * Prairie token does not name Northline.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { oauthConsentStands, verifyMcpAccessToken } from "@beep/better-auth/BetterAuth"

import { accessMemory, MembershipLink, MemoryMembership } from "@inventory/access-domain/Access.memory"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { deviceGrantType, deviceMembershipRefusal } from "@inventory/access-host/DeviceGrant"
import { itemsReadScope, loopbackIssuer, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import { McpItemSource, McpRefused, listGrantedItems } from "@inventory/access-host/McpItems"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const asGrant = (auth: object) => auth as never

const issuer = loopbackIssuer
const resource = mcpResourceOf(issuer)
const prairie = "org_prairie"
const northline = "org_northline"
const ana = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }
const ed = { id: "user_ed", email: "ed@example.test" }

const at = (millis: number) => new Date(millis)

const IssuedCode = S.Struct({
  device_code: S.String.pipe(S.annotateKey({ description: "The secret the device polls with" })),
  user_code: S.String.pipe(S.annotateKey({ description: "The code the member approves" }))
})

const AccessToken = S.Struct({
  access_token: S.String.pipe(S.annotateKey({ description: "The items token" }))
})

const ProtocolError = S.Struct({
  error: S.String.pipe(S.annotateKey({ description: "The protocol error" }))
})

const GrantClaims = S.Struct({
  organization_id: S.String.pipe(S.annotateKey({ description: "The organization the member approved" })),
  scope: S.String.pipe(S.annotateKey({ description: "The granted scope" }))
})

const store = Effect.fnUntraced(function* () {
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
    oauthConsent: [],
    oauthAccessToken: [],
    oauthRefreshToken: [],
    deviceCode: []
  }
})

const openAuth = Effect.fnUntraced(function* () {
  const database = memoryAdapter(yield* store())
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
        issuer
      })
    })
  )
})

type Handler = { handler: (request: Request) => Promise<Response>; readonly api: object }

const withCookie = (jar: Cookies.Cookies, headers: Headers) => {
  const cookie = Cookies.toCookieHeader(jar)
  if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
  return headers
}

const send = (auth: Handler, jar: { current: Cookies.Cookies }, request: Request) =>
  Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall }).pipe(
    Effect.tap((response) =>
      Effect.sync(() => {
        jar.current = Cookies.merge(jar.current, Cookies.fromSetCookie(response.headers.getSetCookie()))
      })
    )
  )

const signIn = (auth: Handler, jar: { current: Cookies.Cookies }, email: string) => {
  const headers = withCookie(jar.current, new Headers({ "content-type": "application/json", origin: issuer }))
  return send(
    auth,
    jar,
    new Request(`${issuer}/api/auth/sign-in/email`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email, password: ana.password })
    })
  )
}

const openOrganization = (auth: Handler, jar: { current: Cookies.Cookies }, organizationId: string) => {
  const headers = withCookie(jar.current, new Headers({ "content-type": "application/json", origin: issuer }))
  return send(
    auth,
    jar,
    new Request(`${issuer}/api/auth/organization/set-active`, {
      method: "POST",
      headers,
      body: JSON.stringify({ organizationId })
    })
  )
}

const registerClient = (auth: Handler, jar: Cookies.Cookies) =>
  Effect.tryPromise({
    try: () =>
      (
        auth.api as {
          adminCreateOAuthClient: (input: {
            body: Record<string, unknown>
            headers: Headers
          }) => Promise<{ client_id: string }>
        }
      ).adminCreateOAuthClient({
        headers: withCookie(jar, new Headers({ origin: issuer })),
        body: {
          client_name: "Items reader",
          redirect_uris: [`${issuer}/callback`],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", deviceGrantType],
          response_types: ["code"],
          scope: itemsReadScope
        }
      }),
    catch: rejectedAuthCall
  })

const readJson = (response: Response) => Effect.tryPromise({ try: () => response.json(), catch: rejectedAuthCall })

const requestCode = (auth: Handler, clientId: string) =>
  Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/device/code`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: issuer },
          body: JSON.stringify({ client_id: clientId, scope: itemsReadScope, resource })
        })
      ),
    catch: rejectedAuthCall
  }).pipe(
    Effect.flatMap(readJson),
    Effect.flatMap((body) => S.decodeUnknownEffect(IssuedCode)(body).pipe(Effect.mapError(rejectedAuthCall)))
  )

const claim = (auth: Handler, jar: Cookies.Cookies, userCode: string) =>
  Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/device?user_code=${encodeURIComponent(userCode)}`, {
          headers: withCookie(jar, new Headers({ origin: issuer }))
        })
      ),
    catch: rejectedAuthCall
  })

const decide = (auth: Handler, jar: Cookies.Cookies, userCode: string, approve: boolean) => {
  const headers = withCookie(jar, new Headers({ "content-type": "application/json", origin: issuer }))
  const path = approve ? "approve" : "deny"
  return Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/device/${path}`, {
          method: "POST",
          headers,
          body: JSON.stringify({ userCode })
        })
      ),
    catch: rejectedAuthCall
  })
}

const poll = (auth: Handler, deviceCode: string, clientId: string) => {
  const body = new URLSearchParams({
    grant_type: deviceGrantType,
    device_code: deviceCode,
    client_id: clientId,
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
}

const protocolError = (response: Response) =>
  readJson(response).pipe(
    Effect.flatMap((body) => S.decodeUnknownEffect(ProtocolError)(body).pipe(Effect.mapError(rejectedAuthCall)))
  )

const accessToken = (response: Response) =>
  readJson(response).pipe(
    Effect.flatMap((body) => S.decodeUnknownEffect(AccessToken)(body).pipe(Effect.mapError(rejectedAuthCall)))
  )

const signedJar = Effect.fnUntraced(function* (auth: Handler, email: string, organizationId: string) {
  const jar = { current: Cookies.empty }
  const signed = yield* signIn(auth, jar, email)
  expect(signed.status).toBe(200)
  const opened = yield* openOrganization(auth, jar, organizationId)
  expect(opened.status).toBe(200)
  return jar
})

const expire = (
  auth: { readonly $context: Promise<{ adapter: { update: (input: object) => Promise<unknown> } }> },
  deviceCode: string
) =>
  Effect.tryPromise({
    try: async () => {
      const context = await auth.$context
      await context.adapter.update({
        model: "deviceCode",
        where: [{ field: "deviceCode", value: deviceCode }],
        update: { expiresAt: new Date(0) }
      })
    },
    catch: rejectedAuthCall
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
    memberships: [membership("mem_prairie", prairie, "Prairie"), membership("mem_northline", northline, "Northline")]
  }),
  Layer.succeed(McpItemSource, {
    list: (organizationId) => S.decodeEffect(S.Array(S.Json))([organizationId])
  })
)

const clientFor = Effect.fnUntraced(function* (auth: Handler) {
  const jar = yield* signedJar(auth, ana.email, prairie)
  return yield* registerClient(auth, jar.current)
})

describe("Device authorization", () => {
  it.effect("lets an editor approve a code and refuses a second exchange", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const editor = yield* signedJar(auth, ed.email, prairie)
      const code = yield* requestCode(auth, client.client_id)
      const claimed = yield* claim(auth, editor.current, code.user_code)
      expect(claimed.status).toBe(200)
      const approved = yield* decide(auth, editor.current, code.user_code, true)
      expect(approved.status).toBe(200)
      const traded = yield* poll(auth, code.device_code, client.client_id)
      const token = yield* accessToken(traded)
      const verified = yield* verifyMcpAccessToken(asGrant(auth), token.access_token, {
        issuer,
        audience: resource,
        scope: itemsReadScope
      })
      expect(verified._tag).toBe("Verified")
      if (verified._tag !== "Verified") return
      const claims = yield* S.decodeUnknownEffect(GrantClaims)(verified.claims).pipe(Effect.mapError(rejectedAuthCall))
      expect(claims.organization_id).toBe(prairie)
      expect(claims.scope).toContain(itemsReadScope)
      const again = yield* poll(auth, code.device_code, client.client_id)
      const refused = yield* protocolError(again)
      expect(refused.error).toBe("invalid_grant")
    })()
  )

  it.effect("gives no token when the member denies the code", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const member = yield* signedJar(auth, ed.email, prairie)
      const code = yield* requestCode(auth, client.client_id)
      yield* claim(auth, member.current, code.user_code)
      const denied = yield* decide(auth, member.current, code.user_code, false)
      expect(denied.status).toBe(200)
      const traded = yield* poll(auth, code.device_code, client.client_id)
      const refused = yield* protocolError(traded)
      expect(refused.error).toBe("access_denied")
    })()
  )

  it.effect("refuses an expired device code", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const code = yield* requestCode(auth, client.client_id)
      yield* expire(auth, code.device_code)
      const traded = yield* poll(auth, code.device_code, client.client_id)
      const refused = yield* protocolError(traded)
      expect(refused.error).toBe("expired_token")
    })()
  )

  it.effect("tells a device that polls again too soon to slow down", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const code = yield* requestCode(auth, client.client_id)
      const first = yield* poll(auth, code.device_code, client.client_id)
      const pending = yield* protocolError(first)
      expect(pending.error).toBe("authorization_pending")
      const second = yield* poll(auth, code.device_code, client.client_id)
      const slowed = yield* protocolError(second)
      expect(slowed.error).toBe("slow_down")
    })()
  )

  it.effect("refuses the next read after the consent is revoked", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const member = yield* signedJar(auth, ana.email, prairie)
      const code = yield* requestCode(auth, client.client_id)
      yield* claim(auth, member.current, code.user_code)
      yield* decide(auth, member.current, code.user_code, true)
      const traded = yield* poll(auth, code.device_code, client.client_id)
      yield* accessToken(traded)
      const stands = yield* oauthConsentStands(asGrant(auth), {
        userId: ana.id,
        clientId: client.client_id,
        referenceId: prairie
      })
      expect(stands).toBe(true)
      const listed = yield* listGrantedItems({
        consent: stands,
        userId: ana.id,
        email: ana.email,
        organizationId: prairie
      }).pipe(Effect.provide(ports))
      expect(listed).toEqual([prairie])
      const headers = withCookie(member.current, new Headers({ origin: issuer }))
      const consents = yield* Effect.tryPromise({
        try: () =>
          (
            auth.api as { getOAuthConsents: (input: { headers: Headers }) => Promise<ReadonlyArray<{ id: string }>> }
          ).getOAuthConsents({
            headers
          }),
        catch: rejectedAuthCall
      })
      const consent = yield* Effect.fromOption(A.head(consents))
      yield* Effect.tryPromise({
        try: () =>
          (
            auth.api as { deleteOAuthConsent: (input: { body: { id: string }; headers: Headers }) => Promise<unknown> }
          ).deleteOAuthConsent({ body: { id: consent.id }, headers }),
        catch: rejectedAuthCall
      })
      const after = yield* oauthConsentStands(asGrant(auth), {
        userId: ana.id,
        clientId: client.client_id,
        referenceId: prairie
      })
      expect(after).toBe(false)
      const refused = yield* listGrantedItems({
        consent: after,
        userId: ana.id,
        email: ana.email,
        organizationId: prairie
      }).pipe(Effect.flip, Effect.provide(ports))
      expect(S.is(McpRefused)(refused) ? refused.reason : "").toBe("ConsentRevoked")
    })()
  )

  it.effect("binds a Prairie approval to Prairie and leaves Northline unread", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const member = yield* signedJar(auth, ana.email, prairie)
      const prairieCode = yield* requestCode(auth, client.client_id)
      yield* claim(auth, member.current, prairieCode.user_code)
      yield* decide(auth, member.current, prairieCode.user_code, true)
      const prairieTrade = yield* poll(auth, prairieCode.device_code, client.client_id)
      const prairieToken = yield* accessToken(prairieTrade)
      const prairieVerified = yield* verifyMcpAccessToken(asGrant(auth), prairieToken.access_token, {
        issuer,
        audience: resource,
        scope: itemsReadScope
      })
      expect(prairieVerified._tag).toBe("Verified")
      if (prairieVerified._tag !== "Verified") return
      const prairieClaims = yield* S.decodeUnknownEffect(GrantClaims)(prairieVerified.claims).pipe(
        Effect.mapError(rejectedAuthCall)
      )
      expect(prairieClaims.organization_id).toBe(prairie)
      const opened = yield* openOrganization(auth, member, northline)
      expect(opened.status).toBe(200)
      const northlineCode = yield* requestCode(auth, client.client_id)
      yield* claim(auth, member.current, northlineCode.user_code)
      yield* decide(auth, member.current, northlineCode.user_code, true)
      const northlineTrade = yield* poll(auth, northlineCode.device_code, client.client_id)
      const northlineToken = yield* accessToken(northlineTrade)
      const northlineVerified = yield* verifyMcpAccessToken(asGrant(auth), northlineToken.access_token, {
        issuer,
        audience: resource,
        scope: itemsReadScope
      })
      expect(northlineVerified._tag).toBe("Verified")
      if (northlineVerified._tag !== "Verified") return
      const northlineClaims = yield* S.decodeUnknownEffect(GrantClaims)(northlineVerified.claims).pipe(
        Effect.mapError(rejectedAuthCall)
      )
      expect(northlineClaims.organization_id).toBe(northline)
      const prairieList = yield* listGrantedItems({
        consent: true,
        userId: ana.id,
        email: ana.email,
        organizationId: prairieClaims.organization_id
      }).pipe(Effect.provide(ports))
      expect(prairieList).toEqual([prairie])
      const northlineStandsForPrairie = yield* oauthConsentStands(asGrant(auth), {
        userId: ana.id,
        clientId: client.client_id,
        referenceId: northline
      })
      expect(northlineStandsForPrairie).toBe(true)
      expect(prairieClaims.organization_id).not.toBe(northline)
    })()
  )

  it.effect("refuses a member of another organization", () =>
    Effect.fnUntraced(function* () {
      const auth = yield* openAuth()
      const client = yield* clientFor(auth)
      const member = yield* signedJar(auth, ed.email, prairie)
      const code = yield* requestCode(auth, client.client_id)
      yield* claim(auth, member.current, code.user_code)
      yield* Effect.tryPromise({
        try: async () => {
          const context = await auth.$context
          await context.adapter.update({
            model: "session",
            where: [{ field: "userId", value: ed.id }],
            update: { activeOrganizationId: northline }
          })
        },
        catch: rejectedAuthCall
      })
      const refused = yield* decide(auth, member.current, code.user_code, true)
      const text = yield* Effect.tryPromise({ try: () => refused.text(), catch: rejectedAuthCall })
      expect(refused.status).toBe(403)
      expect(text).toContain(deviceMembershipRefusal)
    })()
  )
})
