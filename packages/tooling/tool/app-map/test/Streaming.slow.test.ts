/**
 * The two-origin stream fixture exercises the installed browser and records the ordered events of an ordinary read.
 *
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"

const events = ["opened", "ready"]

const originFor = Effect.fn("Streaming.originFor")(function* (
  respond: (url: string) => HttpServerResponse.HttpServerResponse
): Effect.fn.Return<string, HttpServerError.ServeError, Scope.Scope> {
  const server = yield* Layer.build(NodeHttpServer.layerTest)
  const app = HttpServerRequest.HttpServerRequest.pipe(Effect.map((request) => respond(request.url)))
  yield* HttpServer.serveEffect()(app).pipe(Effect.provideContext(server))
  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
})

layer(NodeServices.layer)("streaming fixture", (it) => {
  it.effect(
    "reads the fixture's ordered events in a cross-origin frame",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Error | ReadonlyArray<string>,
      FileSystem.FileSystem | Scope.Scope
    > {
      const stream = yield* originFor((url) => {
        if (url === "/events") {
          const body = Stream.fromIterable(A.map(events, (word) => "data: " + word + "\n\n")).pipe(Stream.encodeText)
          return HttpServerResponse.stream(body, { contentType: "text/event-stream" })
        }
        return HttpServerResponse.html(`<output></output><script>
        const stream = new EventSource("/events")
        stream.onmessage = ({ data }) => {
          document.querySelector("output").append(data + " ")
          if (data === "ready") stream.close()
        }
      </script>`)
      })
      const origin = yield* originFor(() =>
        HttpServerResponse.html('<iframe title="Stream" src="' + stream + '/"></iframe>')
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
      let apiReads = 0
      yield* Effect.promise(() =>
        context.route("**/*", (route) =>
          route
            .request()
            .allHeaders()
            .then((headers) => {
              const request = route.request()
              const body = request.postData()
              const req = GuardRequest.make({
                url: request.url(),
                method: request.method(),
                headers,
                socket: false,
                apiRequestsLastMinute: apiReads,
                ...(body === null ? {} : { body })
              })
              if (!Decision.guards.Pass(guard({ target, records, req }))) return route.abort("blockedbyclient")
              if (new URL(req.url).host === target.apiHost) apiReads += 1
              return route.continue()
            })
        )
      )
      const page = yield* Effect.promise(() => context.newPage())
      const session = yield* Effect.promise(() => context.newCDPSession(page))
      const received: Array<string> = []
      session.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
      yield* Effect.promise(() => session.send("Network.enable"))
      yield* Effect.promise(() => page.goto(origin))
      yield* Effect.promise(() => page.frameLocator("iframe").getByText("opened ready", { exact: true }).waitFor())
      expect(received).toEqual(events)
    }, Effect.scoped)
  )
})
