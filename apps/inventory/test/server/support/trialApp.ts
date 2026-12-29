/**
 * Shared PostgreSQL-backed integration trial server and HTTP helpers for server tests.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"

import { D1, D1Binding } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import { AccessAdaptersD1, accessServices } from "@inventory/access-host/Host"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"

import { temporaryPostgres } from "../../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { AddressLimit } from "../../../src/server/AddressLimit.service.ts"
import type { Served } from "../../../src/server/App.layer.ts"
import { makeApp, toServe } from "../../../src/server/App.layer.ts"
import { modelsOnD1 } from "../../../src/server/Models.service.ts"
import { noNetwork, settingsLayer, testOrigin, testSettings } from "./app.ts"
import { deliveredOn, foundingOf, testOperator } from "./foundedPeople.ts"
import { applyTrialMigrations } from "./scim/migrations.ts"
import { upgradeTrialAccounts } from "./scim/upgrade.ts"

/**
 * The deployed Worker app surface exposed to integration server tests.
 *
 * @category models
 */
export type TrialApp = Pick<Served, "serve">

/**
 * Decode a JSON response body using the given Effect Schema.
 *
 * @category programs
 */
export const readJson = <A, I>(input: {
  readonly schema: S.Codec<A, I>
  readonly response: Response
}): Effect.Effect<A, S.SchemaError> =>
  Effect.promise(() => input.response.json()).pipe(Effect.flatMap(S.decodeUnknownEffect(input.schema)))

/**
 * Boot the PostgreSQL-backed integration trial app with seeded MCP and dual-organization reviewer identities.
 *
 * @category constructors
 */
export const openTrialApp = Effect.fn("TrialAppTest.openTrialApp")(function* (input: {
  readonly pluginRoutes: boolean
  readonly settings?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<
  TrialApp & {
    readonly pool: Effect.Success<typeof temporaryPostgres>
    /** Waits until the access model has written the rows of every command before it. */
    readonly settled: Effect.Effect<void>
  },
  PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
  D1Binding | FileSystem.FileSystem | Scope.Scope
> {
  const source = yield* D1Binding
  const pool = yield* temporaryPostgres
  yield* applyTrialMigrations(pool)
  yield* Effect.promise(() =>
    source.batch([
      source.prepare(
        "INSERT OR IGNORE INTO \"user\" (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('usr_mcp_member', 'MCP Member', 'mcp-member@example-works.test', 1, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z'), ('usr_reviewer', 'Trial reviewer', 'reviewer@example-works.test', 1, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z')"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) SELECT 'acc_mcp_member', 'usr_mcp_member', 'credential', 'usr_mcp_member', password, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z' FROM account WHERE id = 'acc_dana'"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) SELECT 'acc_reviewer', 'usr_reviewer', 'credential', 'usr_reviewer', password, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z' FROM account WHERE id = 'acc_dana'"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO member (id, organizationId, name, role, userId, createdAt) VALUES ('mem_mcp_prairie', 'org_prairie', 'MCP Member', 'viewer', 'usr_mcp_member', '2026-11-01T00:00:00.000Z'), ('mem_mcp_northline', 'org_northline', 'MCP Member', 'viewer', 'usr_mcp_member', '2026-11-01T00:00:00.001Z'), ('mem_reviewer', 'org_prairie', 'Trial reviewer', 'admin', 'usr_reviewer', '2026-11-01T00:00:00.000Z'), ('mem_reviewer_northline', 'org_northline', 'Trial reviewer', 'admin', 'usr_reviewer', '2026-11-01T00:00:00.001Z')"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO member (id, organizationId, name, role, createdAt) VALUES ('mem_directory', 'org_prairie', 'Prairie directory', 'admin', '2026-11-01T00:00:00.000Z')"
      )
    ])
  )
  yield* upgradeTrialAccounts(pool)
  const guarded = MemberDirectoryD1
  const memory = yield* Effect.clockWith((clock) =>
    Effect.sync(() => InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() }))
  )
  const server = yield* Effect.acquireRelease(
    Effect.sync(() =>
      toServe(
        makeApp({
          access: (build) =>
            accessServices({ ...build, postgresAuth: true }).pipe(
              Layer.provideMerge(Layer.merge(AccessAdaptersD1, guarded))
            ),
          database: D1.layer({ db: source }),
          identity: SessionIdentityLive,
          sessions: SessionLookupLive,
          models: modelsOnD1({ platform: memory.layer }),
          production: false,
          docs: false,
          http: noNetwork,
          limit: AddressLimit.open,
          auth: trialSignIn({
            pluginRoutes: input.pluginRoutes,
            challenge: O.none(),
            d1: source,
            connection: Effect.succeed(pool),
            production: false,
            credential: Redacted.make(SecureRandom.uuidV4Unsafe()),
            delivery: O.none()
          })
        }).pipe(
          Layer.provide(
            settingsLayer({
              ...testSettings,
              PWNED_PASSWORD_CHECK: "false",
              AUTH_OPERATOR_EMAILS: testOperator,
              ...input.settings
            })
          )
        )
      )
    ),
    (server) => server.dispose
  )
  return { serve: server.serve, pool, settled: deliveredOn(memory.control) }
})

