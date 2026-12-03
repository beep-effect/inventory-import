/**
 * The forwarding route (host-04) through the app's own `fetch`, its models a recording stand-in and its session
 * lookup one that counts: a call (a POST) and a live read (a WebSocket upgrade) from another site are refused
 * `CrossSiteRequest` (403) before any session is read and never reach the models; the app's own are handed to the
 * member Api of the model their address names (`/api/model/usage/member`, `/api/model/catalog/member`), and to nothing
 * else; a name the model's
 * Worker does not host, and usage's address before host-14 (`/api/model/member`), are not found and reach nothing; a
 * live read whose address names somebody else than the session goes on with the page's member header naming the
 * address's member, so the model's session refuses it. What it does not hold: a 101
 * coming back with its socket (Node's `Response` takes no 101), which the harness test beside the stack test and the
 * browser hold, and the model's own refusal, which `apps/model/test` holds.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { CrossSiteRequest, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"

import { ModelRoute } from "../../src/server/Model.route.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import { TestFetch, jsonOf, testOrigin } from "./support/app.ts"

const signedIn = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** One request that reached the models: the model it was handed to, its path, and the page's member header set. */
interface Forwarded {
  readonly model: string
  readonly path: string
  readonly pageMember: O.Option<string>
}

/** What reached the models, in order. */
const forwarded = MutableRef.make<ReadonlyArray<Forwarded>>([])
/** How many times the route read a session. */
const lookups = MutableRef.make(0)
/** Whether the session lookup finds somebody (Dana) or nobody. */
const someoneSignedIn = MutableRef.make(true)

const RecordingModels = Layer.sync(Models, () => {
  const usageServer: ModelsShape["usageServer"] = Effect.die(
    Invariant.make({ message: "The route never reaches the server Api." })
  )
  const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
    model,
    request,
    pageMember
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
    const path = O.match(HttpServerRequest.toURL(request), { onNone: () => "", onSome: (url) => url.pathname })
    MutableRef.update(forwarded, (all) => [...all, { model, path, pageMember }])
    return yield* Effect.succeed(HttpServerResponse.empty({ status: 204 }))
  })
  const catalogServer: ModelsShape["catalogServer"] = Effect.die(
    Invariant.make({ message: "The route never reaches the catalog server Api." })
  )
  const catalogMember: ModelsShape["catalogMember"] = Effect.die(
    Invariant.make({ message: "The route never builds a catalog client." })
  )
  return Models.of({ usageServer, catalogServer, catalogMember, member })
})

const CountingSessions = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
    function* (): Effect.fn.Return<SessionVerdict, NotSignedIn> {
      MutableRef.update(lookups, (n) => n + 1)
      if (!MutableRef.get(someoneSignedIn)) return yield* NotSignedIn.make({ reason: "Sign in to continue." })
      const at = yield* DateTime.now
      return SessionVerdict.judged({ member: signedIn, at, sessionEnds: O.none() })
    }
  )
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (): Effect.fn.Return<O.Option<Member>, never> {
      return yield* Effect.succeedSome(signedIn)
    }
  )
  return SessionLookup.of({ verdictOf, memberNow })
})

const App = TestFetch.layer(ModelRoute.pipe(Layer.provide(Layer.merge(RecordingModels, CountingSessions))))

/** A request as a page of `from` sends it: `Sec-Fetch-Site` and `Origin` as a browser sets them. */
const from = (site: "Own" | "Other") =>
  site === "Own"
    ? { "sec-fetch-site": "same-origin", origin: testOrigin }
    : { "sec-fetch-site": "cross-site", origin: "https://elsewhere.example" }

const upgrade = { upgrade: "websocket", connection: "Upgrade" }

interface RouteAnswer {
  readonly status: number
  readonly body: Effect.Success<ReturnType<typeof jsonOf>>
  readonly forwarded: ReadonlyArray<Forwarded>
  readonly lookups: number
}

interface RouteRequest {
  // literal-case: HTTP method names.
  readonly method: "GET" | "POST"
  readonly headers: Record<string, string>
}

const sent: {
  (options: RouteRequest): (path: string) => Effect.Effect<RouteAnswer, never, TestFetch>
  (path: string, options: RouteRequest): Effect.Effect<RouteAnswer, never, TestFetch>
} = dual(
  2,
  Effect.fn("sent")(function* (
    path: string,
    { method, headers }: RouteRequest
  ): Effect.fn.Return<RouteAnswer, never, TestFetch> {
    MutableRef.set(forwarded, [])
    MutableRef.set(lookups, 0)
    const { handle } = yield* TestFetch
    const response = yield* handle(new Request(`${testOrigin}${path}`, { method, headers }))
    return {
      status: response.status,
      body: response.status === 204 ? undefined : yield* jsonOf(response),
      forwarded: MutableRef.get(forwarded),
      lookups: MutableRef.get(lookups)
    }
  })
)

