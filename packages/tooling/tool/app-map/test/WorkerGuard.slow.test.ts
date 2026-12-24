/**
 * An ordinary page starts a worker. The recorder must stop the session before it can certify its evidence.
 * @packageDocumentation
 */

import { EventEmitter } from "node:events"
import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import type { TargetAttached } from "../src/BrowserGuard.schema.ts"
import { holdBrowser, nameOfflineContext } from "../src/BrowserGuard.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

// Observe Playwright's own root session. A new CDP session would see only its own attachments.
const rootOf = (browser: object) => {
  const client: unknown = Reflect.get(browser, "_connection")
  assertTrue(P.isObject(client))
  const toImpl: unknown = Reflect.get(client, "toImpl")
  assertTrue(P.isFunction(toImpl))
  const server: unknown = Reflect.apply(toImpl, client, [browser])
  assertTrue(P.isObject(server))
  const connection: unknown = Reflect.get(server, "_connection")
  assertTrue(P.isObject(connection))
  const root: unknown = Reflect.get(connection, "rootSession")
  assertTrue(root instanceof EventEmitter)
  return root
}

// Read the constructor at script entry, before a later guard installation could change what the reply says.
const atEntry = `
  const guarded = (() => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "WebSocket")
    if (descriptor?.configurable !== false || descriptor.writable !== false) return false
    try { new WebSocket(); return false } catch (error) { return error.name === "SecurityError" }
  })();
`

layer(NodeServices.layer)("worker startup", (it) => {
  it.effect(
    "only the guard attaches to shared and service workers on the browser before their scripts run",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
      const browser = yield* Effect.acquireRelease(
        Effect.promise(() => chromium.launch({ executablePath, headless: true })),
        (opened) => Effect.promise(() => opened.close())
      )
      const context = yield* Effect.promise(() => browser.newContext({ offline: true, serviceWorkers: "allow" }))
      nameOfflineContext(context)
      const attached: Array<string> = []
      rootOf(browser).on("Target.attachedToTarget", (event: TargetAttached.Encoded) => {
        attached.push(event.targetInfo.type)
      })
      const origin = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            if (request.url === "/shared.js")
              return HttpServerResponse.text(atEntry + "onconnect = ({ports}) => ports[0].postMessage(guarded)", {
                contentType: "application/javascript"
              })
            if (request.url === "/service.js")
              return HttpServerResponse.text(atEntry + "onmessage = ({ports}) => ports[0].postMessage(guarded)", {
                contentType: "application/javascript"
              })
            return HttpServerResponse.html("<title>Worker startup</title>")
          })
        )
      )
      yield* holdBrowser({
        owner: browser,
        handle: (request) =>
          new URL(request.url).origin === origin ? request.proceed : Effect.fail("Outside fixture"),
        onRefusal: () => undefined
      })
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(origin))
      const guarded = yield* Effect.promise(() =>
        page.evaluate(`(async () => {
        const read = port => new Promise(resolve => { port.onmessage = event => resolve(event.data) })
        const shared = new SharedWorker("/shared.js")
        const first = await read(shared.port)
        await navigator.serviceWorker.register("/service.js")
        const registration = await navigator.serviceWorker.ready
        const channel = new MessageChannel()
        registration.active.postMessage("read", [channel.port2])
        return [first, await read(channel.port1)]
      })()`)
      )
      // Even when the guard wins the race, the old code always gives Playwright a competing resume.
      expect(attached).toContain("page")
      expect(attached).not.toContain("shared_worker")
      expect(attached).not.toContain("service_worker")
      expect(guarded).toEqual([true, true])
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

layer(NodeServices.layer)("unsupported worker capture", (it) => {
  for (const [kind, existing] of [
    ["worker", false],
    ["shared_worker", false],
    ["worker", true]
  ] as const) {
    it.effect(
      "refuses a " + kind + (existing ? " present at startup" : " created during capture") + " and closes the browser",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
      > {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const app = yield* originFor(
          HttpServerRequest.HttpServerRequest.pipe(
            Effect.map((request) => {
              if (request.url === "/count.js")
                return HttpServerResponse.text(
                  kind === "worker" ? "postMessage(1)" : "onconnect = ({ports}) => ports[0].postMessage(1)",
                  { contentType: "application/javascript" }
                )
              return HttpServerResponse.html(
                '<button>Count</button><output></output><script>document.querySelector("button").onclick = () => {window.counter = new ' +
                  (kind === "worker" ? "Worker" : "SharedWorker") +
                  '("/count.js");window.counter.onmessage = () => document.querySelector("output").textContent = "Ready"}</script>'
              )
            })
          )
        )
        const { context, raw } = yield* fixtureBrowser()
        const recording = paths.join(raw, "recording")
        const host = new URL(app).host
        const target = Target.make({
          id: "worker-fixture",
          hosts: [host],
          apiHost: host,
          graphqlPaths: [],
          denyPaths: [],
          rules: [],
          pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
          capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
          components: [],
          secrets: [],
          folders: { raw: recording, lock: paths.join(raw, "lock"), map: paths.join(raw, "map") }
        })
        const services = yield* Effect.context<never>()
        yield* Effect.promise(() =>
          context.route("**/*", (route) => {
            const req = route.request()
            return Effect.runPromiseWith(services)(
              req.method() === "GET" && new URL(req.url()).origin === app
                ? Effect.promise(() => route.continue())
                : Effect.promise(() => route.abort("blockedbyclient"))
            )
          })
        )
        const page = yield* Effect.promise(() => context.newPage())
        yield* Effect.promise(() => page.goto(app))
        if (existing) {
          yield* Effect.promise(() => page.getByRole("button", { name: "Count" }).click())
          yield* Effect.promise(() => page.getByText("Ready", { exact: true }).waitFor({ timeout: 5000 }))
        }
        let started = false
        const occurred = yield* Effect.result(
          recordNetwork({
            context,
            target,
            targetDirectory: homedir(),
            during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
              started = true
              yield* attach(page)
              yield* Effect.promise(() => page.getByRole("button", { name: "Count" }).click())
              return yield* Effect.never
            })
          }).pipe(Effect.timeout("8 seconds"))
        )
        expect(occurred).toEqual(
          Result.fail("The capture session was refused because it cannot record a " + kind + " target.")
        )
        expect(started).toBe(!existing)
        expect(page.isClosed()).toBe(true)
        const runs = yield* fs.readDirectory(recording)
        expect(runs).toHaveLength(1)
        const [run] = runs
        assertTrue(run !== undefined)
        const files = yield* fs.readDirectory(paths.join(recording, run))
        if (existing) expect(files).toEqual([])
        else {
          expect(files).toContain("incomplete.har")
          expect(files).toContain("incomplete.jsonl")
        }
        expect(files).not.toContain("manifest.json")
        expect(files).not.toContain("requests.har")
      }, Effect.scoped),
      { timeout: 15000 }
    )
  }
})
