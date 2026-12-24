/**
 * An ordinary page starts a worker. The recorder must stop the session before it can certify its evidence.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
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

import type { BrowserContext } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import type { TargetAttached } from "../src/BrowserGuard.schema.ts"
import { holdBrowser, nameOfflineContext } from "../src/BrowserGuard.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import { nameLaunchedOffline } from "../src/OwnedBrowser.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

// Observe Playwright's own root session. A new CDP session would see only its own attachments.
const connectionOf = (browser: object) => {
  const client: unknown = Reflect.get(browser, "_connection")
  assertTrue(P.isObject(client))
  const toImpl: unknown = Reflect.get(client, "toImpl")
  assertTrue(P.isFunction(toImpl))
  const server: unknown = Reflect.apply(toImpl, client, [browser])
  assertTrue(P.isObject(server))
  const connection: unknown = Reflect.get(server, "_connection")
  assertTrue(P.isObject(connection))
  return connection
}

interface StartupMessage {
  readonly method?: string
  readonly sessionId?: string
  readonly params?: TargetAttached.Encoded
}

interface Resume {
  readonly type: string
  readonly byGuard: boolean
}

// The guard enables Fetch on its own browser session before any pages open. Match each flattened
// attachment to its parent so a resume on a frame's child cannot pass for the guard's own resume.
const observeStartup = Effect.fnUntraced(function* (
  browser: object
): Effect.fn.Return<
  { readonly attached: ReadonlyArray<string>; readonly resumes: ReadonlyArray<Resume> },
  never,
  Scope.Scope
> {
  const connection = connectionOf(browser)
  const log: unknown = Reflect.get(connection, "_protocolLogger")
  assertTrue(P.isFunction(log))
  const attached: Array<string> = []
  const workers: Array<{ readonly id: string; readonly type: string; readonly parent: string | undefined }> = []
  const resumes: Array<Resume> = []
  let guard: string | undefined
  const observe = (message: StartupMessage) => {
    if (message.method === "Fetch.enable") guard ??= message.sessionId
    if (message.method === "Target.attachedToTarget" && message.params !== undefined) {
      const { sessionId, targetInfo } = message.params
      if (message.sessionId === undefined) attached.push(targetInfo.type)
      if (A.contains(["shared_worker", "service_worker"], targetInfo.type)) {
        workers.push({ id: sessionId, type: targetInfo.type, parent: message.sessionId })
      }
    }
  }
  const resumed = (id: string | undefined) => {
    for (const worker of workers) {
      if (worker.id === id) resumes.push({ type: worker.type, byGuard: guard !== undefined && worker.parent === guard })
    }
  }
  yield* Effect.addFinalizer(() => Effect.sync(() => Reflect.set(connection, "_protocolLogger", log)))
  assertTrue(
    Reflect.set(connection, "_protocolLogger", (direction: string, message: StartupMessage) => {
      Reflect.apply(log, connection, [direction, message])
      if (direction === "send" && message.method === "Runtime.runIfWaitingForDebugger") resumed(message.sessionId)
      else observe(message)
    })
  )
  return { attached, resumes }
})

const launchOffline = Effect.fnUntraced(function* ({
  executablePath,
  persistent
}: {
  readonly executablePath: string
  readonly persistent: boolean
}): Effect.fn.Return<BrowserContext, string, Scope.Scope> {
  const options = { offline: true, serviceWorkers: "allow" } as const
  if (persistent) {
    const context = yield* Effect.acquireRelease(
      Effect.promise(() => chromium.launchPersistentContext("", { executablePath, headless: true, ...options })),
      (opened) => Effect.promise(() => opened.close())
    )
    yield* nameLaunchedOffline(context)
    return context
  }
  const browser = yield* Effect.acquireRelease(
    Effect.promise(() => chromium.launch({ executablePath, headless: true })),
    (opened) => Effect.promise(() => opened.close())
  )
  const context = yield* Effect.promise(() => browser.newContext(options))
  nameOfflineContext(context)
  return context
})

// Read the constructor at script entry, before a later guard installation could change what the reply says.
const atEntry = `
  const guarded = (() => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "WebSocket")
    if (descriptor?.configurable !== false || descriptor.writable !== false) return false
    try { new WebSocket(); return false } catch (error) { return error.name === "SecurityError" }
  })();
`

layer(NodeServices.layer)("worker startup", (it) => {
  it.effect.each([{ persistent: false }, { persistent: true }])(
    "only the guard resumes shared and service workers and the popup worker starts guarded (persistent=$persistent)",
    Effect.fnUntraced(function* ({
      persistent
    }): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
      const context = yield* launchOffline({ executablePath, persistent })
      const browser = context.browser()
      assertTrue(browser !== null)
      const { attached, resumes } = yield* observeStartup(browser)
      const origin = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            if (request.url === "/dedicated.js")
              return HttpServerResponse.text(atEntry + "postMessage(guarded)", {
                contentType: "application/javascript"
              })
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
        owner: context,
        handle: (request) =>
          new URL(request.url).origin === origin ? request.proceed : Effect.fail("Outside fixture"),
        onRefusal: () => undefined
      })
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(origin))
      const guarded = yield* Effect.promise(() =>
        page.evaluate(`(async () => {
        const read = port => new Promise(resolve => { port.onmessage = event => resolve(event.data) })
        const script = new URL("/dedicated.js", location.href).href
        const popup = window.open("about:blank")
        const dedicated = new popup.Worker(script)
        const fromPopup = await read(dedicated)
        popup.close()
        const shared = new SharedWorker("/shared.js")
        const first = await read(shared.port)
        await navigator.serviceWorker.register("/service.js")
        const registration = await navigator.serviceWorker.ready
        const channel = new MessageChannel()
        registration.active.postMessage("read", [channel.port2])
        return [fromPopup, first, await read(channel.port1)]
      })()`)
      )
      // Even when the guard wins the race, the old code always gives Playwright a competing resume.
      expect(attached).toContain("page")
      expect(attached).not.toContain("shared_worker")
      expect(attached).not.toContain("service_worker")
      expect(resumes).toEqual([
        { type: "shared_worker", byGuard: true },
        { type: "service_worker", byGuard: true }
      ])
      expect(guarded).toEqual([true, true, true])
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
