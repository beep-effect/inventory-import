/**
 * Organization API keys: an admin creates one, it reads only that organization's items, and it is refused after
 * revocation, after expiry, for another organization, and when a non-admin tries to create one.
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
import { organizationKeyConfigId } from "@inventory/access-host/OrganizationKeys"

import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const issuer = "http://127.0.0.1"
const prairie = "org_prairie"
const northline = "org_northline"
const password = "ana-long-password"
const ana = { id: "user_ana", email: "ana@example.test" }
const ed = { id: "user_ed", email: "ed@example.test" }
const keyName = "Prairie reader"

const at = (millis: number) => new Date(millis)

interface KeyRow {
  id: string
  key: string
  expiresAt: Date | null
}

interface Rows {
  apikey: Array<KeyRow>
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
      { id: ed.id, name: "Ed", email: ed.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) }
    ],
    account: A.map([ana.id, ed.id], (id) => ({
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
      { id: "mem_ed", userId: ed.id, organizationId: prairie, role: "editor", createdAt: at(2) }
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

const createBody = (organizationId: string) => ({
  configId: organizationKeyConfigId,
  organizationId,
  name: keyName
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
  key: string,
  organizationId: string,
  calls: Ref.Ref<ReadonlyArray<string>>
) =>
  readOrganizationItems({
    verify: verifyOrganizationKey(auth.api.verifyApiKey),
    key,
    organizationId,
    list: (id) => Ref.update(calls, A.append(id)).pipe(Effect.as(itemsOf(id)))
  })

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
      const { auth } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const items = yield* readWith(auth, created.key, prairie, calls)
      expect(items).toEqual(["prairie-bolt"])
      expect(yield* Ref.get(calls)).toEqual([prairie])
    })
  )

  it.effect("refuses a revoked key", () =>
    Effect.gen(function* () {
      const { auth } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const removed = yield* post(auth, jar, "/api-key/delete", {
        configId: organizationKeyConfigId,
        keyId: created.id
      })
      expect(removed.status).toBe(200)
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, created.key, prairie, calls))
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
      const read = yield* Effect.result(readWith(auth, created.key, prairie, calls))
      expect(Result.isFailure(read)).toBe(true)
      if (Result.isFailure(read)) expect(read.failure).toEqual(ApiKeyRefused.make({ reason: "Expired" }))
      expect(yield* Ref.get(calls)).toEqual([])
    })
  )

  it.effect("refuses a Prairie key for Northline", () =>
    Effect.gen(function* () {
      const { auth } = yield* openAuth()
      const { jar } = yield* signedJar(auth, ana.email)
      const created = yield* createdKey(yield* post(auth, jar, "/api-key/create", createBody(prairie)))
      const calls = yield* Ref.make<ReadonlyArray<string>>([])
      const read = yield* Effect.result(readWith(auth, created.key, northline, calls))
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
})
