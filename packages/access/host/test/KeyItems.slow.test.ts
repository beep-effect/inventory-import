/**
 * HTTP route checks for `KeyItemsRoute`: missing or invalid keys return 401, another organization returns 403, key
 * rotation revokes the old key while keeping the replacement working, personal keys respect member removal from
 * `MemberDirectory`, and `StorageUnavailable` maps to 503.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"
import * as HttpRouter from "effect/http/HttpRouter"

import { Memory } from "@alchemy.run/better-auth/Memory"
import type { MemoryDB } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { BetterAuth, loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"
import { UnknownValue } from "@beep/schema/Wire"

import {
  AccessMemoryRef,
  AccessMemoryState,
  MembershipLink,
  MemoryMembership,
  accessMemory
} from "@inventory/access-domain/Access.memory"
import { ApiKeyRefused } from "@inventory/access-host/ApiKeyItems"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authRules } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { KeyItemsRoute, apiKeyHeader, apiKeyItemsPathOf } from "@inventory/access-host/KeyItems"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource } from "@inventory/access-host/McpItems"
import { organizationKeyConfigId, personalKeyConfigId } from "@inventory/access-host/OrganizationKeys"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, readJson, rejectedAuthCall, secret } from "./support/authOptions.ts"

const issuer = loopbackIssuer
const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const anaId = UserId.make("user_ana")
const benId = UserId.make("user_ben")
const anaEmail = "ana@example.test"
const benEmail = "ben@example.test"
const routePassword = "route-test-long-password"
const timestamp = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)

class IssuedKey extends S.Opaque<IssuedKey, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The issued key identifier" })),
    key: S.String.pipe(S.annotateKey({ description: "The clear API key secret" }))
  }).pipe($I.annotate("IssuedKey", { description: "Issued API key response payload" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class ItemsBody extends S.Opaque<ItemsBody, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Array(S.Json).pipe(S.annotateKey({ description: "The organization items list" }))
  }).pipe($I.annotate("ItemsBody", { description: "Items response returned by KeyItemsRoute" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const buildSeedRows = Effect.fnUntraced(function* (): Effect.fn.Return<MemoryDB, AuthCallFailed> {
  const hashed = yield* Effect.tryPromise({ try: () => hashPassword(routePassword), catch: rejectedAuthCall })
  return {
    user: [
      { id: anaId, name: "Ana", email: anaEmail, emailVerified: true, createdAt: timestamp, updatedAt: timestamp },
      { id: benId, name: "Ben", email: benEmail, emailVerified: true, createdAt: timestamp, updatedAt: timestamp }
    ],
    account: [
      {
        id: "acct_ana",
        userId: anaId,
        accountId: anaId,
        providerId: "credential",
        password: hashed,
        createdAt: timestamp,
        updatedAt: timestamp
      },
      {
        id: "acct_ben",
        userId: benId,
        accountId: benId,
        providerId: "credential",
        password: hashed,
        createdAt: timestamp,
        updatedAt: timestamp
      }
    ],
    session: [],
    verification: [],
    organization: [
      { id: prairie, name: "Prairie", slug: "prairie", createdAt: timestamp },
      { id: northline, name: "Northline", slug: "northline", createdAt: timestamp }
    ],
    member: [
      { id: "mem_ana_prairie", userId: anaId, organizationId: prairie, role: "admin", createdAt: timestamp },
      { id: "mem_ben_prairie", userId: benId, organizationId: prairie, role: "editor", createdAt: timestamp },
      { id: "mem_ben_northline", userId: benId, organizationId: northline, role: "editor", createdAt: timestamp }
    ],
    team: [],
    teamMember: [],
    apikey: []
  }
})

const seedAccessLayer = accessMemory({
  accounts: [
    { userId: anaId, name: "Ana", email: anaEmail },
    { userId: benId, name: "Ben", email: benEmail }
  ],
  memberships: [
    MemoryMembership.make({
      member: Member.make({
        id: MemberId.make("mem_ana_prairie"),
        name: "Ana",
        role: "admin",
        organizationId: prairie,
        organizationName: "Prairie"
      }),
      link: MembershipLink.cases.Linked.make({ userId: anaId }),
      joinedAt: O.none()
    }),
    MemoryMembership.make({
      member: Member.make({
        id: MemberId.make("mem_ben_prairie"),
        name: "Ben",
        role: "editor",
        organizationId: prairie,
        organizationName: "Prairie"
      }),
      link: MembershipLink.cases.Linked.make({ userId: benId }),
      joinedAt: O.none()
    }),
    MemoryMembership.make({
      member: Member.make({
        id: MemberId.make("mem_ben_northline"),
        name: "Ben",
        role: "editor",
        organizationId: northline,
        organizationName: "Northline"
      }),
      link: MembershipLink.cases.Linked.make({ userId: benId }),
      joinedAt: O.none()
    })
  ]
})

const authPost = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly jar: Cookies.Cookies
  readonly path: string
  readonly body: UnknownValue
}): Effect.fn.Return<Response, AuthCallFailed | S.SchemaError> {
  const payload = yield* UnknownValue.FromJson.encodeEffect(input.body)
  const headers = new Headers({ "content-type": "application/json", origin: issuer })
  const cookie = Cookies.toCookieHeader(input.jar)
  if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
  const request = new Request(`${issuer}/api/auth${input.path}`, { method: "POST", headers, body: payload })
  return yield* input.auth.handle(request).pipe(Effect.mapError(rejectedAuthCall))
})

const signInCookies = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly email: string
}): Effect.fn.Return<Cookies.Cookies, AuthCallFailed | S.SchemaError> {
  const response = yield* authPost({
    auth: input.auth,
    jar: Cookies.empty,
    path: "/sign-in/email",
    body: { email: input.email, password: routePassword }
  })
  expect(response.status).toBe(200)
  return Cookies.fromSetCookie(response.headers.getSetCookie())
})

const decodeResponse = <A>(decode: (body: unknown) => Effect.Effect<A, S.SchemaError>) =>
  Effect.fnUntraced(function* (response: Response): Effect.fn.Return<A, AuthCallFailed | S.SchemaError> {
    const body = yield* Effect.tryPromise({ try: () => response.json(), catch: rejectedAuthCall })
    return yield* decode(body)
  })

const issueKey = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly jar: Cookies.Cookies
  readonly body: UnknownValue
}): Effect.fn.Return<IssuedKey, AuthCallFailed | S.SchemaError> {
  const response = yield* authPost({ ...input, path: "/api-key/create" })
  expect(response.status).toBe(200)
  return yield* decodeResponse(IssuedKey.decodeUnknownEffect)(response)
})

const callItems = Effect.fnUntraced(function* (input: {
  readonly handler: (request: Request) => Promise<Response>
  readonly organizationId: string
  readonly apiKey: O.Option<string>
}): Effect.fn.Return<Response, AuthCallFailed> {
  const headers = new Headers({ origin: issuer })
  if (O.isSome(input.apiKey)) headers.set(apiKeyHeader, input.apiKey.value)
  const url = `${issuer}${apiKeyItemsPathOf(input.organizationId)}`
  return yield* Effect.tryPromise({
    try: () => input.handler(new Request(url, { method: "GET", headers })),
    catch: rejectedAuthCall
  })
})

const expectRefusal = Effect.fnUntraced(function* (input: {
  readonly handler: (request: Request) => Promise<Response>
  readonly organizationId: string
  readonly apiKey: O.Option<string>
  readonly status: number
  readonly reason: ApiKeyRefused["reason"]
}): Effect.fn.Return<void, AuthCallFailed> {
  const response = yield* callItems(input)
  expect(response.status).toBe(input.status)
  const refused = yield* readJson(ApiKeyRefused)(response)
  expect(refused.reason).toBe(input.reason)
})

const expectItems = Effect.fnUntraced(function* (input: {
  readonly handler: (request: Request) => Promise<Response>
  readonly organizationId: string
  readonly apiKey: string
  readonly expected: ReadonlyArray<S.Json>
}): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
  const response = yield* callItems({
    handler: input.handler,
    organizationId: input.organizationId,
    apiKey: O.some(input.apiKey)
  })
  expect(response.status).toBe(200)
  const body = yield* decodeResponse(ItemsBody.decodeUnknownEffect)(response)
  expect(body.items).toEqual(input.expected)
})

describe("KeyItemsRoute", () => {
  it.effect(
    "enforces API key authentication, organization scope, key rotation, member removal and storage failures",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | S.SchemaError, Scope.Scope> {
      const publicUrl = yield* S.decodeEffect(PublicUrl)(new URL(issuer))
      const rows = yield* buildSeedRows()
      const authLayer = BetterAuth.layer(
        BetterAuthSettings.make({ production: false, secret: O.some(secret), publicUrl: O.some(publicUrl) }),
        ({ baseURL, issuer: authIssuer }) =>
          composeAuth({
            rules: authRules({ ...choices, baseURL, rateLimit: false }),
            store: AuthStore.Enum.D1,
            declared: authPlugins({
              challenge: O.none(),
              usernames: O.none(),
              signInCodes: O.none(),
              directory: O.none(),
              passkeySite: O.none(),
              issuer: authIssuer
            })
          })
      ).pipe(Layer.provide(Memory(rows)))
      const storageDown = yield* Ref.make(false)
      const list: McpItemSourceShape["list"] = (organizationId: string) =>
        Ref.get(storageDown).pipe(
          Effect.flatMap((down) =>
            down
              ? Effect.fail(StorageUnavailable.make({ during: "Read" }))
              : Effect.succeed(organizationId === prairie ? ["prairie-bolt"] : ["northline-bolt"])
          )
        )
      const authContext = yield* Layer.build(authLayer).pipe(Effect.mapError(rejectedAuthCall))
      const portsContext = yield* Layer.build(seedAccessLayer)
      const auth = Context.get(authContext, BetterAuth)
      const memoryRef = Context.get(portsContext, AccessMemoryRef)
      const mounted = KeyItemsRoute.pipe(
        Layer.provide(Layer.succeedContext(authContext)),
        Layer.provide(Layer.succeedContext(portsContext)),
        Layer.provide(Layer.succeed(McpItemSource, McpItemSource.of({ list })))
      )

      yield* Effect.acquireUseRelease(
        Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
        Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
          yield* expectRefusal({ handler, organizationId: prairie, apiKey: O.none(), status: 401, reason: "Invalid" })
          yield* expectRefusal({
            handler,
            organizationId: prairie,
            apiKey: O.some("inv_not_a_real_key"),
            status: 401,
            reason: "Invalid"
          })

          const anaJar = yield* signInCookies({ auth, email: anaEmail })
          const firstOrgKey = yield* issueKey({
            auth,
            jar: anaJar,
            body: {
              configId: organizationKeyConfigId,
              organizationId: prairie,
              name: "Prairie reader 1",
              metadata: { ceiling: "viewer" }
            }
          })
          yield* expectItems({
            handler,
            organizationId: prairie,
            apiKey: firstOrgKey.key,
            expected: ["prairie-bolt"]
          })
          yield* expectRefusal({
            handler,
            organizationId: northline,
            apiKey: O.some(firstOrgKey.key),
            status: 403,
            reason: "WrongOrganization"
          })

          const secondOrgKey = yield* issueKey({
            auth,
            jar: anaJar,
            body: {
              configId: organizationKeyConfigId,
              organizationId: prairie,
              name: "Prairie reader 2",
              metadata: { ceiling: "viewer" }
            }
          })
          const deletedFirst = yield* authPost({
            auth,
            jar: anaJar,
            path: "/api-key/delete",
            body: { configId: organizationKeyConfigId, keyId: firstOrgKey.id }
          })
          expect(deletedFirst.status).toBe(200)
          yield* expectRefusal({
            handler,
            organizationId: prairie,
            apiKey: O.some(firstOrgKey.key),
            status: 401,
            reason: "Invalid"
          })
          yield* expectItems({
            handler,
            organizationId: prairie,
            apiKey: secondOrgKey.key,
            expected: ["prairie-bolt"]
          })

          const benJar = yield* signInCookies({ auth, email: benEmail })
          const personalKey = yield* issueKey({
            auth,
            jar: benJar,
            body: { configId: personalKeyConfigId, organizationId: prairie, name: "Ben personal reader" }
          })
          yield* expectItems({
            handler,
            organizationId: prairie,
            apiKey: personalKey.key,
            expected: ["prairie-bolt"]
          })
          yield* expectRefusal({
            handler,
            organizationId: northline,
            apiKey: O.some(personalKey.key),
            status: 403,
            reason: "WrongOrganization"
          })

          const state = yield* Ref.get(memoryRef)
          const retired = A.map(state.memberships, (entry) =>
            entry.member.organizationId === prairie && O.contains(MemoryMembership.userOf(entry), benId)
              ? MemoryMembership.retire(entry)
              : entry
          )
          yield* Ref.set(
            memoryRef,
            AccessMemoryState.make({ accounts: state.accounts, memberships: retired, lines: state.lines })
          )
          yield* expectRefusal({
            handler,
            organizationId: prairie,
            apiKey: O.some(personalKey.key),
            status: 403,
            reason: "MemberRemoved"
          })

          yield* Ref.set(storageDown, true)
          const unavailable = yield* callItems({
            handler,
            organizationId: prairie,
            apiKey: O.some(secondOrgKey.key)
          })
          expect(unavailable.status).toBe(503)
        }),
        ({ dispose }) => Effect.promise(() => dispose())
      )
    }, Effect.scoped)
  )
})
