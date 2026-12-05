/**
 * Organization and personal API keys: an admin creates an organization key and picks its ceiling, a member creates a
 * personal key that acts as themselves, and a key is refused after revocation, expiry, another organization, removal
 * of that member, or a non-admin creating an organization key.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { defaultKeyHasher } from "@better-auth/api-key"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { ApiKeyRefused, readOrganizationItems, verifyOrganizationKey } from "@inventory/access-host/ApiKeyItems"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { organizationKeyConfigId, personalKeyConfigId } from "@inventory/access-host/OrganizationKeys"

import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const issuer = "http://127.0.0.1"
const prairie = "org_prairie"
const northline = "org_northline"
const password = "ana-long-password"
const ana = { id: "user_ana", email: "ana@example.test" }
const ed = { id: "user_ed", email: "ed@example.test" }
const vie = { id: "user_vie", email: "vie@example.test" }
const keyName = "Prairie reader"

const at = (millis: number) => new Date(millis)

interface KeyRow {
  id: string
  key: string
  expiresAt: Date | null
}

interface MemberRow {
  userId: string
  organizationId: string
}

interface Rows {
  apikey: Array<KeyRow>
  member: Array<MemberRow>
}

const Created = S.Struct({
  id: S.String,
  key: S.String,
  referenceId: S.String
})

const store = Effect.fnUntraced(function* () {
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
    apikey: [] as Array<KeyRow>
  }
})

const openAuth = Effect.fnUntraced(function* () {
  const rows = yield* store()
  const rules = authOptions({
    ...choices,
    baseURL: O.some(issuer),
    database: memoryAdapter(rows),
    secret,
    rateLimit: false
  })
  const auth = betterAuth(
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
  return { auth, rows }
})

const withCookie = (jar: Cookies.Cookies, headers: Headers) => {
  const cookie = Cookies.toCookieHeader(jar)
  if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
  return headers
}

const signIn = (
  auth: { handler: (request: Request) => Promise<Response> },
  jar: { current: Cookies.Cookies },
  email: string
) => {
  const headers = withCookie(jar.current, new Headers({ "content-type": "application/json", origin: issuer }))
  return Effect.tryPromise({
    try: () =>
      auth.handler(
        new Request(`${issuer}/api/auth/sign-in/email`, {
          method: "POST",
          headers,
          body: JSON.stringify({ email, password })
        })
      ),
    catch: rejectedAuthCall
  }).pipe(
    Effect.tap((response) =>
      Effect.sync(() => {
        jar.current = Cookies.merge(jar.current, Cookies.fromSetCookie(response.headers.getSetCookie()))
      })
    )
  )
}

const post = (
  auth: { handler: (request: Request) => Promise<Response> },
  jar: Cookies.Cookies,
  path: string,
  body: unknown
) => {
  const headers = withCookie(jar, new Headers({ "content-type": "application/json", origin: issuer }))
  return Effect.tryPromise({
    try: () =>
      auth.handler(new Request(`${issuer}/api/auth${path}`, { method: "POST", headers, body: JSON.stringify(body) })),
    catch: rejectedAuthCall
  })
}

const createBody = (organizationId: string, ceiling: "viewer" | "editor" = "viewer") => ({
  configId: organizationKeyConfigId,
  organizationId,
  name: keyName,
  metadata: { ceiling }
})

const personalBody = (organizationId: string, name: string) => ({
  configId: personalKeyConfigId,
  organizationId,
  name
})

const textOf = (response: Response) => Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })

const createdKey = (response: Response) =>
  textOf(response).pipe(
    Effect.flatMap((text) => S.decodeEffect(S.fromJsonString(Created))(text).pipe(Effect.mapError(rejectedAuthCall)))
  )

const signedJar = (auth: { handler: (request: Request) => Promise<Response> }, email: string) =>
  Effect.gen(function* () {
    const jar = { current: Cookies.empty }
    const response = yield* signIn(auth, jar, email)
    return { response, jar: jar.current }
  })

const itemsOf = (organizationId: string): ReadonlyArray<S.Json> => {
  if (organizationId === prairie) return ["prairie-bolt"]
  if (organizationId === northline) return ["northline-bolt"]
  return []
}

const readWith = (
  auth: { readonly api: { verifyApiKey: Parameters<typeof verifyOrganizationKey>[0] } },
  rows: Rows,
  key: string,
  organizationId: string,
  calls: Ref.Ref<ReadonlyArray<string>>
) =>
  readOrganizationItems({
    verify: verifyOrganizationKey(auth.api.verifyApiKey),
    key,
    organizationId,
    memberRemains: (userId, org) =>
      Promise.resolve(A.some(rows.member, (row) => row.userId === userId && row.organizationId === org)),
    list: (id) => Ref.update(calls, A.append(id)).pipe(Effect.as(itemsOf(id)))
  })

const Ceiling = S.Struct({
  metadata: S.Struct({
    ceiling: S.String,
    actorName: S.String.pipe(S.optionalKey),
    organizationId: S.String.pipe(S.optionalKey)
  })
})

const ceilingOf = (response: Response) =>
  textOf(response).pipe(
    Effect.flatMap((text) => S.decodeEffect(S.fromJsonString(Ceiling))(text).pipe(Effect.mapError(rejectedAuthCall)))
  )

const storedKey = (rows: Rows, id: string) => A.findFirst(rows.apikey, (row) => row.id === id)

describe("Organization API keys", () => {
  it.effect("stores a hash and shows the key once", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const response = yield* post(auth, jar, "/api-key/create", createBody(prairie))
      expect(response.status).toBe(200)
      const created = yield* createdKey(response)
      expect(created.referenceId).toBe(prairie)
      const row = storedKey(rows, created.id)
      expect(O.isSome(row)).toBe(true)
      if (O.isSome(row)) {
        expect(row.value.key).not.toBe(created.key)
        const hashed = yield* Effect.tryPromise({ try: () => defaultKeyHasher(created.key), catch: rejectedAuthCall })
        expect(row.value.key).toBe(hashed)
      }
      const again = yield* Effect.tryPromise({
        try: () =>
          auth.handler(
            new Request(`${issuer}/api/auth/api-key/get?id=${created.id}&configId=${organizationKeyConfigId}`, {
              headers: withCookie(jar, new Headers({ origin: issuer }))
            })
          ),
        catch: rejectedAuthCall
      })
      const body = yield* textOf(again)
      expect(again.status).toBe(200)
      expect(body.includes(created.key)).toBe(false)
    })
  )

  it.effect("reads the organization's items", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const items = yield* readWith(auth, rows, created.key, prairie, calls)
      expect(items).toEqual(["prairie-bolt"])
      expect(yield* Ref.get(calls)).toEqual([prairie])
    })
  )

  it.effect("refuses a revoked key", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const removed = yield* post(auth, jar, "/api-key/delete", {
        configId: organizationKeyConfigId,
        keyId: created.id
      })
      expect(removed.status).toBe(200)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, rows, created.key, prairie, calls))
      expect(Result.isFailure(read)).toBe(true)
      if (Result.isFailure(read)) expect(read.failure).toEqual(ApiKeyRefused.make({ reason: "Invalid" }))
      expect(yield* Ref.get(calls)).toEqual([])
    })
  )

  it.effect("refuses an expired key", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const row = storedKey(rows, created.id)
      if (O.isSome(row)) row.value.expiresAt = new Date(0)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, rows, created.key, prairie, calls))
      expect(Result.isFailure(read)).toBe(true)
      if (Result.isFailure(read)) expect(read.failure).toEqual(ApiKeyRefused.make({ reason: "Expired" }))
      expect(yield* Ref.get(calls)).toEqual([])
    })
  )

  it.effect("refuses a Prairie key for Northline", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, rows, created.key, northline, calls))
      expect(Result.isFailure(read)).toBe(true)
      if (Result.isFailure(read)) expect(read.failure).toEqual(ApiKeyRefused.make({ reason: "WrongOrganization" }))
      expect(yield* Ref.get(calls)).toEqual([])
      const other = yield* post(auth, jar, "/api-key/create", createBody(northline))
      expect(other.status).toBe(403)
    })
  )

  it.effect("refuses a non-admin at creation", () =>
    Effect.gen(function* () {
      const { auth } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ed.email)
      const response = yield* post(auth, jar, "/api-key/create", createBody(prairie))
      expect(response.status).toBe(403)
    })
  )

  it.effect("lets a member issue and use a personal key", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ed.email)
      const response = yield* post(auth, jar, "/api-key/create", personalBody(prairie, "Ed reader"))
      expect(response.status).toBe(200)
      const text = yield* textOf(response)
      const created = yield* S.decodeEffect(S.fromJsonString(Created))(text).pipe(Effect.mapError(rejectedAuthCall))
      const stored = yield* S.decodeEffect(S.fromJsonString(Ceiling))(text).pipe(Effect.mapError(rejectedAuthCall))
      expect(created.referenceId).toBe(ed.id)
      expect(stored.metadata.ceiling).toBe("editor")
      expect(stored.metadata.actorName).toBe("Ed")
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const items = yield* readWith(auth, rows, created.key, prairie, calls)
      expect(items).toEqual(["prairie-bolt"])
      const other = yield* Effect.result(readWith(auth, rows, created.key, northline, calls))
      expect(Result.isFailure(other)).toBe(true)
      if (Result.isFailure(other)) expect(other.failure).toEqual(ApiKeyRefused.make({ reason: "WrongOrganization" }))
    })
  )

  it.effect("refuses a personal key after the member is removed", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ed.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", personalBody(prairie, "Ed reader")))
      rows.member = A.filter(rows.member, (row) => row.userId !== ed.id)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, rows, created.key, prairie, calls))
      expect(Result.isFailure(read)).toBe(true)
      if (Result.isFailure(read)) expect(read.failure).toEqual(ApiKeyRefused.make({ reason: "MemberRemoved" }))
      expect(yield* Ref.get(calls)).toEqual([])
    })
  )

  it.effect("refuses a member revoking another member's key", () =>
    Effect.gen(function* () {
      const { auth } = yield* openAuth()
      const anaJar = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(
        yield* post(auth, anaJar.jar, "/api-key/create", personalBody(prairie, "Ana reader"))
      )
      const edJar = yield* signedJar(auth, ed.email)
      const removed = yield* post(auth, edJar.jar, "/api-key/delete", {
        configId: personalKeyConfigId,
        keyId: created.id
      })
      expect(removed.status).toBe(404)
    })
  )

  it.effect("lets an admin revoke a personal key", () =>
    Effect.gen(function* () {
      const { auth, rows } = yield* openAuth()
      const edJar = yield* signedJar(auth, ed.email)
      const created = yield* createdKey(
        yield* post(auth, edJar.jar, "/api-key/create", personalBody(prairie, "Ed reader"))
      )
      const anaJar = yield* signedJar(auth, ana.email)
      const removed = yield* post(auth, anaJar.jar, "/api-key/delete", {
        configId: personalKeyConfigId,
        keyId: created.id
      })
      expect(removed.status).toBe(200)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, rows, created.key, prairie, calls))
      expect(Result.isFailure(read)).toBe(true)
    })
  )

  it.effect("stores the ceiling an admin picks", () =>
    Effect.gen(function* () {
      const { auth } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const response = yield* post(auth, jar, "/api-key/create", createBody(prairie, "editor"))
      expect(response.status).toBe(200)
      const stored = yield* ceilingOf(response)
      expect(stored.metadata.ceiling).toBe("editor")
    })
  )

  it.effect("stores a personal key's ceiling as the member's role", () =>
    Effect.gen(function* () {
      const { auth } = yield* openAuth()
      const editor = yield* signedJar(auth, ed.email)
      const editorKey = yield* post(auth, editor.jar, "/api-key/create", personalBody(prairie, "Ed reader"))
      expect((yield* ceilingOf(editorKey)).metadata.ceiling).toBe("editor")
      const viewer = yield* signedJar(auth, vie.email)
      const viewerKey = yield* post(auth, viewer.jar, "/api-key/create", personalBody(prairie, "Vie reader"))
      expect((yield* ceilingOf(viewerKey)).metadata.ceiling).toBe("viewer")
    })
  )
})
