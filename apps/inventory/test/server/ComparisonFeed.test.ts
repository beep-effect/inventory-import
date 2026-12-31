/**
 * The inventory feed's routes as a browser and the relay meet them, with Electric answered by the test. The rule that
 * would hurt if wrong: nobody reads another organization's costs and vendors, not even by asking while they still may
 * and waiting until they may not.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { vi } from "vitest"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { AuthEmail, AuthOrganizationId, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"
import { D1 } from "@beep/d1/D1"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { OfflineAnswer, OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { offlineScopeHeader } from "@inventory/access-host/OfflineMember"
import { offlineAccessRoute } from "@inventory/access-host/SignIn"
import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ComparisonScope } from "@inventory/catalog-domain/Comparison/values/ComparisonScope.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { feedRoutes, toServe } from "../../src/server/App.layer.ts"
import { ComparisonFeedSettings } from "../../src/server/ComparisonFeed.config.ts"
import { feedPaths } from "../../src/server/ComparisonFeed.data.ts"
import { comparisonFeedRoutes } from "../../src/server/ComparisonFeed.route.ts"

const origin = "http://127.0.0.1:4791"
const generation = ComparisonGenerationId.make("6f0d1f0a-5c0f-4a53-9b0e-0c7a3f6f2b11")
const source = ComparisonSourceId.make("0b8f7c520d8e4b0c8a3e1f2d3c4b5a69")
const secrets = {
  electric: "electric-test-secret",
  relay: "relay-test-secret",
  reader: "postgres://reader.invalid/feed"
}

const settings = ComparisonFeedSettings.decodeJsonOption(
  `{"electric":"http://127.0.0.1:3000","electricSecret":"${secrets.electric}","reader":"${secrets.reader}","relaySecret":"${secrets.relay}"}`
).pipe(O.getOrThrow)

interface Person {
  readonly session: AuthSession
  readonly member: Member
}
const person = (input: {
  readonly user: string
  readonly email: string
  readonly member: string
  readonly organization: string
}): Person => ({
  session: AuthSession.make({
    email: Result.getOrThrow(AuthEmail.decodeResult(input.email)),
    userId: AuthUserId.make(input.user),
    activeOrganizationId: O.some(AuthOrganizationId.make(input.organization)),
    expiresAt: DateTime.makeUnsafe("2099-01-01")
  }),
  member: Member.make({
    id: MemberId.make(input.member),
    name: input.user,
    role: "editor",
    organizationId: OrganizationId.make(input.organization),
    organizationName: input.organization
  })
})
const dana = person({
  user: "usr_dana",
  email: "dana@example-works.test",
  member: "mem_dana",
  organization: "org_prairie"
})
const elena = person({
  user: "usr_elena",
  email: "elena@sample-supply.test",
  member: "mem_elena",
  organization: "org_northline"
})

const unread = { prepare: vi.fn(), batch: vi.fn(), exec: vi.fn(), withSession: vi.fn(), dump: vi.fn() }

/** What Electric sends with every answer, the headers that would let others keep or read it included. */
const electricHeaders = {
  "content-type": "application/json",
  "access-control-allow-origin": "*",
  "cache-control": "public, max-age=604800, s-maxage=3600",
  etag: "one",
  "electric-handle": "h-1",
  "electric-offset": "0_0",
  "electric-schema": "{}"
}
const rows = '[{"headers":{"control":"up-to-date"}}]'
const answered = (status: number) =>
  Effect.sync(() => new Response(status === 204 ? null : rows, { status, headers: electricHeaders }))

const configured = ConfigProvider.layer(
  ConfigProvider.fromUnknown({
    BETTER_AUTH_URL: origin,
    TEST_ACCOUNTS: "true",
    BETTER_AUTH_SECRET: "local-fictional-test-value-for-the-preview"
  })
)