layer(App)("the route a page reaches the models by", (it) => {
  it.effect(
    "refuses a call and a live read from another site, before any session is read, and forwards neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const call = yield* sent("/api/model/usage/member", { method: "POST", headers: from("Other") })
      const read = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: { ...from("Other"), ...upgrade }
      })
      // A browser too old to send Sec-Fetch-Site: its Origin decides.
      const oldBrowser = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: {
          origin: "https://elsewhere.example",
          ...upgrade
        }
      })
      for (const refused of [call, read, oldBrowser]) {
        expect([refused.status, refused.forwarded, refused.lookups]).toEqual([403, [], 0])
        const refusal = yield* S.decodeUnknownEffect(CrossSiteRequest)(refused.body)
        expect(refusal).toEqual(
          CrossSiteRequest.make({
            reason: "This request came from another site, so it was refused. Open the app itself and try again there."
          })
        )
      }
    })
  )

  it.effect(
    "forwards the app's own call and live read to the member Api, and nowhere else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const call = yield* sent("/api/model/usage/member", { method: "POST", headers: from("Own") })
      const read = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([call.status, call.forwarded, call.lookups]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member", pageMember: O.none() }],
        0
      ])
      expect([read.status, read.forwarded, read.lookups]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member/mem_dana", pageMember: O.none() }],
        1
      ])
      // The server Api has no address here, and a plain GET is no call.
      const server = yield* sent("/api/model/usage/server", { method: "POST", headers: from("Own") })
      const plainGet = yield* sent("/api/model/usage/member", { method: "GET", headers: from("Own") })
      expect([server.status, server.forwarded]).toEqual([404, []])
      expect([plainGet.status, plainGet.forwarded]).toEqual([405, []])
    })
  )

  it.effect(
    "forwards the app's own call and live read to the catalog's member Api, refuses another site's, and never its server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const call = yield* sent("/api/model/catalog/member", { method: "POST", headers: from("Own") })
      const read = yield* sent("/api/model/catalog/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([call.status, call.forwarded, call.lookups]).toEqual([
        204,
        [{ model: "catalog", path: "/api/model/catalog/member", pageMember: O.none() }],
        0
      ])
      expect([read.status, read.forwarded, read.lookups]).toEqual([
        204,
        [{ model: "catalog", path: "/api/model/catalog/member/mem_dana", pageMember: O.none() }],
        1
      ])
      const elsewhere = yield* sent("/api/model/catalog/member", { method: "POST", headers: from("Other") })
      expect([elsewhere.status, elsewhere.forwarded, elsewhere.lookups]).toEqual([403, [], 0])
      // `StageImport`, `ConfirmImport` and the other server commands have no address a page reaches.
      const server = yield* sent("/api/model/catalog/server", { method: "POST", headers: from("Own") })
      expect([server.status, server.forwarded]).toEqual([404, []])
    })
  )

  it.effect(
    "answers a model it does not host, and usage's address before host-14, as not found, and forwards neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const unknownCall = yield* sent("/api/model/nobody/member", { method: "POST", headers: from("Own") })
      const unknownRead = yield* sent("/api/model/nobody/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      const oldCall = yield* sent("/api/model/member", { method: "POST", headers: from("Own") })
      const oldRead = yield* sent("/api/model/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      for (const notFound of [unknownCall, unknownRead, oldCall, oldRead]) {
        expect([notFound.status, notFound.forwarded, notFound.lookups]).toEqual([404, [], 0])
      }
      // Judged before the name is read: another site is refused, and not told which models there are.
      const crossSite = yield* sent("/api/model/nobody/member", { method: "POST", headers: from("Other") })
      expect([crossSite.status, crossSite.forwarded]).toEqual([403, []])
    })
  )

  it.effect(
    "sends a live read for somebody else on with their name in the page's header, and one for nobody not at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const elsewhere = yield* sent("/api/model/usage/member/mem_marcus", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([elsewhere.status, elsewhere.forwarded]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member/mem_marcus", pageMember: O.some("mem_marcus") }]
      ])
      const nobody = yield* sent("/api/model/usage/member", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([nobody.status, nobody.forwarded]).toEqual([404, []])
    })
  )

  it.effect(
    "sends a live read with no session on with no page member, and the model refuses it itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      MutableRef.set(someoneSignedIn, false)
      const read = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      }).pipe(Effect.ensuring(Effect.sync(() => MutableRef.set(someoneSignedIn, true))))
      expect([read.status, read.forwarded, read.lookups]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member/mem_dana", pageMember: O.none() }],
        1
      ])
    })
  )

  it.effect(
    "answers a live read whose address names no member as not found, before any session is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const read = yield* sent("/api/model/usage/member/not.a.member", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([read.status, read.forwarded, read.lookups]).toEqual([404, [], 0])
    })
  )
})
