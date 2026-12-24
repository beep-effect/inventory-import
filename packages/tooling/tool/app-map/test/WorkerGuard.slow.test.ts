/**
 * An ordinary page starts a worker. The recorder must stop the session before it can certify its evidence.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Console from "effect/Console"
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
  readonly params?: TargetAttached.Encoded & {
    readonly targetInfo: { readonly openerId?: string }
    readonly requestId?: string
    readonly request?: { readonly url: string }
    readonly errorText?: string
    readonly blockedReason?: string
  }
}

// Match the script on Playwright's popup session. An unrelated blocked request proves nothing.
const popupEvidence = (script: string) => {
  let popup: string | undefined
  let request: string | undefined
  let workerAttached = false
  const failures: Array<string> = []
  const attached = (message: StartupMessage) => {
    const target = message.params?.targetInfo
    if (target?.type === "worker") workerAttached = true
    if (message.sessionId === undefined && target?.openerId !== undefined) popup = message.params?.sessionId
  }
  const failed = (data: StartupMessage["params"]) => {
    if (request !== undefined && data?.requestId === request)
      failures.push(String(data.errorText) + " " + String(data.blockedReason))
  }
  const sent = (data: StartupMessage["params"]) => {
    if (data?.request?.url === script) request = data.requestId
  }
  const network = (message: StartupMessage) => {
    if (popup === undefined || message.sessionId !== popup) return
    const data = message.params
    if (message.method === "Network.requestWillBeSent") sent(data)
    if (message.method === "Network.loadingFailed") failed(data)
  }
  return { attached, network, failures, workerAttached: () => workerAttached }
}

interface Resume {
  readonly type: string
  readonly byGuard: boolean
}

// The guard enables Fetch on its own browser session before any pages open. Match each flattened
// attachment to its parent so a resume on a frame's child cannot pass for the guard's own resume.
const observeStartup = Effect.fnUntraced(function* ({
  browser,
  evidence,
  trace
}: {
  readonly evidence: ReturnType<typeof popupEvidence>
  readonly browser: object
  readonly trace: (entry: string) => void
}): Effect.fn.Return<
  { readonly attached: ReadonlyArray<string>; readonly resumes: ReadonlyArray<Resume> },
  never,
  Scope.Scope
> {
  const connection = connectionOf(browser)
  const log: unknown = Reflect.get(connection, "_protocolLogger")
  assertTrue(P.isFunction(log))
  const attached: Array<string> = []
  const targets: Array<{ readonly id: string; readonly type: string; readonly parent: string | undefined }> = []
  const resumes: Array<Resume> = []
  let guard: string | undefined
  const attachedTo = (message: StartupMessage) => {
    if (message.params === undefined) return
    evidence.attached(message)
    const { sessionId, targetInfo } = message.params
    if (message.sessionId === undefined) attached.push(targetInfo.type)
    const type = targetInfo.type
    const owner = message.sessionId ?? "root"
    targets.push({ id: sessionId, type, parent: message.sessionId })
    trace(
      "attach " + type + " " + sessionId + " via " + owner + " waiting=" + String(message.params.waitingForDebugger)
    )
  }
  const observe = (message: StartupMessage) => {
    if (message.method === "Fetch.enable") {
      guard ??= message.sessionId
      trace("Fetch.enable on " + (message.sessionId ?? "root"))
    }
    if (message.method === "Target.attachedToTarget") attachedTo(message)
  }
  const resumed = (id: string | undefined) => {
    for (const target of targets) {
      if (target.id !== id) continue
      trace("resume " + target.type + " " + target.id)
      if (A.contains(["shared_worker", "service_worker"], target.type))
        resumes.push({ type: target.type, byGuard: guard !== undefined && target.parent === guard })
    }
  }
  yield* Effect.addFinalizer(() => Effect.sync(() => Reflect.set(connection, "_protocolLogger", log)))
  assertTrue(
    Reflect.set(connection, "_protocolLogger", (direction: string, message: StartupMessage) => {
      Reflect.apply(log, connection, [direction, message])
      if (direction === "receive") evidence.network(message)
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

const checkPopup = (input: {
  readonly committed: boolean
  readonly answer: unknown
  readonly evidence: ReturnType<typeof popupEvidence>
  readonly refusals: ReadonlyArray<string>
  readonly diagnostic: (reason: string) => string
}) => {
  const { answer, committed, evidence, refusals, diagnostic } = input
  if (answer === null && !committed) {
    expect(evidence.failures, diagnostic("Unexpected popup script failure")).toEqual([
      "net::ERR_BLOCKED_BY_RESPONSE coep-frame-resource-needs-coep-header"
    ])
    expect(evidence.workerAttached(), diagnostic("A refused script acquired a worker target")).toBe(false)
    expect(refusals, diagnostic("A refused script sent a request")).toEqual([])
    return
  }
  expect(answer, diagnostic("Expected a guarded popup worker reply")).toBe(true)
  expect(evidence.workerAttached()).toBe(true)
  expect(evidence.failures).toEqual([])
  expect(refusals, diagnostic("Expected only the worker probe to be refused")).toEqual(["Denied worker probe"])
}

const startup = Effect.fnUntraced(function* ({
  persistent,
  committed
}: {
  readonly persistent: boolean
  readonly committed: boolean
}): Effect.fn.Return<
  void,
  HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const events: Array<string> = []
  const trace = (entry: string) => {
    events.push(entry)
  }
  const arrivals: Array<string> = []
  const denied = yield* originFor(
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.map((request) => {
        arrivals.push(request.url)
        return HttpServerResponse.text("Unexpected worker request")
      })
    )
  )
  // Check after Chrome closes so even a late arrival fails the trial.
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      expect(arrivals).toEqual([])
    })
  )
  let received = false
  const origin = yield* originFor(
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.map((request) => {
        if (request.url === "/dedicated.js") {
          received = true
          trace("fixture received /dedicated.js")
          return HttpServerResponse.text(
            atEntry +
              `
                postMessage("entered")
                fetch("${denied}/probe", { mode: "no-cors" }).then(
                  () => postMessage(false), () => postMessage(guarded)
                )
              `,
            {
              contentType: "application/javascript"
            }
          )
        }
        if (request.url === "/shared.js")
          return HttpServerResponse.text(atEntry + "onconnect = ({ports}) => ports[0].postMessage(guarded)", {
            contentType: "application/javascript"
          })
        if (request.url === "/service.js")
          return HttpServerResponse.text(atEntry + "onmessage = ({ports}) => ports[0].postMessage(guarded)", {
            contentType: "application/javascript"
          })
        if (request.url === "/popup")
          return HttpServerResponse.html('<script>opener.postMessage("committed", location.origin)</script>')
        return HttpServerResponse.html("<title>Worker startup</title>")
      })
    )
  )
  // Release Chrome before the fixture server that owns its keep-alive connections.
  const context = yield* launchOffline({ executablePath, persistent })
  const browser = context.browser()
  assertTrue(browser !== null)
  const evidence = popupEvidence(origin + "/dedicated.js")
  const { attached, resumes } = yield* observeStartup({ browser, trace, evidence })
  const refusals: Array<string> = []
  const diagnostic = (reason: string) =>
    reason +
    ". Attachments: " +
    A.join(attached, ", ") +
    ". Resumes: " +
    A.join(
      A.map(resumes, (resume) => resume.type),
      ", "
    ) +
    ". Refusals: " +
    A.join(refusals, ", ") +
    ". Fixture received /dedicated.js: " +
    String(received) +
    ". Script failures: " +
    A.join(evidence.failures, ", ") +
    ". Startup: " +
    A.join(events, " -> ")
  const stage = (name: string) =>
    Effect.timeoutOrElse({
      duration: "4 seconds",
      orElse: () => Effect.fail(diagnostic("Worker startup stalled at " + name))
    })
  yield* holdBrowser({
    owner: context,
    handle: (request) => {
      if (request.url === denied + "/probe") return Effect.fail("Denied worker probe")
      if (new URL(request.url).origin !== origin) return Effect.fail("Outside fixture")
      if (request.url !== origin + "/dedicated.js") return request.proceed
      trace("Fetch paused /dedicated.js, sending continueRequest")
      return request.proceed.pipe(
        Effect.tap(() => Effect.sync(() => trace("continueRequest acknowledged"))),
        Effect.tapError(() => Effect.sync(() => trace("continueRequest failed")))
      )
    },
    onRefusal: (entry) => {
      refusals.push(entry.reason)
    }
  }).pipe(stage("browser guard installation"))
  const page = yield* Effect.promise(() => context.newPage()).pipe(stage("page creation"))
  yield* Effect.promise(() => page.goto(origin)).pipe(stage("navigation"))
  // A served document can signal only after commit. The blank case must not yield between open and Worker.
  const popup = yield* Effect.tryPromise({
    try: () =>
      page.evaluate(`(async () => {
        const committed = ${String(committed)}
        const popup = window.open(committed ? "/popup" : "about:blank")
        if (committed) await new Promise(resolve => {
          const ready = event => {
            if (event.source !== popup || event.origin !== location.origin || event.data !== "committed") return
            window.removeEventListener("message", ready)
            resolve()
          }
          window.addEventListener("message", ready)
        })
        const worker = new popup.Worker(new URL("/dedicated.js", location.href).href)
        const answer = await new Promise((resolve,reject) => {
          let entered = false
          worker.onmessage = event => {
            if (event.data === "entered") entered = true
            else if (entered && typeof event.data === "boolean") resolve(event.data)
            else reject(new Error("Unexpected worker message"))
          }
          worker.onerror = event => {
            if (!entered && (event.constructor === popup.Event || event.constructor === Event)) return resolve(null)
            const detail = event instanceof popup.ErrorEvent || event instanceof ErrorEvent
              ? "ErrorEvent " + event.message + " at " + event.filename + ":" + event.lineno + ":" + event.colno
              : "plain Event (script load failed)"
            reject(new Error("Popup worker failed: " + detail))
          }
        })
        worker.terminate()
        popup.close()
        return answer
      })()`),
    catch: (cause) => diagnostic(P.isError(cause) ? cause.message : "Popup evaluation failed")
  }).pipe(stage("popup worker reply"))
  checkPopup({ answer: popup, committed, evidence, refusals, diagnostic })
  if (committed) return
  const outcome = popup === null ? "refused " + A.join(evidence.failures, ", ") : "guarded reply"
  yield* Console.log("Same-turn popup persistent=" + String(persistent) + " " + outcome)
  const shared = yield* Effect.promise(() =>
    page.evaluate(`(async () => {
        const shared = new SharedWorker("/shared.js")
        const answer = await new Promise((resolve,reject) => {
          shared.port.onmessage = event => resolve(event.data)
          shared.onerror = () => reject(new Error("Shared worker failed"))
        })
        shared.port.close()
        return answer
      })()`)
  ).pipe(stage("shared worker reply"))
  yield* Effect.promise(() => page.evaluate('navigator.serviceWorker.register("/service.js").then(() => true)')).pipe(
    stage("service worker registration")
  )
  yield* Effect.promise(() => page.evaluate("navigator.serviceWorker.ready.then(() => true)")).pipe(
    stage("service worker activation")
  )
  const service = yield* Effect.promise(() =>
    page.evaluate(`(async () => {
        const registration = await navigator.serviceWorker.ready
        const channel = new MessageChannel()
        const answer = new Promise(resolve => {channel.port1.onmessage = event => resolve(event.data)})
        registration.active.postMessage("read", [channel.port2])
        const guarded = await answer
        channel.port1.close()
        await registration.unregister()
        return guarded
      })()`)
  ).pipe(stage("service worker reply and unregister"))
  // Even when the guard wins the race, the old code always gives Playwright a competing resume.
  expect(attached).toContain("page")
  expect(attached).not.toContain("shared_worker")
  expect(attached).not.toContain("service_worker")
  expect(resumes).toEqual([
    { type: "shared_worker", byGuard: true },
    { type: "service_worker", byGuard: true }
  ])
  expect([shared, service]).toEqual([true, true])
}, Effect.scoped)

layer(NodeServices.layer, { excludeTestServices: true })("worker startup", (it) => {
  const contexts = [{ persistent: false }, { persistent: true }]
  it.effect.each(contexts)(
    "only the guard resumes shared and service workers and the same-turn popup worker starts guarded or Chrome blocks its script (persistent=$persistent)",
    ({ persistent }) => startup({ persistent, committed: false }),
    // Temporary hosted proof. Remove repeats and live logging before merging.
    { timeout: 15000, repeats: 19 }
  )
  it.effect.each(contexts)(
    "a worker in a committed popup must reply guarded (persistent=$persistent)",
    ({ persistent }) => startup({ persistent, committed: true }),
    // Temporary hosted proof. Remove repeats before merging.
    { timeout: 15000, repeats: 19 }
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
