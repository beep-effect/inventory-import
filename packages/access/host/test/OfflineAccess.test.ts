/**
 * Exercise the signed preview beside the Better Auth wildcard, using a session and membership that
 * change between requests. A failed check must never look like evidence for deleting a private draft.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { AuthEmail, AuthOrganizationId, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { OfflineAnswer, OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import type { MemberDirectoryShape } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { SignInRoute, offlineAccessRoute } from "@inventory/access-host/SignIn"
import { Member } from "@inventory/kernel/Member"

import { dana } from "./support/dana.ts"

const origin = "http://localhost:8787"
const prepare = '{"_tag":"Prepare"}'
const page = { [pageMemberHeader]: Member.key(dana) }
const session = AuthSession.make({
  email: Result.getOrThrow(AuthEmail.decodeResult("dana@example-works.test")),
  userId: AuthUserId.make("usr_dana"),
  activeOrganizationId: O.some(AuthOrganizationId.make(dana.organizationId)),
  expiresAt: DateTime.makeUnsafe("2099-01-01")
})

const verified = Effect.fnUntraced(function* (
  response: Response
): Effect.fn.Return<{ readonly claim: OfflineClaim; readonly publicKey: Uint8Array }, S.SchemaError> {
  expect(response.status).toBe(200)
  const body: unknown = yield* Effect.promise(() => response.json())
  const answer = yield* OfflineAnswer.decodeUnknownEffect(body)
  const key = yield* Effect.promise(() =>
    crypto.subtle.importKey("raw", new Uint8Array(answer.publicKey), "Ed25519", false, ["verify"])
  )
  const verify = (text: string) =>
    Effect.promise(() =>
      crypto.subtle.verify("Ed25519", key, new Uint8Array(answer.signature), new TextEncoder().encode(text))
    )
  const valid = yield* verify(answer.payload)
  expect(valid).toBe(true)
  const tampered = yield* verify(answer.payload + " ")
  expect(tampered).toBe(false)
  expect(answer.payload).not.toMatch(/usr_|mem_|org_|@/)
  const claim = yield* OfflineClaim.decodeJson(answer.payload)
  return { claim, publicKey: answer.publicKey }
})

it.effect(
  "checks the real session deadline, page, role and account before granting or confirming removal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    let current = session
    let actor = O.some(dana)
    let stored: O.Option<unknown> = O.none()
    let reads = 0
    const auth = Layer.effect(
      BetterAuth,
      Effect.gen(function* () {
        const base = yield* BetterAuth
        const handle: BetterAuthShape["handle"] = base.handle
        const endpoint: BetterAuthShape["endpoint"] = base.endpoint
        const session: BetterAuthShape["session"] = Effect.fn("BetterAuth.session")(() => Effect.succeedSome(current))
        const api: BetterAuthShape["api"] = base.api
        const publicOrigin: BetterAuthShape["publicOrigin"] = base.publicOrigin
        const adapter: BetterAuthShape["adapter"] = {
          ...base.adapter,
          findOne: () =>
            Effect.sync(() => {
              reads++
              return stored
            })
        }
        return BetterAuth.of({ handle, endpoint, session, api, adapter, publicOrigin })
      })
    ).pipe(Layer.provide(BetterAuthTest.signedOut))
    const directory = Layer.effect(
      MemberDirectory,
      Effect.gen(function* () {
        const base = yield* MemberDirectory
        const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("MemberDirectory.actorFor")(() =>
          Effect.succeed(actor)
        )
        const organizationsOf: MemberDirectoryShape["organizationsOf"] = base.organizationsOf
        const inOrganization: MemberDirectoryShape["inOrganization"] = base.inOrganization
        const testAccounts: MemberDirectoryShape["testAccounts"] = base.testAccounts
        const byId: MemberDirectoryShape["byId"] = base.byId
        const stillIn: MemberDirectoryShape["stillIn"] = base.stillIn
        return MemberDirectory.of({ actorFor, organizationsOf, inOrganization, testAccounts, byId, stillIn })
      })
    ).pipe(Layer.provide(MemberDirectoryD1))
    let feed = true
    let sharing = true
    const mounted = Layer.suspend(() => Layer.merge(SignInRoute, offlineAccessRoute({ origin, feed, sharing }))).pipe(
      Layer.provide(directory),
      Layer.provide(auth),
      Layer.provide(HttpServer.layerServices),
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            BETTER_AUTH_URL: origin,
            TEST_ACCOUNTS: "true",
            BETTER_AUTH_SECRET: "local-fictional-test-value-for-the-preview"
          })
        )
      )
    )
    const newServer = Effect.acquireRelease(
      Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
      (web) => Effect.promise(() => web.dispose())
    )
    let server = yield* newServer
    const post = Effect.fnUntraced(function* ({
      body,
      extra
    }: {
      readonly body: string
      readonly extra?: Record<string, string>
    }): Effect.fn.Return<Response> {
      const request = new Request(origin + "/api/auth/offline-import", {
        method: "POST",
        headers: { origin, host: "localhost:8787", "content-type": "application/json", ...extra },
        body
      })
      const response = yield* Effect.promise(() => server.handler(request))
      expect(response.headers.get("cache-control")).toContain("no-store")
      return response
    })
    expect((yield* post({ body: prepare })).status).toBe(403)
    expect((yield* post({ body: prepare, extra: { ...page, origin: "https://elsewhere.invalid" } })).status).toBe(403)
    expect((yield* post({ body: prepare, extra: { ...page, "sec-fetch-site": "cross-site" } })).status).toBe(403)
    expect(
      (yield* post({ body: prepare, extra: { [pageMemberHeader]: "mem_dana_northline/org_northline" } })).status
    ).toBe(403)
    current = AuthSession.make(Struct.assign(session, { impersonatorName: O.some("Operator") }))
    expect((yield* post({ body: prepare, extra: page })).status).toBe(403)
    current = AuthSession.make(Struct.assign(session, { userId: AuthUserId.make("usr_replacement") }))
    expect((yield* post({ body: prepare, extra: page })).status).toBe(403)
    current = AuthSession.make(Struct.assign(session, { expiresAt: DateTime.makeUnsafe(0) }))
    expect((yield* post({ body: prepare, extra: page })).status).toBe(403)
    current = session
    const first = yield* post({ body: prepare, extra: page }).pipe(Effect.flatMap(verified))
    const { account, scope } = first.claim
    expect(first.claim).toMatchObject({ origin, role: "editor", version: 1, feed: true, sharing: true })
    if (OfflineClaim.guards.Granted(first.claim)) {
      expect(first.claim.deadline).toEqual(DateTime.addDuration(first.claim.checkedAt, "24 hours"))
      expect(first.claim.sessionEnds).toEqual(session.expiresAt)
    }
    const recheck = `{"_tag":"Recheck","account":"${account}","scope":"${scope}"}`
    expect((yield* post({ body: `{"_tag":"Recheck","account":"${account}","scope":"${account}"}` })).status).toBe(403)
    expect(reads).toBe(0)
    expect((yield* post({ body: recheck })).status).toBe(403)
    const row = { id: dana.id, organizationId: dana.organizationId, role: "viewer" }
    stored = O.some({ ...row, userId: session.userId })
    actor = O.some(Member.make(Struct.assign(dana, { role: "viewer" as const })))
    expect((yield* post({ body: prepare, extra: page })).status).toBe(403)
    current = AuthSession.make(
      Struct.assign(session, { expiresAt: DateTime.addDuration(first.claim.checkedAt, "5 minutes") })
    )
    // Recreate the issuer before each role change. The original browser pin must still verify both answers.
    // It no longer serves the inventory feed or lets a draft be shared either, and a grant says so.
    feed = false
    sharing = false
    server = yield* newServer
    // The page's member goes with the recheck, so a session that has become another member's is refused. Breaks when
    // the recheck no longer compares the header with the session.
    const elsewhere = { [pageMemberHeader]: "mem_dana_northline/org_northline" }
    expect((yield* post({ body: recheck, extra: elsewhere })).status).toBe(403)
    const second = yield* post({ body: recheck, extra: page }).pipe(Effect.flatMap(verified))
    expect(second.publicKey).toEqual(first.publicKey)
    expect(second.claim).toMatchObject({
      role: "viewer",
      deadline: current.expiresAt,
      account,
      scope,
      feed: false,
      sharing: false
    })
    actor = O.none()
    expect((yield* post({ body: recheck })).status).toBe(403)
    stored = O.some({ ...row, removedAt: "2026-12-21T10:00:00.000Z", userId: null })
    current = AuthSession.make(Struct.assign(session, { userId: AuthUserId.make("usr_replacement") }))
    expect((yield* post({ body: recheck })).status).toBe(403)
    current = session
    server = yield* newServer
    const removed = yield* post({ body: recheck }).pipe(Effect.flatMap(verified))
    expect(removed.publicKey).toEqual(first.publicKey)
    expect(OfflineClaim.guards.Removed(removed.claim)).toBe(true)
    expect(removed.claim).toMatchObject({ account, scope })
  })
)

it.effect(
  "leaves the auth wildcard in charge on hosted origins or without the test account switch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const site of ["https://inventory.example.org", origin]) {
      const mounted = Layer.merge(SignInRoute, offlineAccessRoute({ origin: site, feed: true, sharing: true })).pipe(
        Layer.provide(MemberDirectoryD1),
        Layer.provide(BetterAuthTest.signedIn(session)),
        Layer.provide(HttpServer.layerServices),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              BETTER_AUTH_URL: site,
              TEST_ACCOUNTS: site === origin ? "false" : "true",
              BETTER_AUTH_SECRET: "local-fictional-test-value-for-the-preview"
            })
          )
        )
      )
      const server = yield* Effect.acquireRelease(
        Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
        (web) => Effect.promise(() => web.dispose())
      )
      const response = yield* Effect.promise(() =>
        server.handler(new Request(site + "/api/auth/offline-import", { method: "POST" }))
      )
      expect(response.status).toBe(404)
    }
  })
)
