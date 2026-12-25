/**
 * An admin creates an organization key and picks its ceiling. A non-admin cannot create one. A member creates
 * a personal key that acts as themselves. {@link readOrganizationItems} fails with {@link ApiKeyRefused} for
 * a revoked or expired key, a different organization or a removed member.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFailure } from "@effect/vitest/utils"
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

import { Memory } from "@alchemy.run/better-auth/Memory"
import { defaultKeyHasher } from "@better-auth/api-key"
import type { MemoryDB } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1Binding } from "@beep/d1/D1"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { ApiKeyRefused, readOrganizationItems, verifyOrganizationKey } from "@inventory/access-host/ApiKeyItems"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authRules } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { organizationKeyConfigId, personalKeyConfigId } from "@inventory/access-host/OrganizationKeys"
import { OrganizationRecordsD1 } from "@inventory/access-host/OrganizationRecordsD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"

import { $I } from "../src/internal/identity.ts"
import { protectOrganizationWrites } from "../src/internal/protectOrganizationWrites.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"
import { database } from "./support/seededD1.ts"

const issuer = "http://127.0.0.1"
const prairie = "org_prairie"
const northline = "org_northline"
const password = "ana-long-password"
const ana = { id: "user_ana", email: "ana@example.test" }
const ed = { id: "user_ed", email: "ed@example.test" }
const vie = { id: "user_vie", email: "vie@example.test" }
const keyName = "Prairie reader"

const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)

type Store = MemoryDB

/** A key as the create route answers it, once, with the key in the clear. */
class Created extends S.Opaque<Created, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The key's id" })),
    key: S.String.pipe(S.annotateKey({ description: "The key in the clear" })),
    referenceId: S.String.pipe(S.annotateKey({ description: "The organization, or the member, it belongs to" }))
  }).pipe($I.annotate("Created", { description: "A created API key" }))
) {
  static readonly FromJson = S.fromJsonString(Created).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

/** The metadata a key stores beside its hash: its ceiling, and for a personal key the member it acts as. */
class Ceiling extends S.Opaque<Ceiling, { readonly brand: unique symbol }>()(
  S.Struct({
    metadata: S.Struct({
      ceiling: S.String.pipe(S.annotateKey({ description: "The role the key acts with at most" })),
      actorName: S.OptionFromOptionalKey(S.String).pipe(
        S.annotateKey({ description: "The member a personal key acts as" })
      )
    }).pipe(S.annotateKey({ description: "What the key stores beside its hash" }))
  }).pipe($I.annotate("Ceiling", { description: "A created API key's stored metadata" }))
) {
  static readonly FromJson = S.fromJsonString(Ceiling).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

/** Three members of Prairie, Ana an admin there and an editor in Northline. */
const store = Effect.fnUntraced(function* (): Effect.fn.Return<Store, AuthCallFailed> {
  const hashed = yield* Effect.tryPromise({ try: () => hashPassword(password), catch: rejectedAuthCall })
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
      password: hashed,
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
      { id: "mem_ed", userId: ed.id, organizationId: prairie, role: "editor", createdAt: at(2) },
      { id: "mem_vie", userId: vie.id, organizationId: prairie, role: "viewer", createdAt: at(3) }
    ],
    team: [],
    teamMember: [],
    organizationRole: [],
    apikey: []
  }
})

const testSettings = BetterAuthSettings.make({
  production: false,
  publicUrl: PublicUrl.makeOption(new URL(issuer)),
  secret: O.some(secret)
})

const makeAuthLayer = (rows: Store) =>
  BetterAuth.layer(testSettings, (resolved) =>
    composeAuth({
      rules: authRules({
        ...choices,
        baseURL: resolved.baseURL,
        rateLimit: false
      }),
      store: AuthStore.Enum.D1,
      declared: authPlugins({
        passkeySite: O.none(),
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none(),
        issuer: resolved.issuer
      })
    })
  ).pipe(Layer.provide(Memory(rows)))

const openAuth = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly auth: BetterAuthShape; readonly rows: Store },
  AuthCallFailed,
  Scope.Scope