/** A request as the Worker gets it: the address it came to is in its `Host`. */
const requestTo = ({
  at,
  path,
  ...init
}: {
  readonly at: string
  readonly path: string
  readonly method: "GET" | "POST"
  readonly headers?: Record<string, string>
  readonly body?: string
}) => {
  const url = new URL(path, at)
  return new Request(url, { ...init, headers: { host: url.host, ...init.headers } })
}

interface Read {
  readonly path: string
  readonly scope: string
  readonly headers?: Record<string, string>
}
interface Answer {
  readonly status: number
  readonly headers: Headers
  readonly text: string
}

interface Site {
  readonly who: MutableRef.MutableRef<O.Option<AuthSession>>
  readonly actor: MutableRef.MutableRef<O.Option<Member>>
  readonly electric: MutableRef.MutableRef<Effect.Effect<Response>>
  readonly asked: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly serve: (request: Request) => Effect.Effect<Response>
  readonly signIn: (next: Person) => void
  readonly prepare: (next: Person) => Effect.Effect<string, S.SchemaError>
  readonly read: (input: Read) => Effect.Effect<Answer>
}

/** The site with its feed, who is signed in and what Electric says next. */
const openSite = Effect.fnUntraced(function* (): Effect.fn.Return<Site, never, Scope.Scope> {
  const who = MutableRef.make<O.Option<AuthSession>>(O.some(dana.session))
  const actor = MutableRef.make(O.some(dana.member))
  const electric = MutableRef.make<Effect.Effect<Response>>(answered(200))
  const asked = MutableRef.make<ReadonlyArray<string>>([])
  const http = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(
      Effect.fnUntraced(function* (request, url): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        MutableRef.update(asked, A.append(url.href))
        const response = yield* MutableRef.get(electric)
        return HttpClientResponse.fromWeb(request, response)
      })
    )
  )
  const feed = comparisonFeedRoutes({
    settings,
    scopeOf: ({ organizationId }) => Effect.succeedSome(ComparisonScope.make({ organizationId, generation })),
    headOf: (organizationId) =>
      Effect.succeedSome(ScopeHead.make({ organizationId, source, position: LogPosition.make(7) })),
    relay: Effect.succeed(HttpServerResponse.text("relayed"))
  })
  const app = Layer.merge(feed, offlineAccessRoute({ offered: true, feed: true })).pipe(
    Layer.provide(http),
    Layer.provide(BetterAuth.sessionsOnly(() => Effect.sync(() => MutableRef.get(who)))),
    Layer.provide(Layer.mock(MemberDirectory)({ actorFor: () => Effect.sync(() => MutableRef.get(actor)) })),
    Layer.provide(HttpServer.layerServices),
    Layer.provide(configured)
  )
  const { serve } = yield* Effect.acquireRelease(
    Effect.sync(() => toServe(app)),
    (served) => served.dispose
  )
  const signIn = (next: Person) => {
    MutableRef.set(who, O.some(next.session))
    MutableRef.set(actor, O.some(next.member))
  }
  /** Signs the person in and prepares their browser: the handle it may then name. */
  const prepare = Effect.fnUntraced(function* (next: Person): Effect.fn.Return<string, S.SchemaError> {
    signIn(next)
    const response = yield* serve(
      requestTo({
        at: origin,
        path: "/api/auth/offline-import",
        method: "POST",
        headers: { origin, "content-type": "application/json", [pageMemberHeader]: Member.key(next.member) },
        body: '{"_tag":"Prepare"}'
      })
    )
    const body: unknown = yield* Effect.promise(() => response.json())
    const answer = yield* OfflineAnswer.decodeUnknownEffect(body)
    const claim = yield* OfflineClaim.decodeJson(answer.payload)
    return claim.scope
  })
  /** One read as a prepared page sends it, with all of its text. */
  const read = Effect.fnUntraced(function* ({ path, scope, headers }: Read): Effect.fn.Return<Answer> {
    const response = yield* serve(
      requestTo({
        at: origin,
        path,
        method: "GET",
        headers: { "sec-fetch-site": "same-origin", [offlineScopeHeader]: scope, ...headers }
      })
    )
    const text = yield* Effect.promise(() => response.text())
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    return { status: response.status, headers: response.headers, text }
  })
  return { who, actor, electric, asked, serve, signIn, prepare, read }
})

