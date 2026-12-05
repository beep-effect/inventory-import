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
import * as MutableRef from "effect/MutableRef"
import * as S from "effect/Schema"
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
import { $I } from "../src/internal/identity.ts"

const events = ["opened", "ready"]

class BrowserFixtureFailed extends S.TaggedError<BrowserFixtureFailed, { readonly brand: unique symbol }>(
  $I.id("BrowserFixtureFailed")
)(
  "BrowserFixtureFailed",
  {
    operation: S.String.pipe(S.annotateKey({ description: "The browser operation under test" })),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The original browser error" }))
  },
  { description: "The browser could not perform a step of the streaming fixture" }
) {
  static readonly fromOperationError =
    (operation: string) =>
    (cause: unknown): BrowserFixtureFailed =>
      BrowserFixtureFailed.make({ operation, cause })
}

const browserStep =
  (operation: string) =>
  <Value>(run: () => Promise<Value>): Effect.Effect<Value, BrowserFixtureFailed> =>
    Effect.tryPromise({ try: run, catch: BrowserFixtureFailed.fromOperationError(operation) })

const originFor = Effect.fn("Streaming.originFor")(function* (
  respond: Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
): Effect.fn.Return<string, HttpServerError.ServeError, Scope.Scope> {
  const server = yield* Layer.build(NodeHttpServer.layerTest)
  yield* HttpServer.serveEffect()(respond).pipe(Effect.provideContext(server))
  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
})

layer(NodeServices.layer)("streaming fixture", (it) => {
  it.effect(
    "reads the fixture's ordered events in a cross-origin frame",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | BrowserFixtureFailed | ReadonlyArray<string>,
      FileSystem.FileSystem | Scope.Scope
    > {
      const eventStream = HttpServerResponse.stream(
        Stream.fromIterable(events).pipe(
          Stream.map((word) => `data: ${word}\n\n`),
          Stream.encodeText
        ),
        { contentType: "text/event-stream" }
      )
      const eventPage = HttpServerResponse.html(`<output></output><script>
        const stream = new EventSource("/events")
        stream.onmessage = ({ data }) => {
          document.querySelector("output").append(data + " ")
          if (data === "ready") stream.close()
        }
      </script>`)
      const stream = yield* originFor(
        Effect.map(HttpServerRequest.HttpServerRequest, (request) =>
          request.url === "/events" ? eventStream : eventPage
        )
      )
      const origin = yield* HttpServerResponse.html(`<iframe title="Stream" src="${stream}/"></iframe>`).pipe(
        Effect.succeed,
        originFor
      )
      const fs = yield* FileSystem.FileSystem
      const executablePath = yield* findSystemChrome((path) => fs.exists(path).pipe(Effect.orElseSucceed(() => false)))
      const browser = yield* Effect.acquireRelease(
        browserStep("launch Chromium")(() => chromium.launch({ executablePath })),
        (opened) => Effect.promise(() => opened.close())
      )
      const context = yield* browserStep("open a browser context")(() =>
        browser.newContext({ serviceWorkers: "block" })
      )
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
      const apiReads = MutableRef.make(0)
      const intercept = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void, BrowserFixtureFailed> {
        const request = route.request()
        const body = request.postData()
        const headers = yield* browserStep("read request headers")(() => request.allHeaders())
        const req = GuardRequest.make({
          url: request.url(),
          method: request.method(),
          headers,
          socket: false,
          apiRequestsLastMinute: MutableRef.get(apiReads),
          ...(body === null ? {} : { body })
        })
        if (!Decision.guards.Pass(guard({ target, records, req }))) {
          return yield* browserStep("block a refused request")(() => route.abort("blockedbyclient"))
        }
        if (new URL(req.url).host === target.apiHost) MutableRef.increment(apiReads)
        return yield* browserStep("continue an allowed request")(() => route.continue())
      })
      const services = yield* Effect.context<never>()
      const run = Effect.runPromiseWith(services)
      yield* browserStep("register the request guard")(() => context.route("**/*", (route) => run(intercept(route))))
      const page = yield* browserStep("open a page")(() => context.newPage())
      const session = yield* browserStep("open a DevTools session")(() => context.newCDPSession(page))
      const received = MutableRef.make(A.empty<string>())
      session.on("Network.eventSourceMessageReceived", (event) => {
        MutableRef.update(received, A.append(event.data))
      })
      yield* browserStep("subscribe to network events")(() => session.send("Network.enable"))
      yield* browserStep("load the parent page")(() => page.goto(origin))
      yield* browserStep("read the iframe output")(() =>
        page.frameLocator("iframe").getByText("opened ready", { exact: true }).waitFor()
      )
      expect(MutableRef.get(received)).toEqual(events)
    }, Effect.scoped)
  )
})
