/**
 * A second CDP client attaches to the owned browser through its published endpoint, as `playwright-cli attach --cdp`
 * and agent-browser `--cdp` do. The browser guard holds the targets. The server logs what got through.
 *
 * Chrome uses its private pipe. Only the relay listens on loopback and an unsupported command stops recording.
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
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
  it.effect(
    "only the owned context runs and Network.loadNetworkResource stops capture",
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
          const { context, raw } = yield* fixtureBrowser({ offline: true })
          const fs = yield* FileSystem.FileSystem
          const paths = yield* Path.Path
          const portFile = yield* fs.exists(paths.join(raw, "profile", "DevToolsActivePort"))
          expect(portFile).toBe(false)
          const targets: Array<string> = []
          yield* holdBrowser({
            owner: context,
            handle: (request) => {
              const url = new URL(request.url)
              routed.push(url.pathname)
              return url.origin === app && !Str.startsWith("/blocked")(url.pathname)
                ? request.proceed
                : Effect.fail("Outside the fixture policy")
            },
            onRefusal: (refusal) => {
              if (refusal.method === "TARGET") targets.push(refusal.reason)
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

          // The browser guard closes a target in an unadmitted context before it can navigate.
          const extra = yield* Effect.promise(() => driver.newContext())
          const rejected = yield* Effect.tryPromise({
            try: () => extra.newPage(),
            catch: () => "closed"
          }).pipe(
            Effect.flatMap((other) =>
              Effect.tryPromise({ try: () => other.goto(app + "/fresh"), catch: () => "closed" })
            ),
            Effect.isFailure
          )
          expect(rejected).toBe(true)
          expect(targets).toContain("A page of a browser context the guard was not given; it was closed before it ran")

          // Get a working page session first. Only the forbidden command should end it.
          const denied = yield* loadResource({ page, url: app + "/blocked.js.map" })
          expect(denied).toBe(true)
          const reason = yield* Effect.flip(refused)
          expect(reason).toContain("Network.loadNetworkResource")
          expect(reason).not.toContain("blocked.js.map")
          return published
        })
      )
      expect(routed).toContain("/owned")
      expect(routed).toContain("/blocked-owned")
      expect(routed).not.toContain("/fresh")
      // Chrome sometimes asks for /favicon.ico on its own, past the route; that does not depend on a driver.
      expect(A.filter(served, (path) => path !== "/favicon.ico")).toEqual(["/owned"])
      // The port closes with the browser.
      const closed = yield* reached(new URL("/json/version", endpoint.cdpUrl).href)
      expect(closed).toBe(false)
    }),
    { timeout: 30000 }
  )

  it.effect(
    "locks a named script before its first line and a new isolated realm before returning its id",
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
            return HttpServerResponse.html("<title>Worlds</title>")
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
      if (owned === undefined) return yield* Effect.fail("Missing recording context")
      const page = yield* Effect.promise(() => owned.newPage())
      const cdp = yield* Effect.promise(() => owned.newCDPSession(page))
      const attempt = `(() => {
        try { new WebSocket(location.origin.replace("http:", "ws:") + "/socket"); return "opened" }
        catch (error) { return error.name }
      })()`
      yield* Effect.promise(() => cdp.send("Page.enable"))
      yield* Effect.promise(() =>
        cdp.send("Page.addScriptToEvaluateOnNewDocument", {
          worldName: "early",
          source:
            "const early = " + attempt + "; document.addEventListener('DOMContentLoaded', () => document.title = early)"
        })
      )
      yield* Effect.promise(() => page.goto(origin))
      const first = yield* Effect.promise(() => page.title())
      expect(first).toBe("SecurityError")
      const tree = yield* Effect.promise(() => cdp.send("Page.getFrameTree"))
      const realm = yield* Effect.promise(() =>
        cdp.send("Page.createIsolatedWorld", { frameId: tree.frameTree.frame.id, worldName: "late" })
      )
      const answer = yield* Effect.promise(() =>
        cdp.send("Runtime.evaluate", {
          contextId: realm.executionContextId,
          expression: attempt,
          returnByValue: true
        })
      ).pipe(Effect.raceFirst(refused))
      expect(answer.result.value).toBe("SecurityError")
      yield* Effect.promise(() => page.goto(origin + "/after"))
      expect(served).not.toContain("/socket")
    }, Effect.scoped),
    { timeout: 30000 }
  )

  it.effect(
    "continues after a cross-site frame and a popup close with evaluations outstanding",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const origin = yield* originFor(Effect.succeed(HttpServerResponse.html("<title>Frames</title>")))
      const other = Str.replace(origin, "127.0.0.1", "localhost")
      const { context } = yield* fixtureBrowser({ offline: true })
      yield* holdBrowser({
        owner: context,
        handle: (request) =>
          A.contains([origin, other], new URL(request.url).origin) ? request.proceed : Effect.fail("Outside fixture"),
        onRefusal: () => undefined
      })
      const { endpoint, refused } = yield* openRelay(context)
      const driver = yield* connect(endpoint)
      const [owned] = driver.contexts()
      if (owned === undefined) return yield* Effect.fail("Missing recording context")
      const page = yield* Effect.promise(() => owned.newPage())
      yield* Effect.promise(() => page.goto(origin))
      yield* Effect.promise(() =>
        page.evaluate(`new Promise(resolve => {
        const frame = document.createElement("iframe")
        frame.onload = () => resolve(true)
        frame.src = "${other}/child"
        document.body.append(frame)
      })`)
      )
      const frame = page.frame({ url: other + "/child" })
      if (frame === null) return yield* Effect.fail("Missing cross-site frame")
      const created = yield* Effect.promise(() => page.waitForEvent("popup")).pipe(
        Effect.forkScoped({ startImmediately: true })
      )
      yield* Effect.promise(() => page.evaluate('window.open("/popup"); void 0'))
      const popup = yield* Fiber.join(created)
      yield* Effect.promise(() => popup.waitForLoadState())
      const pending = "globalThis.inFlight = true; new Promise(() => {})"
      const outstanding = (send: () => Promise<unknown>) =>
        Effect.tryPromise({ try: send, catch: () => "closed" }).pipe(
          Effect.isFailure,
          Effect.forkScoped({ startImmediately: true })
        )
      const child = yield* outstanding(() => frame.evaluate(pending))
      const tab = yield* outstanding(() => popup.evaluate(pending))
      yield* Effect.promise(() => frame.waitForFunction("globalThis.inFlight"))
      yield* Effect.promise(() => popup.waitForFunction("globalThis.inFlight"))
      yield* Effect.promise(() => page.evaluate('document.querySelector("iframe").remove()'))
      yield* Effect.promise(() => popup.close())
      const results = yield* Effect.all([Fiber.join(child), Fiber.join(tab)]).pipe(Effect.raceFirst(refused))
      expect(results).toEqual([true, true])
      const title = yield* Effect.promise(() => page.title()).pipe(Effect.raceFirst(refused))
      expect(title).toBe("Frames")
    }, Effect.scoped),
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