> {
  const rows = yield* store()
  const context = yield* Layer.build(makeAuthLayer(rows)).pipe(Effect.mapError(rejectedAuthCall))
  return { auth: Context.get(context, BetterAuth), rows }
})

/** The headers of a JSON request from the site, carrying the cookies of `jar`. */
const headersFor = (jar: Cookies.Cookies) => {
  const headers = new Headers({ "content-type": "application/json", origin: issuer })
  const cookie = Cookies.toCookieHeader(jar)
  if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
  return headers
}

/** One POST under /api/auth with the cookies of `jar`. */
const post = Effect.fnUntraced(function* ({
  auth,
  jar,
  path,
  body
}: {
  readonly auth: BetterAuthShape
  readonly jar: Cookies.Cookies
  readonly path: string
  readonly body: UnknownValue
}): Effect.fn.Return<Response, S.SchemaError | BetterAuthError> {
  const json = yield* UnknownValue.FromJson.encodeEffect(body)
  const request = new Request(`${issuer}/api/auth${path}`, { method: "POST", headers: headersFor(jar), body: json })
  return yield* auth.handle(request)
}, Effect.mapError(rejectedAuthCall))

/** The cookies of `email` signed in with the shared password. */
const signedJar = Effect.fnUntraced(function* ({
  auth,
  email
}: {
  readonly auth: BetterAuthShape
  readonly email: string
}): Effect.fn.Return<Cookies.Cookies, AuthCallFailed> {
  const response = yield* post({ auth, jar: Cookies.empty, path: "/sign-in/email", body: { email, password } })
  return Cookies.fromSetCookie(response.headers.getSetCookie())
})

const createBody = ({
  organizationId,
  ceiling
}: {
  readonly organizationId: string
  readonly ceiling: "viewer" | "editor"
}) => ({
  configId: organizationKeyConfigId,
  organizationId,
  name: keyName,
  metadata: { ceiling }
})

const personalBody = ({ organizationId, name }: { readonly organizationId: string; readonly name: string }) => ({
  configId: personalKeyConfigId,
  organizationId,
  name
})

const textOf = (response: Response) => Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })

const createdKey = (response: Response) =>
  textOf(response).pipe(
    Effect.flatMap((text) => Created.FromJson.decodeEffect(text).pipe(Effect.mapError(rejectedAuthCall)))
  )

const ceilingOf = (response: Response) =>
  textOf(response).pipe(
    Effect.flatMap((text) => Ceiling.FromJson.decodeEffect(text).pipe(Effect.mapError(rejectedAuthCall)))
  )

/** A key created by a POST of `body` with the cookies of `jar`. */
const createKey = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuthShape
  readonly jar: Cookies.Cookies
  readonly body: UnknownValue
}): Effect.fn.Return<Created, AuthCallFailed> {
  const response = yield* post({ ...input, path: "/api-key/create" })
  return yield* createdKey(response)
})

const itemsOf = (organizationId: string): ReadonlyArray<S.Json> => {
  if (organizationId === prairie) return ["prairie-bolt"]
  if (organizationId === northline) return ["northline-bolt"]
  return []
}

/** Read items in `organizationId` with `key` through {@link readOrganizationItems} and record each list in `calls`. */
const readWith = ({
  auth,
  rows,
  key,
  organizationId,
  calls
}: {
  readonly auth: BetterAuthShape
  readonly rows: Store
  readonly key: string
  readonly organizationId: string
  readonly calls: Ref.Ref<ReadonlyArray<string>>
}) =>
  readOrganizationItems({
    verify: verifyOrganizationKey(auth.api),
    key,
    organizationId,
    memberRemains: (member) =>
      Effect.sync(() =>
        A.some(
          tableOf({ rows, table: "member" }),
          (row) => row["userId"] === member.userId && row["organizationId"] === member.organizationId
        )
      ),
    list: (id) => Ref.update(calls, A.append(id)).pipe(Effect.as(itemsOf(id)))
  })