/**
 * Send one same-origin request against the integration trial app.
 *
 * @category programs
 */
export const callSite = Effect.fn("TrialAppTest.callSite")(function* (input: {
  readonly site: TrialApp
  readonly method: "GET" | "POST" | "DELETE"
  readonly path: string
  readonly cookie?: string
  readonly bearer?: string
  readonly jsonBody?: unknown
  readonly formBody?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<Response> {
  const cookie = O.fromUndefinedOr(input.cookie).pipe(O.filter(Str.isNonEmpty))
  const formBody = O.fromUndefinedOr(input.formBody)
  const jsonBody = O.fromUndefinedOr(input.jsonBody)
  const contentType = O.match(formBody, {
    onSome: () => O.some("application/x-www-form-urlencoded"),
    onNone: () => O.as(jsonBody, "application/json")
  })
  const encodedBody = yield* O.match(formBody, {
    onSome: (form) => Effect.succeedSome(new URLSearchParams(form).toString()),
    onNone: () =>
      jsonBody.pipe(
        O.map((value) => UnknownValue.FromJson.encodeEffect(value).pipe(Effect.orDie)),
        Effect.transposeOption
      )
  })
  const headers: Record<string, string> = {
    origin: testOrigin,
    "sec-fetch-site": "same-origin",
    ...R.getSomes({
      cookie,
      authorization: O.map(O.fromUndefinedOr(input.bearer), (token) => `Bearer ${token}`),
      "content-type": contentType
    })
  }
  return yield* input.site.serve(
    new Request(`${testOrigin}${input.path}`, {
      method: input.method,
      headers,
      ...R.getSomes({ body: encodedBody })
    })
  )
})

/**
 * Layer response `Set-Cookie` headers over held session cookies.
 *
 * @category combinators
 */
export const mergeCookies = (input: { readonly held: Cookies.Cookies; readonly response: Response }): Cookies.Cookies =>
  Cookies.merge(input.held, Cookies.fromSetCookie(input.response.headers.getSetCookie()))

/**
 * Sign in as a seeded test account and select its active organization.
 *
 * @category programs
 */
export const loginWithOrg = Effect.fn("TrialAppTest.loginWithOrg")(function* (input: {
  readonly site: TrialApp
  readonly email: string
  readonly organizationId: string
}): Effect.fn.Return<Cookies.Cookies> {
  const signed = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/sign-in/email",
    jsonBody: { email: input.email, password: testAccountPassword }
  })
  expect(signed.status).toBe(200)
  const jar = mergeCookies({ held: Cookies.empty, response: signed })
  const activated = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/organization/set-active",
    cookie: Cookies.toCookieHeader(jar),
    jsonBody: { organizationId: input.organizationId }
  })
  expect(activated.status).toBe(200)
  return mergeCookies({ held: jar, response: activated })
})

/**
 * Set Prairie up as an operator does, so its admin can change its people through the access model.
 *
 * @category programs
 */
export const foundTrialPrairie = Effect.fn("TrialAppTest.foundTrialPrairie")(function* (
  site: Pick<Effect.Success<ReturnType<typeof openTrialApp>>, "serve" | "settled">
): Effect.fn.Return<void> {
  const operator = yield* loginWithOrg({ site, email: testOperator, organizationId: "org_prairie" })
  const founded = yield* callSite({
    site,
    method: "POST",
    path: "/api/model/access/admin",
    cookie: Cookies.toCookieHeader(operator),
    jsonBody: foundingOf("org_prairie")
  })
  expect(founded.status).toBe(201)
  yield* site.settled
})
