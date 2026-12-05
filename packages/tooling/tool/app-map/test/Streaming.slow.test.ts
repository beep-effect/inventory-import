/**
 * The two-origin stream fixture exercises the installed browser and records the ordered events of an ordinary read.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Route } from "playwright-core"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const events = ["opened", "ready"]

layer(NodeServices.layer)("streaming fixture", (it) => {
  for (const site of ["same-site", "cross-site"])
    it.effect(
      "reads the ordered events in a " + site + " frame",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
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
        const frameOrigin = yield* originFor(
          HttpServerRequest.HttpServerRequest.pipe(
            Effect.map((request) =>
              request.url === "/events"
                ? HttpServerResponse.stream(eventStream, { contentType: "text/event-stream" })
                : frame
            )
          )
        )
        const frameUrl = new URL(frameOrigin)
        if (site === "cross-site") frameUrl.hostname = "localhost"
        const stream = frameUrl.origin
        const origin = yield* HttpServerResponse.html('<iframe title="Stream" src="' + stream + '/"></iframe>').pipe(
          Effect.succeed,
          originFor
        )
        const { context } = yield* fixtureBrowser()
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
        const services = yield* Effect.context<never>()
        const run = Effect.runPromiseWith(services)
        const received: Array<string> = []
        const pace = yield* makeSessionPace(target)
        const guardRoute = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void> {
          const request = route.request()
          const body = request.postData()
          const headers = yield* Effect.promise(() => request.allHeaders())
          const decision = yield* pace.request(request.url(), (count) =>
            guard({
              target,
              records,
              req: GuardRequest.make({
                url: request.url(),
                method: request.method(),
                headers,
                socket: false,
                apiRequestsLastMinute: count,
                ...(body === null ? {} : { body })
              })
            })
          )
          if (!Decision.guards.Pass(decision)) return yield* Effect.promise(() => route.abort("blockedbyclient"))
          if (site === "cross-site" && request.resourceType() === "eventsource") {
            const reader = yield* Effect.promise(() => context.newCDPSession(request.frame()))
            reader.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
            yield* Effect.promise(() => reader.send("Network.enable"))
          }
          return yield* Effect.promise(() => route.continue())
        })
        yield* Effect.promise(() => context.route("**/*", (route) => run(guardRoute(route))))
        const page = yield* Effect.promise(() => context.newPage())
        if (site === "same-site") {
          const reader = yield* Effect.promise(() => context.newCDPSession(page))
          reader.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
          yield* Effect.promise(() => reader.send("Network.enable"))
        }
        yield* pace.action(Effect.promise(() => page.goto(origin)))
        yield* Effect.promise(() => page.frameLocator("iframe").getByText("opened ready", { exact: true }).waitFor())
        expect(received).toEqual(events)
      }, Effect.scoped)
    )
})