/** The rows of `table` in `rows`. */
const tableOf = ({ rows, table }: { readonly rows: Store; readonly table: string }) => {
  const found = rows[table]
  assertDefined(found)
  return found
}

/** The stored row of the key `id`. */
const storedKey = ({ rows, id }: { readonly rows: Store; readonly id: string }) =>
  Effect.fromOption(A.findFirst(tableOf({ rows, table: "apikey" }), (row) => row["id"] === id)).pipe(
    Effect.mapError(rejectedAuthCall)
  )

/** The reason from {@link ApiKeyRefused} for `key` in `organizationId`, or the items the key read. */
const refusalOf = (input: Parameters<typeof readWith>[0]) =>
  readWith(input).pipe(
    Effect.mapError((refused) => refused.reason),
    Effect.result
  )

const gated = OrganizationRecordsD1.pipe(Layer.provideMerge(database))
layer(gated, { timeout: "60 seconds" })("Better Auth organization admission", (test) => {
  test.effect(
    "keeps both team writes in Prairie if the session switches after admission",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, D1Binding | Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const select = (organizationId: string) =>
        post({ auth, jar, path: "/organization/set-active", body: { organizationId } }).pipe(
          Effect.tap((response) => Effect.sync(() => expect(response.status).toBe(200)))
        )
      const handle = protectOrganizationWrites({
        database: yield* D1Binding,
        session: auth.session,
        handle: (request) =>
          select(northline).pipe(
            Effect.orDie,
            Effect.andThen(() => auth.handle(request))
          )
      })
      const switched = { ...auth, handle }
      yield* select(prairie)
      const created = yield* post({
        auth: switched,
        jar,
        path: "/organization/create-team",
        body: { name: "Receiving" }
      })
      expect(created.status).toBe(200)
      const [team] = tableOf({ rows, table: "team" })
      assertDefined(team)
      expect(team["organizationId"]).toBe(prairie)
      yield* select(prairie)
      const updated = yield* post({
        auth: switched,
        jar,
        path: "/organization/update-team",
        body: { teamId: team["id"], data: { name: "Intake" } }
      })
      expect(updated.status).toBe(200)
      expect(tableOf({ rows, table: "team" })).toMatchObject([{ name: "Intake", organizationId: prairie }])
      for (const path of ["/organization/set-active-team", "/device/approve", "/oauth2/consent", "/oauth2/continue"]) {
        yield* select(prairie)
        const changed = yield* post({
          auth: switched,
          jar,
          path,
          body: { teamId: team["id"], userCode: "ABCD1234", accept: true }
        })
        expect(changed.status, path).toBe(409)
      }
      yield* select(prairie)
      const authorize = yield* handle(
        new Request(`${issuer}/api/auth/oauth2/authorize?client_id=closing&response_type=code`, {
          headers: headersFor(jar)
        })
      ).pipe(Effect.mapError(rejectedAuthCall))
      expect(authorize.status).toBe(409)
    })
  )

  test.effect(
    "lets a member clear a closing organization but guards an omitted selection",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof gated> | Scope.Scope> {
      const { auth } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const records = yield* OrganizationRecords
      const closed = yield* records.close(
        DepartureRequest.make({ organizationId: OrganizationId.make(prairie), slug: prairie })
      )
      expect(closed).toBe(true)
      const handle = protectOrganizationWrites({
        database: yield* D1Binding,
        session: auth.session,
        handle: auth.handle
      })
      const select = (body: UnknownValue) =>
        post({ auth: { ...auth, handle }, jar, path: "/organization/set-active", body })
      const omitted = yield* select({})
      expect(omitted.status).toBe(409)
      const personal = protectOrganizationWrites({
        database: yield* D1Binding,
        session: auth.session,
        handle: () => Effect.succeed(new Response(null, { status: 204 }))
      })
      const accountOnly = yield* post({
        auth: { ...auth, handle: personal },
        jar,
        path: "/sso/register",
        body: { providerId: "personal" }
      })
      expect(accountOnly.status).toBe(204)
      const cleared = yield* select({ organizationId: null })
      expect(cleared.status).toBe(200)
      const current = yield* auth.session(headersFor(jar))
      expect(O.exists(current, (who) => O.isNone(who.activeOrganizationId))).toBe(true)
    })
  )
})

