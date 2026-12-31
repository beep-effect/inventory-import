/**
 * Exercise the signed check beside the Better Auth wildcard, using a session and membership that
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
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { offlineRights } from "../src/internal/offlineScopes.ts"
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
        const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("MemberDirectory.actorFor")(({ userId }) =>
          Effect.succeed(userId === UserId.make(session.userId) ? actor : O.none())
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
    let offered = true
    const mounted = Layer.suspend(() => Layer.merge(SignInRoute, offlineAccessRoute({ offered, feed }))).pipe(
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
    expect(first.claim).toMatchObject({ origin, role: "editor", version: 1, feed: true, noNewFiles: false })
    if (OfflineClaim.guards.Granted(first.claim)) {
      expect(first.claim.deadline).toEqual(DateTime.addDuration(first.claim.checkedAt, "24 hours"))
      expect(first.claim.sessionEnds).toEqual(session.expiresAt)
    }
    const recheck = `{"_tag":"Recheck","account":"${account}","scope":"${scope}"}`
    // Breaks when a handle is looked up before it is compared with the one made from the session and the page's member.
    for (const [said, sent] of [
      ["no member named", { body: recheck }],
      ["a member name that is none", { body: recheck, extra: { [pageMemberHeader]: "mem_dana" } }],
      ["another scope", { body: `{"_tag":"Recheck","account":"${account}","scope":"${account}"}`, extra: page }],
      ["another account", { body: `{"_tag":"Recheck","account":"${scope}","scope":"${scope}"}`, extra: page }]
    ] as const) {
      const refused = yield* post(sent)
      expect([said, refused.status, reads]).toEqual([said, 403, 0])
    }
    expect((yield* post({ body: recheck, extra: page })).status).toBe(403)
    expect(reads).toBe(1)
    const row = { id: dana.id, organizationId: dana.organizationId, role: "viewer" }
    stored = O.some({ ...row, userId: session.userId })
    actor = O.some(Member.make(Struct.assign(dana, { role: "viewer" as const })))
    expect((yield* post({ body: prepare, extra: page })).status).toBe(403)
    current = AuthSession.make(
      Struct.assign(session, { expiresAt: DateTime.addDuration(first.claim.checkedAt, "5 minutes") })
    )
    // Recreate the issuer before each role change. The original browser pin must still verify both answers.
    // It no longer serves the inventory feed or takes new files either, and a grant says so.
    feed = false
    offered = false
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
      noNewFiles: true
    })
    // Breaks when the setting is read by the screen alone: an editor may not prepare a browser while it is off.
    actor = O.some(dana)
    expect((yield* post({ body: prepare, extra: page })).status).toBe(403)
    actor = O.none()
    expect((yield* post({ body: recheck, extra: page })).status).toBe(403)
    stored = O.some({ ...row, removedAt: "2026-12-21T10:00:00.000Z", userId: null })
    current = AuthSession.make(Struct.assign(session, { userId: AuthUserId.make("usr_replacement") }))
    expect((yield* post({ body: recheck, extra: page })).status).toBe(403)
    // Breaks when an operator acting as the person is told that the membership ended.
    current = AuthSession.make(Struct.assign(session, { impersonatorName: O.some("Operator") }))
    expect((yield* post({ body: recheck, extra: page })).status).toBe(403)
    current = session
    server = yield* newServer
    // Breaks when the check goes away with the setting: a removed person's copy would then never be erased.
    const removed = yield* post({ body: recheck, extra: page }).pipe(Effect.flatMap(verified))
    expect(removed.publicKey).toEqual(first.publicKey)
    expect(OfflineClaim.guards.Removed(removed.claim)).toBe(true)
    expect(removed.claim).toMatchObject({ account, scope })
  })
)

const signing = "local-fictional-test-value-for-the-check"

/** What a site answers one member who asks to be prepared. */
const askedBy = Effect.fnUntraced(function* ({
  member,
  site,
  secret
}: {
  readonly member: Member
  readonly site: string
  readonly secret: string
}): Effect.fn.Return<number, never, Scope.Scope> {
  const mounted = Layer.merge(SignInRoute, offlineAccessRoute({ offered: true, feed: true })).pipe(
    Layer.provide(Layer.mock(MemberDirectory)({ actorFor: () => Effect.succeedSome(member) })),
    Layer.provide(BetterAuthTest.signedIn(session)),
    Layer.provide(HttpServer.layerServices),
    Layer.provide(
      ConfigProvider.layer(ConfigProvider.fromUnknown({ BETTER_AUTH_URL: site, BETTER_AUTH_SECRET: secret }))
    )
  )
  const server = yield* Effect.acquireRelease(
    Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
    (web) => Effect.promise(() => web.dispose())
  )
  const response = yield* Effect.promise(() =>
    server.handler(
      new Request(site + "/api/auth/offline-import", {
        method: "POST",
        headers: {
          origin: site,
          host: new URL(site).host,
          "content-type": "application/json",
          [pageMemberHeader]: Member.key(member)
        },
        body: prepare
      })
    )
  )
  return response.status
})

const viewer = Member.make(Struct.assign(dana, { role: "viewer" as const }))
const visitor = Member.make(Struct.assign(dana, { organizationId: OrganizationId.make("org_demo_one") }))

// Breaks when the grant no longer asks for the role, or for the workspace.
it.effect.each([
  { who: "an editor", member: dana, status: 200 },
  { who: "a viewer", member: viewer, status: 403 },
  { who: "an editor of a demo workspace", member: visitor, status: 403 }
])(
  "answers $who who asks to be prepared with $status",
  Effect.fnUntraced(function* ({ member, status }): Effect.fn.Return<void, never, Scope.Scope> {
    const answered = yield* askedBy({ member, site: origin, secret: signing })
    expect(answered).toBe(status)
  })
)

// Breaks when a demo workspace is refused only where a browser is prepared, and one that holds a handle may go on.
it.each([true, false])("gives a member of a demo workspace nothing with the offer at %s", (offered) => {
  const rights = offlineRights({ offered, session: { impersonatorName: O.none() }, member: visitor })
  expect([rights.prepare, rights.goOn]).toEqual([false, false])
})

// Breaks when the check is mounted at an address where a browser stores no page, or without a key to sign with.
it.effect.each([
  { where: "over HTTPS", site: "https://inventory.example.org", secret: signing, status: 200 },
  { where: "on this computer", site: origin, secret: signing, status: 200 },
  { where: "over plain HTTP on another", site: "http://inventory.example.org", secret: signing, status: 404 },
  { where: "on this computer without a sign-in secret", site: origin, secret: "", status: 404 }
])(
  "answers a site reached $where with $status",
  Effect.fnUntraced(function* ({ site, secret, status }): Effect.fn.Return<void, never, Scope.Scope> {
    const answered = yield* askedBy({ member: dana, site, secret })
    expect(answered).toBe(status)
  })
)