const start = feedPaths.shape + "?offset=-1"

describe("the inventory feed", () => {
  it.effect(
    "lets a browser wait for its first change, before Electric has given it a cursor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { asked, prepare, read } = yield* openSite()
      const scope = yield* prepare(dana)
      const response = yield* read({
        path: feedPaths.shape + "?cursor=&handle=h-1&live=true&offset=0_inf",
        scope
      })
      expect(response.status).toBe(200)
      expect(A.map(MutableRef.get(asked), (url) => new URL(url).searchParams.get("cursor"))).toEqual([""])
    })
  )

  it.effect(
    "asks Electric for the session's own organization and hides what the answer would let others do",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { asked, prepare, read } = yield* openSite()
      const scope = yield* prepare(dana)
      const response = yield* read({
        path: feedPaths.shape + "?offset=0_3&handle=h-1&live=true&cursor=5&expired_handle=h-0&cache-buster=a1",
        scope
      })
      expect([response.status, response.text]).toEqual([200, rows])
      expect(response.headers.get("access-control-allow-origin")).toBeNull()
      expect(response.headers.get("etag")).toBeNull()
      expect(response.headers.get("electric-handle")).toBe("h-1")
      expect(response.headers.get("electric-offset")).toBe("0_0")
      expect(response.headers.get("electric-schema")).toBe("{}")
      expect(A.map(MutableRef.get(asked), (url) => R.fromEntries(new URL(url).searchParams))).toEqual([
        {
          offset: "0_3",
          handle: "h-1",
          live: "true",
          cursor: "5",
          expired_handle: "h-0",
          "cache-buster": "a1",
          table: '"comparisonRow"',
          columns: '"organizationId",generation,kind,item,body',
          replica: "full",
          where: '"organizationId" = $1 AND generation = $2',
          "params[1]": "org_prairie",
          "params[2]": generation,
          secret: secrets.electric
        }
      ])
      const head = yield* read({ path: feedPaths.head, scope })
      expect([head.status, head.text]).toEqual([
        200,
        `{"organizationId":"org_prairie","source":"${source}","position":7}`
      ])
    })
  )

  it.effect(
    "refuses every parameter but the reader's place before it asks Electric",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { asked, prepare, read } = yield* openSite()
      const scope = yield* prepare(dana)
      for (const extra of [
        "table=session",
        "columns=body",
        "where=true",
        "params[1]=org_northline",
        "params%5B1%5D=org_northline",
        "replica=default",
        "secret=guess",
        "log=full",
        "log=changes_only",
        "subset__where=true",
        "subset__limit=1",
        "subset__anything=1",
        "organizationId=org_northline",
        "generation=other",
        "offset=0_0",
        "live=false",
        "handle=a%20b"
      ]) {
        const response = yield* read({ path: `${start}&${extra}`, scope })
        expect([extra, response.status]).toEqual([extra, 422])
      }
      const unplaced = yield* read({ path: feedPaths.shape, scope })
      expect(unplaced.status).toBe(422)
      expect(MutableRef.get(asked)).toEqual([])
    })
  )

  it.effect(
    "answers nobody outside the organization, whoever's handle they send",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { actor, asked, prepare, read, signIn, who } = yield* openSite()
      const foreign = yield* prepare(elena)
      const scope = yield* prepare(dana)
      const expired = AuthSession.make(Struct.assign(dana.session, { expiresAt: DateTime.makeUnsafe(0) }))
      const elsewhere = Member.make(Struct.assign(dana.member, elena.member))
      const nothing = () => undefined
      const cases: ReadonlyArray<{
        readonly why: string
        readonly change: () => void
        readonly sent: Omit<Read, "path">
        readonly status: number
      }> = [
        { why: "another organization's handle", change: nothing, sent: { scope: foreign }, status: 403 },
        { why: "an organization's own name", change: nothing, sent: { scope: "org_prairie" }, status: 403 },
        {
          why: "another site's page",
          change: nothing,
          sent: { scope, headers: { "sec-fetch-site": "cross-site" } },
          status: 403
        },
        { why: "a key", change: nothing, sent: { scope, headers: { authorization: "Bearer other" } }, status: 403 },
        {
          why: "another of their organizations open",
          change: () => MutableRef.set(actor, O.some(elsewhere)),
          sent: { scope },
          status: 403
        },
        {
          why: "removed from it",
          change: () => MutableRef.set(actor, O.none()),
          sent: { scope },
          status: 403
        },
        {
          why: "an expired session",
          change: () => MutableRef.set(who, O.some(expired)),
          sent: { scope },
          status: 401
        },
        { why: "signed out", change: () => MutableRef.set(who, O.none()), sent: { scope }, status: 401 }
      ]
      for (const { why, change, sent, status } of cases) {
        signIn(dana)
        change()
        const shape = yield* read({ path: start, ...sent })
        const head = yield* read({ path: feedPaths.head, ...sent })
        expect([why, shape.status, head.status, shape.text, head.text]).toEqual([why, status, status, "", ""])
      }
      expect(MutableRef.get(asked)).toEqual([])
      signIn(dana)
      const own = yield* read({ path: start, scope })
      expect(own.status).toBe(200)
    })
  )

  // Breaks when the feed asks more of its reader than the check did: a viewer keeps what they prepared, to read. Breaks
  // too when it asks less: an operator acting as them, or a demo workspace, never had an offline browser.
  it.effect(
    "answers a member who may only read, and nobody an offline browser is refused to",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { actor, asked, prepare, read, who } = yield* openSite()
      const scope = yield* prepare(dana)
      const statusNow = read({ path: start, scope }).pipe(Effect.map(({ status }) => status))
      MutableRef.set(actor, O.some(Member.make(Struct.assign(dana.member, { role: "viewer" as const }))))
      const viewer = yield* statusNow
      const asViewer = MutableRef.getAndSet(asked, [])
      const impersonatorName = O.some("Operator")
      MutableRef.set(who, O.some(AuthSession.make(Struct.assign(dana.session, { impersonatorName }))))
      const operator = yield* statusNow
      expect([viewer, operator]).toEqual([200, 403])
      expect([A.length(asViewer), MutableRef.get(asked)]).toEqual([1, []])
    })
  )

  it.effect(
    "throws away an answer whose reader lost access while it waited",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { actor, electric, prepare, read, signIn, who } = yield* openSite()
      const scope = yield* prepare(dana)
      for (const [lose, status] of [
        [() => MutableRef.set(actor, O.none<Member>()), 403],
        [() => MutableRef.set(who, O.none<AuthSession>()), 401],
        [() => signIn(elena), 403],
        [() => undefined, 200]
      ] as const) {
        signIn(dana)
        const reached = yield* Deferred.make<void>()
        const change = yield* Deferred.make<void>()
        MutableRef.set(
          electric,
          Deferred.succeed(reached, undefined).pipe(
            Effect.andThen(Deferred.await(change)),
            Effect.andThen(answered(200))
          )
        )
        const poll = yield* Effect.forkChild(read({ path: `${start}&live=true`, scope }))
        yield* Deferred.await(reached)
        lose()
        yield* Deferred.succeed(change, undefined)
        const response = yield* Fiber.join(poll)
        expect([response.status, response.text]).toEqual([status, status === 200 ? rows : ""])
      }
    })
  )

  it.effect(
    "keeps no copy of any kind of answer and tells no fault's text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { electric, prepare, read } = yield* openSite()
      const scope = yield* prepare(dana)
      for (const [from, to] of [
        [200, [200, rows]],
        [204, [204, ""]],
        [409, [409, rows]],
        [400, [400, "The place could not be continued."]],
        [401, [503, ""]],
        [429, [503, ""]],
        [500, [503, ""]]
      ] as const) {
        MutableRef.set(electric, answered(from))
        const response = yield* read({ path: start, scope })
        expect([from, [response.status, response.text]]).toEqual([from, to])
      }
      MutableRef.set(electric, Effect.die("a fault that names " + secrets.electric))
      const fault = yield* read({ path: start, scope })
      expect([fault.status, fault.text]).toEqual([503, ""])
    })
  )

  it.effect(
    "answers the relay only with the secret, at the loopback address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { serve } = yield* openSite()
      const authorization = "Bearer " + secrets.relay
      const cases: ReadonlyArray<{
        readonly why: string
        readonly at: string
        readonly headers?: Record<string, string>
        readonly status: number
      }> = [
        { why: "the relay", at: origin, headers: { authorization }, status: 200 },
        {
          why: "the relay, named",
          at: origin,
          headers: { authorization, "cf-connecting-ip": "127.0.0.1" },
          status: 200
        },
        { why: "no secret", at: origin, status: 403 },
        { why: "another secret", at: origin, headers: { authorization: "Bearer " + secrets.electric }, status: 403 },
        { why: "not as a bearer", at: origin, headers: { authorization: secrets.relay }, status: 403 },
        {
          why: "another machine",
          at: origin,
          headers: { authorization, "cf-connecting-ip": "192.0.2.7" },
          status: 403
        },
        { why: "another address", at: "http://192.0.2.1:4791", headers: { authorization }, status: 403 }
      ]
      for (const { why, status, ...sent } of cases) {
        const response = yield* serve(requestTo({ path: feedPaths.relay, method: "POST", ...sent }))
        expect([why, response.status]).toEqual([why, status])
      }
    })
  )

  // Breaks when the feed follows the offer of offline work: a browser prepared earlier would then read a stale copy.
  it.effect(
    "is on a built site that has its settings, whether or not the site takes new files offline",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const absent = [404, 404, 404, 404]
      const present = [204, 403, 403, 403]
      for (const { site, production, offline, statuses } of [
        { site: "no offline work", production: true, offline: undefined, statuses: absent },
        { site: "no feed", production: true, offline: { offered: true, feed: O.none() }, statuses: absent },
        {
          site: "a development server",
          production: false,
          offline: { offered: true, feed: O.some(settings) },
          statuses: absent
        },
        { site: "both", production: true, offline: { offered: true, feed: O.some(settings) }, statuses: present },
        {
          site: "the feed alone",
          production: true,
          offline: { offered: false, feed: O.some(settings) },
          statuses: present
        }
      ]) {
        const app = feedRoutes({ production, offline }).pipe(
          Layer.provide(FetchHttpClient.layer),
          Layer.provide(BetterAuthTest.signedOut),
          Layer.provide(Layer.mock(MemberDirectory)({})),
          Layer.provide(D1.layer({ db: unread })),
          Layer.provide(HttpServer.layerServices),
          Layer.provide(configured)
        )
        const { serve } = yield* Effect.acquireRelease(
          Effect.sync(() => toServe(app)),
          (served) => served.dispose
        )
        const answers = yield* Effect.forEach(
          [
            requestTo({ at: origin, path: feedPaths.available, method: "GET" }),
            requestTo({ at: origin, path: start, method: "GET" }),
            requestTo({ at: origin, path: feedPaths.head, method: "GET" }),
            requestTo({ at: origin, path: feedPaths.relay, method: "POST" })
          ],
          (request) => serve(request),
          { concurrency: 1 }
        )
        expect([site, A.map(answers, ({ status }) => status)]).toEqual([site, statuses])
      }
    })
  )
})