describe("Organization API keys", () => {
  it.effect(
    "stores a hash and shows the key once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const response = yield* post({
        auth,
        jar,
        path: "/api-key/create",
        body: createBody({ organizationId: prairie, ceiling: "viewer" })
      })
      expect(response.status).toBe(200)
      const created = yield* createdKey(response)
      expect(created.referenceId).toBe(prairie)
      const row = yield* storedKey({ rows, id: created.id })
      expect(row["key"]).not.toBe(created.key)
      const hashed = yield* Effect.tryPromise({ try: () => defaultKeyHasher(created.key), catch: rejectedAuthCall })
      expect(row["key"]).toBe(hashed)
      const again = yield* auth
        .handle(
          new Request(`${issuer}/api/auth/api-key/get?id=${created.id}&configId=${organizationKeyConfigId}`, {
            headers: headersFor(jar)
          })
        )
        .pipe(Effect.mapError(rejectedAuthCall))
      const body = yield* textOf(again)
      expect(again.status).toBe(200)
      expect(Str.includes(body, created.key)).toBe(false)
    }, Effect.scoped)
  )

  it.effect(
    "reads the organization's items",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | ApiKeyRefused, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const created = yield* createKey({ auth, jar, body: createBody({ organizationId: prairie, ceiling: "viewer" }) })
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const items = yield* readWith({ auth, rows, key: created.key, organizationId: prairie, calls })
      expect(items).toEqual(["prairie-bolt"])
      const listed = yield* Ref.get(calls)
      expect(listed).toEqual([prairie])
    }, Effect.scoped)
  )

  it.effect(
    "refuses a revoked key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const created = yield* createKey({ auth, jar, body: createBody({ organizationId: prairie, ceiling: "viewer" }) })
      const removed = yield* post({
        auth,
        jar,
        path: "/api-key/delete",
        body: { configId: organizationKeyConfigId, keyId: created.id }
      })
      expect(removed.status).toBe(200)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* refusalOf({ auth, rows, key: created.key, organizationId: prairie, calls })
      assertFailure(read, "Invalid")
      const listed = yield* Ref.get(calls)
      expect(listed).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "refuses an expired key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const created = yield* createKey({ auth, jar, body: createBody({ organizationId: prairie, ceiling: "viewer" }) })
      rows["apikey"] = A.map(tableOf({ rows, table: "apikey" }), (row) =>
        row["id"] === created.id ? { ...row, expiresAt: at(0) } : row
      )
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* refusalOf({ auth, rows, key: created.key, organizationId: prairie, calls })
      assertFailure(read, "Expired")
      const listed = yield* Ref.get(calls)
      expect(listed).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "refuses a Prairie key for Northline",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const created = yield* createKey({ auth, jar, body: createBody({ organizationId: prairie, ceiling: "viewer" }) })
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* refusalOf({ auth, rows, key: created.key, organizationId: northline, calls })
      assertFailure(read, "WrongOrganization")
      const listed = yield* Ref.get(calls)
      expect(listed).toEqual([])
      const other = yield* post({
        auth,
        jar,
        path: "/api-key/create",
        body: createBody({ organizationId: northline, ceiling: "viewer" })
      })
      expect(other.status).toBe(403)
    }, Effect.scoped)
  )

  it.effect(
    "refuses a non-admin at creation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ed.email })
      const response = yield* post({
        auth,
        jar,
        path: "/api-key/create",
        body: createBody({ organizationId: prairie, ceiling: "viewer" })
      })
      expect(response.status).toBe(403)
    }, Effect.scoped)
  )

  it.effect(
    "lets a member issue and use a personal key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | ApiKeyRefused, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ed.email })
      const response = yield* post({
        auth,
        jar,
        path: "/api-key/create",
        body: personalBody({ organizationId: prairie, name: "Ed reader" })
      })
      expect(response.status).toBe(200)
      const text = yield* textOf(response)
      const created = yield* Created.FromJson.decodeEffect(text).pipe(Effect.mapError(rejectedAuthCall))
      const stored = yield* Ceiling.FromJson.decodeEffect(text).pipe(Effect.mapError(rejectedAuthCall))
      expect(created.referenceId).toBe(ed.id)
      expect(stored.metadata.ceiling).toBe("editor")
      expect(stored.metadata.actorName).toEqual(O.some("Ed"))
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const items = yield* readWith({ auth, rows, key: created.key, organizationId: prairie, calls })
      expect(items).toEqual(["prairie-bolt"])
      const other = yield* refusalOf({ auth, rows, key: created.key, organizationId: northline, calls })
      assertFailure(other, "WrongOrganization")
    }, Effect.scoped)
  )

  it.effect(
    "refuses a personal key after the member is removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ed.email })
      const created = yield* createKey({
        auth,
        jar,
        body: personalBody({ organizationId: prairie, name: "Ed reader" })
      })
      rows["member"] = A.filter(tableOf({ rows, table: "member" }), (row) => row["userId"] !== ed.id)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* refusalOf({ auth, rows, key: created.key, organizationId: prairie, calls })
      assertFailure(read, "MemberRemoved")
      const listed = yield* Ref.get(calls)
      expect(listed).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "refuses a member revoking another member's key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth } = yield* openAuth()
      const anaJar = yield* signedJar({ auth, email: ana.email })
      const created = yield* createKey({
        auth,
        jar: anaJar,
        body: personalBody({ organizationId: prairie, name: "Ana reader" })
      })
      const edJar = yield* signedJar({ auth, email: ed.email })
      const removed = yield* post({
        auth,
        jar: edJar,
        path: "/api-key/delete",
        body: { configId: personalKeyConfigId, keyId: created.id }
      })
      expect(removed.status).toBe(404)
    }, Effect.scoped)
  )

  it.effect(
    "lets an admin revoke a personal key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth, rows } = yield* openAuth()
      const edJar = yield* signedJar({ auth, email: ed.email })
      const created = yield* createKey({
        auth,
        jar: edJar,
        body: personalBody({ organizationId: prairie, name: "Ed reader" })
      })
      const anaJar = yield* signedJar({ auth, email: ana.email })
      const removed = yield* post({
        auth,
        jar: anaJar,
        path: "/api-key/delete",
        body: { configId: personalKeyConfigId, keyId: created.id }
      })
      expect(removed.status).toBe(200)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* refusalOf({ auth, rows, key: created.key, organizationId: prairie, calls })
      assertFailure(read, "Invalid")
    }, Effect.scoped)
  )

  it.effect(
    "stores the ceiling an admin picks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth } = yield* openAuth()
      const jar = yield* signedJar({ auth, email: ana.email })
      const response = yield* post({
        auth,
        jar,
        path: "/api-key/create",
        body: createBody({ organizationId: prairie, ceiling: "editor" })
      })
      expect(response.status).toBe(200)
      const stored = yield* ceilingOf(response)
      expect(stored.metadata.ceiling).toBe("editor")
    }, Effect.scoped)
  )

  it.effect(
    "stores a personal key's ceiling as the member's role",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, Scope.Scope> {
      const { auth } = yield* openAuth()
      const editor = yield* signedJar({ auth, email: ed.email })
      const editorKey = yield* post({
        auth,
        jar: editor,
        path: "/api-key/create",
        body: personalBody({ organizationId: prairie, name: "Ed reader" })
      })
      const editorStored = yield* ceilingOf(editorKey)
      expect(editorStored.metadata.ceiling).toBe("editor")
      const viewer = yield* signedJar({ auth, email: vie.email })
      const viewerKey = yield* post({
        auth,
        jar: viewer,
        path: "/api-key/create",
        body: personalBody({ organizationId: prairie, name: "Vie reader" })
      })
      const viewerStored = yield* ceilingOf(viewerKey)
      expect(viewerStored.metadata.ceiling).toBe("viewer")
    }, Effect.scoped)
  )
})
