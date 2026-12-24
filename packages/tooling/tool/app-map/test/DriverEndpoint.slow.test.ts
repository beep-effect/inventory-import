/**
 * A second CDP client attaches to the owned browser through its published endpoint, as `playwright-cli attach --cdp`
 * and agent-browser `--cdp` do. The guard is a route on the owned context; the server's log says what got through.
 *
 * Chrome uses its private pipe. Only the relay listens on loopback and an unsupported command stops recording.
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext, Page } from "playwright-core"
import { chromium } from "playwright-core"

import { holdBrowser } from "../src/BrowserGuard.task.ts"
import type { DriverEndpoint } from "../src/DriverEndpoint.schema.ts"
import { DriverRelayLive } from "../src/DriverRelay.layer.ts"
import { DriverRelay } from "../src/DriverRelay.service.ts"
import { routeRequests } from "../src/internal/routes.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const reached = (url: string) =>
  HttpClient.get(url).pipe(
    Effect.map((response) => response.status === 200),
    Effect.orElseSucceed(() => false)
  )

const visit = (input: { readonly page: Page; readonly url: string }) =>
  Effect.tryPromise({ try: () => input.page.goto(input.url), catch: () => "refused" }).pipe(
    Effect.as("loaded"),
    Effect.orElseSucceed(() => "refused")
  )

const openRelay = Effect.fnUntraced(function* (
  context: BrowserContext
): Effect.fn.Return<
  { readonly endpoint: DriverEndpoint; readonly refused: Effect.Effect<never, string> },
  HttpServerError.ServeError | string,
  Scope.Scope
> {
  const services = yield* Layer.build(DriverRelayLive.pipe(Layer.provide(NodeHttpServer.layerTest)))
  return yield* DriverRelay.use((relay) => relay.open(context)).pipe(Effect.provideContext(services))
})

const connect = (endpoint: DriverEndpoint) =>
  Effect.acquireRelease(
    Effect.promise(() => chromium.connectOverCDP(endpoint.cdpUrl.href)),
    (driver) => Effect.promise(() => driver.close())
  )

// The DevTools front end fetches a source map with this call; it is the browser's own fetch, not the page's.
const loadResource = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly url: string
}): Effect.fn.Return<boolean> {
  const { page, url } = input
  const cdp = yield* Effect.promise(() => page.context().newCDPSession(page))
  const tree = yield* Effect.promise(() => cdp.send("Page.getFrameTree"))
  return yield* Effect.tryPromise({
    try: () =>
      cdp.send("Network.loadNetworkResource", {
        frameId: tree.frameTree.frame.id,
        url,
        options: { disableCache: true, includeCredentials: true }
      }),
    catch: () => "refused"
  }).pipe(Effect.isFailure)
})

layer(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer))("driver endpoint", (it) => {
  it.effect.each([{ fresh: false }, { fresh: true }])(
    "permits routed visits but stops on Network.loadNetworkResource (fresh context=$fresh)",
    Effect.fnUntraced(function* ({
      fresh
    }): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner | HttpClient.HttpClient
    > {
      const served: Array<string> = []
      const app = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            served.push(request.url)
            return HttpServerResponse.html("<h1>Owned</h1>")
          })
        )
      )
      const routed: Array<string> = []
      const endpoint = yield* Effect.scoped(
        Effect.gen(function* () {
          const { context, raw } = yield* fixtureBrowser()
          const fs = yield* FileSystem.FileSystem
          const paths = yield* Path.Path
          const portFile = yield* fs.exists(paths.join(raw, "profile", "DevToolsActivePort"))
          expect(portFile).toBe(false)
          yield* routeRequests({
            context,
            failure: "Could not install the test route",
            handle: (route) => {
              const url = new URL(route.request().url())
              routed.push(url.pathname)
              const settle = Str.startsWith("/blocked")(url.pathname)
                ? Effect.tryPromise({ try: () => route.abort("blockedbyclient"), catch: () => "settled" })
                : Effect.tryPromise({ try: () => route.continue(), catch: () => "settled" })
              return settle.pipe(Effect.ignore)
            }
          })
          const { endpoint: published, refused } = yield* openRelay(context)
          expect(published.cdpUrl.hostname).toBe("127.0.0.1")
          expect(published.webSocketUrl.host).toBe(published.cdpUrl.host)
          const discovery = yield* reached(new URL("/json/version", published.cdpUrl).href)
          expect(discovery).toBe(true)
          const listed = yield* reached(new URL("/json/list", published.cdpUrl).href)
          expect(listed).toBe(false)
          const driver = yield* connect(published)
          // (a) The owned context, which is the one a CDP driver finds first.
          const [owned] = driver.contexts()
          expect(owned).toBeDefined()
          if (owned === undefined) return yield* Effect.fail("The driver found no recording context")
          const page = yield* Effect.promise(() => owned.newPage())
          const ownedVisit = yield* visit({ page, url: app + "/owned" })
          expect(ownedVisit).toBe("loaded")
          const ownedBlocked = yield* visit({ page, url: app + "/blocked-owned" })
          expect(ownedBlocked).toBe("refused")

          // (b) A browser context of the driver's own. The owner's connection attaches to its page as well and files it
          // under the owned context, so the route sees and refuses it.
          const extra = yield* Effect.promise(() => driver.newContext())
          const other = yield* Effect.promise(() => extra.newPage())
          const freshBlocked = yield* visit({ page: other, url: app + "/blocked-fresh" })
          expect(freshBlocked).toBe("refused")
          yield* visit({ page: other, url: app + "/fresh-allowed" })

          // Get a working page session first. Only the forbidden command should end it.
          const denied = yield* loadResource({ page: fresh ? other : page, url: app + "/blocked.js.map" })
          expect(denied).toBe(true)
          const reason = yield* Effect.flip(refused)
          expect(reason).toContain("capture stopped")
          return published
        })
      )
      expect(routed).toEqual(["/owned", "/blocked-owned", "/blocked-fresh", "/fresh-allowed"])
      // Chrome sometimes asks for /favicon.ico on its own, past the route; that does not depend on a driver.
      expect(A.filter(served, (path) => path !== "/favicon.ico")).toEqual(["/owned", "/fresh-allowed"])
      // The port closes with the browser.
      const closed = yield* reached(new URL("/json/version", endpoint.cdpUrl).href)
      expect(closed).toBe(false)
    }),
    { timeout: 30000 }
  )

  it.effect(
    "a second client can open a page but cannot resume a shared worker ahead of the socket guard",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const served: Array<string> = []
      const origin = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            served.push(request.url)
            if (request.url !== "/worker.js") return HttpServerResponse.html("<title>Guard</title>")
            return HttpServerResponse.text(
              `
            const locked = Object.getOwnPropertyDescriptor(globalThis, "WebSocket")?.configurable === false
            let outcome = "opened"
            try { new WebSocket(location.origin.replace("http:", "ws:") + "/socket") }
            catch (error) { outcome = error.name }
            onconnect = ({ports}) => ports[0].postMessage([locked, outcome])
          `,
              { contentType: "application/javascript" }
            )
          })
        )
      )
      const { context } = yield* fixtureBrowser({ offline: true })
      yield* holdBrowser({
        owner: context,
        handle: (request) =>
          new URL(request.url).origin === origin ? request.proceed : Effect.fail("Outside fixture"),
        onRefusal: () => undefined
      })
      const { endpoint, refused } = yield* openRelay(context)
      const driver = yield* connect(endpoint)
      const [owned] = driver.contexts()
      if (owned === undefined) return yield* Effect.fail("The driver found no recording context")
      const page = yield* Effect.promise(() => owned.newPage())
      yield* Effect.promise(() => page.goto(origin))
      const result = yield* Effect.promise(() =>
        page.evaluate(`new Promise(resolve => {
        const worker = new SharedWorker("/worker.js")
        worker.port.onmessage = event => resolve(event.data)
      })`)
      ).pipe(Effect.raceFirst(refused))
      expect(result).toEqual([true, "SecurityError"])
      expect(served).not.toContain("/socket")
    }, Effect.scoped),
    { timeout: 30000 }
  )
})
