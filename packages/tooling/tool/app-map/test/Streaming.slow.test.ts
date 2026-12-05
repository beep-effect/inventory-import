/**
 * The two-origin stream fixture exercises the installed browser and records the ordered events of an ordinary read.
 *
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { Route } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"

const events = ["opened", "ready"]

const originFor = Effect.fn("Streaming.originFor")(function* (
  response: Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
): Effect.fn.Return<string, HttpServerError.ServeError, Scope.Scope> {
  const server = yield* Layer.build(NodeHttpServer.layerTest)
  yield* HttpServer.serveEffect()(response).pipe(Effect.provideContext(server))
  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
})

layer(NodeServices.layer)("streaming fixture", (it) => {
  it.effect(
    "reads the fixture's ordered events in a cross-origin frame",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | ReadonlyArray<string>,
      FileSystem.FileSystem | Scope.Scope
    > {
      const eventStream = Stream.fromIterable(events).pipe(
        Stream.map((word) => "data: " + word + "\n\n"),
        Stream.encodeText
      )
      const frame = HttpServerResponse.html(`<output></output><script>
        const stream = new EventSource("/events")
        stream.onmessage = ({ data }) => {
          document.querySelector("output").append(data + " ")
          if (data === "ready") stream.close()
        }
      </script>`)
      const stream = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) =>
            request.url === "/events"
              ? HttpServerResponse.stream(eventStream, { contentType: "text/event-stream" })
              : frame
          )
        )
      )
      const origin = yield* HttpServerResponse.html('<iframe title="Stream" src="' + stream + '/"></iframe>').pipe(
        Effect.succeed,
        originFor
      )
      const fs = yield* FileSystem.FileSystem
      const executablePath = yield* findSystemChrome((path) => fs.exists(path).pipe(Effect.orElseSucceed(() => false)))
      const browser = yield* Effect.acquireRelease(
        Effect.promise(() => chromium.launch({ executablePath })),
        (opened) => Effect.promise(() => opened.close())
      )
      const context = yield* Effect.promise(() => browser.newContext({ serviceWorkers: "block" }))
      const target = Target.make({
        id: "loopback-stream",
        hosts: [new URL(origin).host, new URL(stream).host],
        apiHost: new URL(stream).host,
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw: "unused", lock: "unused", map: "unused" }
      })
      const records = RecordList.make({ target: target.id, entries: [] })
      const routes = yield* Queue.unbounded<Route>()
      let apiReads = 0
      const guardRoute = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void> {
        const request = route.request()
        const body = request.postData()
        const req = GuardRequest.make({
          url: request.url(),
          method: request.method(),
          headers: yield* Effect.promise(() => request.allHeaders()),
          socket: false,
          apiRequestsLastMinute: apiReads,
          ...(body === null ? {} : { body })
        })
        if (!Decision.guards.Pass(guard({ target, records, req })))
          return yield* Effect.promise(() => route.abort("blockedbyclient"))
        if (new URL(req.url).host === target.apiHost) apiReads += 1
        return yield* Effect.promise(() => route.continue())
      })
      yield* Effect.promise(() =>
        context.route("**/*", (route) => {
          Queue.offerUnsafe(routes, route)
        })
      )
      const page = yield* Effect.promise(() => context.newPage())
      const session = yield* Effect.promise(() => context.newCDPSession(page))
      const received: Array<string> = []
      session.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
      yield* Effect.promise(() => session.send("Network.enable"))
      const readFrame = Effect.promise(() => page.goto(origin)).pipe(
        Effect.andThen(() =>
          Effect.promise(() => page.frameLocator("iframe").getByText("opened ready", { exact: true }).waitFor())
        )
      )
      yield* Effect.raceFirst(readFrame, Queue.take(routes).pipe(Effect.flatMap(guardRoute), Effect.forever))
      expect(received).toEqual(events)
    }, Effect.scoped)
  )
})
