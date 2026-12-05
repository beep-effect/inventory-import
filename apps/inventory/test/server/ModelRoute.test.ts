/**
 * The forwarding route (host-04) through the app's own `fetch`, its models a recording stand-in: a call (a POST) and a live read (a WebSocket upgrade) from another site are refused
 * `CrossSiteRequest` (403) before they reach the models; the app's own are handed to the
 * member Api of the model their address names (`/api/model/usage/member`, `/api/model/catalog/member`), and to nothing
 * else; an unhosted model or obsolete address reaches nothing. A live read forwards its addressed member
 * so the model can compare the address against its own session verdict. What it does not hold: a 101
 * coming back with its socket (Node's `Response` takes no 101), which the harness test beside the stack test and the
 * browser hold, and the model's own refusal, which `apps/model/test` holds.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"

import { ModelRoute } from "../../src/server/Model.route.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import { TestFetch, jsonOf, testOrigin } from "./support/app.ts"

/** One request that reached the models: the model it was handed to, its path, and the member the route read from its address. */
interface Forwarded {
  readonly model: string
  readonly path: string
  readonly addressedMember: O.Option<string>
}

/** What reached the models, in order. */
const forwarded = MutableRef.make<ReadonlyArray<Forwarded>>([])
const RecordingModels = Layer.sync(Models, () => {
  const usageServer: ModelsShape["usageServer"] = Effect.die(
    Invariant.make({ message: "The route never reaches the server Api." })
  )
  const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
    model,
    request,
    addressedMember
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
    const path = O.match(HttpServerRequest.toURL(request), { onNone: () => "", onSome: (url) => url.pathname })
    MutableRef.update(forwarded, (all) => [...all, { model, path, addressedMember }])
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

const App = TestFetch.layer(ModelRoute.pipe(Layer.provide(RecordingModels)))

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
    const { handle } = yield* TestFetch
    const response = yield* handle(new Request(`${testOrigin}${path}`, { method, headers }))
    return {
      status: response.status,
      body: response.status === 204 ? undefined : yield* jsonOf(response),
      forwarded: MutableRef.get(forwarded)
    }
  })
)

layer(App)("the route a page reaches the models by", (it) => {
  it.effect(
    "refuses a call and a live read from another site and forwards neither",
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
        expect([refused.status, refused.forwarded]).toEqual([403, []])
        const refusal = yield* S.decodeUnknownEffect(CrossSiteRequest)(refused.body)
        expect(refusal).toEqual(CrossSiteRequest.make({}))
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
      expect([call.status, call.forwarded]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member", addressedMember: O.none() }]
      ])
      expect([read.status, read.forwarded]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member/mem_dana", addressedMember: O.some("mem_dana") }]
      ])
      // The server Api has no address here, and a plain GET is no call.
      const server = yield* sent("/api/model/usage/server", { method: "POST", headers: from("Own") })
      const plainGet = yield* sent("/api/model/usage/member", { method: "GET", headers: from("Own") })
      const upgradePost = yield* sent("/api/model/usage/member/mem_dana", {
        method: "POST",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([server.status, server.forwarded]).toEqual([404, []])
      expect([plainGet.status, plainGet.forwarded]).toEqual([405, []])
      expect([upgradePost.status, upgradePost.forwarded]).toEqual([405, []])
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
      expect([call.status, call.forwarded]).toEqual([
        204,
        [{ model: "catalog", path: "/api/model/catalog/member", addressedMember: O.none() }]
      ])
      expect([read.status, read.forwarded]).toEqual([
        204,
        [{ model: "catalog", path: "/api/model/catalog/member/mem_dana", addressedMember: O.some("mem_dana") }]
      ])
      const elsewhere = yield* sent("/api/model/catalog/member", { method: "POST", headers: from("Other") })
      expect([elsewhere.status, elsewhere.forwarded]).toEqual([403, []])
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
        expect([notFound.status, notFound.forwarded]).toEqual([404, []])
      }
      // Judged before the name is read: another site is refused, and not told which models there are.
      const crossSite = yield* sent("/api/model/nobody/member", { method: "POST", headers: from("Other") })
      expect([crossSite.status, crossSite.forwarded]).toEqual([403, []])
    })
  )

  it.effect(
    "forwards the member from query and legacy socket addresses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      for (const [suffix, query] of [
        ["", "?member=mem_marcus"],
        ["/mem_marcus", ""],
        ["/mem_marcus", "?member=mem_marcus"]
      ]) {
        const path = `/api/model/usage/member${suffix}`
        const answer = yield* sent(`${path}${query}`, { method: "GET", headers: { ...from("Own"), ...upgrade } })
        expect([answer.status, answer.forwarded]).toEqual([
          204,
          [{ model: "usage", path, addressedMember: O.some("mem_marcus") }]
        ])
      }
    })
  )

  it.effect(
    "refuses missing, malformed, duplicate and conflicting assertions on socket addresses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      for (const suffix of [
        "",
        "/not.a.member",
        "?member=",
        "?member=not.a.member",
        "?member=mem_marcus&member=mem_marcus",
        "/mem_dana?member=mem_marcus",
        "/not.a.member?member=mem_marcus",
        "/mem_marcus?member=not.a.member"
      ]) {
        const read = yield* sent(`/api/model/usage/member${suffix}`, {
          method: "GET",
          headers: { ...from("Own"), ...upgrade }
        })
        expect([read.status, read.forwarded]).toEqual([404, []])
      }
    })
  )

  it.effect(
    "keeps ordinary RPC calls on the normal session boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      for (const suffix of ["?member=mem_dana", "/mem_dana"]) {
        const call = yield* sent(`/api/model/usage/member${suffix}`, { method: "POST", headers: from("Own") })
        expect(call.status).toBe(204)
        expect(call.forwarded[0]?.addressedMember).toEqual(O.none())
      }
    })
  )
})
