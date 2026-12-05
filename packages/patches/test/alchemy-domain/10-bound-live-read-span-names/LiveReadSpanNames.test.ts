/**
 * Without the patch, a rejected live read puts its caller-supplied tag in the server span name.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import * as Domain from "@alchemy.run/domain"
import type * as Model from "@alchemy.run/domain/Model"

class TraceModel extends Domain.Model("TraceModel", { aggregates: [], decisions: [] }) {}

class TraceApi extends Domain.Api("TraceApi", {
  model: TraceModel,
  commands: [],
  views: [],
  streams: [],
  queries: []
}) {}

layer(TraceModel.layer(Layer.empty).pipe(Layer.provide(Domain.InMemory)))("live read tracing", (it) => {
  it.effect(
    "uses a fixed span name for an undeclared live read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | HttpServerError.HttpServerError | HttpBody.HttpBodyError,
      Model.Internals | Scope.Scope
    > {
      const server = yield* TraceApi
      const names: Array<string> = []
      const tracer = Tracer.make({
        span: (options) => {
          names.push(options.name)
          return new Tracer.NativeSpan(options)
        }
      })
      const read = yield* S.encodeEffect(S.fromJsonString(S.Unknown))({
        id: "request",
        tag: "private-live-read-label",
        payload: {}
      })
      const url = new URL("https://test.invalid/model/member")
      url.searchParams.set("read", read)
      const request = HttpServerRequest.fromWeb(new Request(url, { headers: { upgrade: "websocket" } }))
      const response = yield* server.fetch.pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, request),
        Effect.provideService(Tracer.Tracer, tracer)
      )
      expect(response.status).toBe(400)
      expect(names).toEqual(["Domain.read unknown"])
    })
  )
})
