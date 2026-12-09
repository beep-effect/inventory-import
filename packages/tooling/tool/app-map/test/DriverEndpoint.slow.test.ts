/**
 * A second CDP client attaches to the owned browser through its published endpoint, as `playwright-cli attach --cdp`
 * and agent-browser `--cdp` do. The guard is a route on the owned context; the server's log says what got through.
 *
 * What it shows: the client acts in the owned context under the route; a page it opens in a browser context of its own is adopted by the owner's connection and is under
 * the route as well; `Network.loadNetworkResource`, the call DevTools fetches source maps with, reaches the server
 * past the route from either.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Page } from "playwright-core"
import { chromium } from "playwright-core"

import { driverEndpoint } from "../src/OwnedBrowser.task.ts"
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

// The DevTools front end fetches a source map with this call; it is the browser's own fetch, not the page's.
const loadResource = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly url: string
}): Effect.fn.Return<number | undefined> {
  const { page, url } = input
  const cdp = yield* Effect.promise(() => page.context().newCDPSession(page))
  const tree = yield* Effect.promise(() => cdp.send("Page.getFrameTree"))
  const loaded = yield* Effect.promise(() =>
    cdp.send("Network.loadNetworkResource", {
      frameId: tree.frameTree.frame.id,
      url,
      options: { disableCache: true, includeCredentials: true }
    })
  )
  return loaded.resource.httpStatusCode
})

layer(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer))("driver endpoint", (it) => {
  it.effect(
    "lets a second client act under the guard in the owned context and its own, and shows the fetch that passes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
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
          const { context, raw } = yield* fixtureBrowser({ driverEndpoint: true })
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
          const published = yield* driverEndpoint(raw)
          expect(published.cdpUrl.hostname).toBe("127.0.0.1")
          const open = yield* reached(new URL("/json/version", published.cdpUrl).href)
          expect(open).toBe(true)
          const driver = yield* Effect.acquireRelease(
            Effect.promise(() => chromium.connectOverCDP(published.cdpUrl.href)),
            (browser) => Effect.promise(() => browser.close())
          )

          // (a) The owned context, which is the one a CDP driver finds first.
          const [owned] = driver.contexts()
          expect(owned).toBeDefined()
          if (owned === undefined) return published
          const page = yield* Effect.promise(() => owned.newPage())
          const ownedVisit = yield* visit({ page, url: app + "/owned" })
          expect(ownedVisit).toBe("loaded")
          // (c) Network.loadNetworkResource reaches the server and the route never sees it.
          const ownedLoad = yield* loadResource({ page, url: app + "/blocked-owned.js.map" })
          expect(ownedLoad).toBe(200)
          const ownedBlocked = yield* visit({ page, url: app + "/blocked-owned" })
          expect(ownedBlocked).toBe("refused")

          // (b) A browser context of the driver's own. The owner's connection attaches to its page as well and files it
          // under the owned context, so the route sees and refuses it.
          const fresh = yield* Effect.promise(() => driver.newContext())
          const other = yield* Effect.promise(() => fresh.newPage())
          const freshBlocked = yield* visit({ page: other, url: app + "/blocked-fresh" })
          expect(freshBlocked).toBe("refused")
          yield* visit({ page: other, url: app + "/fresh-allowed" })

          // (c) The same from the driver's own context.
          const freshLoad = yield* loadResource({ page: other, url: app + "/blocked-fresh.js.map" })
          expect(freshLoad).toBe(200)
          return published
        })
      )
      expect(routed).toEqual(["/owned", "/blocked-owned", "/blocked-fresh", "/fresh-allowed"])
      // Chrome sometimes asks for /favicon.ico on its own, past the route; that does not depend on a driver.
      expect(A.filter(served, (path) => path !== "/favicon.ico")).toEqual([
        "/owned",
        "/blocked-owned.js.map",
        "/fresh-allowed",
        "/blocked-fresh.js.map"
      ])
      // The port closes with the browser.
      const closed = yield* reached(new URL("/json/version", endpoint.cdpUrl).href)
      expect(closed).toBe(false)
    }),
    { timeout: 30000 }
  )
})
