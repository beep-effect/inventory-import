/**
 * An ordinary page starts a worker. The recorder must stop the session before it can certify its evidence.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeHttpServerRequest from "@effect/platform-node/NodeHttpServerRequest"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext, Page } from "playwright-core"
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

// Draft experiment only. Keep all sessions, including events without a matching request or a URL.
type Trace = (entry: string) => void

interface Measurement {
  readonly guarded: boolean
  readonly trace: Trace
}

interface ProtocolEvent {
  readonly method?: string
  readonly sessionId?: string
  readonly params?: {
    readonly url?: string
    readonly requestId?: string
    readonly request?: { readonly url: string }
    readonly response?: { readonly url: string; readonly status: number }
    readonly frame?: { readonly url: string; readonly id: string; readonly loaderId: string }
    readonly args?: ReadonlyArray<{ readonly value?: unknown }>
    readonly name?: string
    readonly frameId?: string
    readonly loaderId?: string
    readonly errorText?: string
    readonly blockedReason?: string
    readonly canceled?: boolean
    readonly statusCode?: number
    readonly networkId?: string
    readonly timestamp?: number
  }
}

type Details = NonNullable<ProtocolEvent["params"]>

const networkUrl = (data: Details) => data.request?.url ?? data.response?.url
const urlOf = (data: Details) => networkUrl(data) ?? data.frame?.url ?? data.url ?? ""
const identifiers = (data: Details) =>
  "request=" +
  String(data.requestId) +
  " frame=" +
  String(data.frameId ?? data.frame?.id) +
  " loader=" +
  String(data.loaderId ?? data.frame?.loaderId)

const eventDetail = (data: Details) => {
  const fields: Array<string> = []
  if (data.errorText !== undefined)
    fields.push(
      "error=" + data.errorText + " canceled=" + String(data.canceled) + " blocked=" + String(data.blockedReason)
    )
  if (data.name !== undefined) fields.push(data.name)
  const status = data.response?.status ?? data.statusCode
  if (status !== undefined) fields.push("status=" + String(status))
  if (data.networkId !== undefined) fields.push("network=" + data.networkId)
  return A.join(fields, " ")
}

const relevant = (method: string) =>
  Str.startsWith(method, "Network.") ||
  A.contains(
    [
      "Page.windowOpen",
      "Page.frameNavigated",
      "Page.lifecycleEvent",
      "Page.loadEventFired",
      "Page.frameStoppedLoading",
      "Page.frameDetached",
      "Fetch.requestPaused"
    ],
    method
  )

const observeTraffic = (input: {
  readonly trace: Trace
  readonly script: string
  readonly terminal: Deferred.Deferred<void>
}) => {
  const ids: Array<string> = []
  const ended: Array<string> = []
  const match = (event: { readonly method: string; readonly data: Details }) => {
    const { method, data } = event
    const id = data.requestId
    if (id === undefined || !Str.startsWith(method, "Network.")) return
    if (urlOf(data) === input.script) ids.push(id)
    if (A.contains(["Network.loadingFailed", "Network.loadingFinished"], method)) ended.push(id)
    if (A.contains(ids, id) && A.contains(ended, id)) Deferred.doneUnsafe(input.terminal, Effect.void)
  }
  const marker = (data: Details) => {
    const value = data.args?.[0]?.value
    if (P.isString(value) && Str.startsWith(value, "trial:")) input.trace(value)
  }
  return (event: ProtocolEvent) => {
    const { method, params: data, sessionId } = event
    if (method === undefined || data === undefined) return
    if (method === "Runtime.consoleAPICalled") marker(data)
    if (!relevant(method)) return
    input.trace(
      method +
        " session=" +
        String(sessionId) +
        " " +
        identifiers(data) +
        " " +
        urlOf(data) +
        " " +
        eventDetail(data) +
        " timestamp=" +
        String(data.timestamp)
    )
    match({ method, data })
  }
}

const servedPopup = `(async () => {
  console.debug("trial: window.open")
  const popup = window.open("/popup")
  if (!popup) throw new Error("Popup did not open")
  await new Promise(resolve => {
    const ready = event => {
      console.debug("trial: opener received " + event.data + " matchingSource=" + (event.source === popup) + " matchingOrigin=" + (event.origin === location.origin))
      if (event.source !== popup || event.origin !== location.origin || event.data !== "committed") return
      window.removeEventListener("message", ready)
      resolve()
    }
    window.addEventListener("message", ready)
    console.debug("trial: opener listening")
  })
  console.debug("trial: creating worker")
  const worker = new popup.Worker(new URL("/dedicated.js", location.href).href)
  return await new Promise(resolve => {
    let entered = false
    worker.onmessage = event => {
      console.debug("trial: worker message " + event.data)
      if (event.data === "entered") entered = true
      else if (entered && typeof event.data === "boolean") resolve(event.data)
      else resolve("unexpected worker message")
    }
    worker.onerror = event => {
      const detail = event instanceof popup.ErrorEvent || event instanceof ErrorEvent
        ? "ErrorEvent " + event.message + " at " + event.filename + ":" + event.lineno + ":" + event.colno
        : "plain Event"
      resolve("worker error " + detail + " entered=" + entered)
    }
  })
})()`

const servedPage = `<script>
  console.debug("trial: popup committed and posting readiness")
  opener.postMessage("committed", location.origin)
  console.debug("trial: popup posted readiness")
  addEventListener("load", () => console.debug("trial: popup loaded"))
</script>`

const measureReply = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly measurement: Measurement
  readonly terminal: Deferred.Deferred<void>
  readonly arrivals: ReadonlyArray<string>
  readonly refusals: ReadonlyArray<string>
}): Effect.fn.Return<void> {
  const { guarded, trace } = input.measurement
  const answer = yield* Effect.promise(() => input.page.evaluate(servedPopup)).pipe(
    Effect.timeout("4 seconds"),
    Effect.matchCause({ onFailure: (cause) => Cause.pretty(cause), onSuccess: (value) => value })
  )
  trace("opener result=" + String(answer))
  // Leave the popup open while late events reach the protocol logger. A missing event is evidence too.
  yield* Deferred.await(input.terminal).pipe(
    Effect.timeoutOrElse({
      duration: answer === guarded ? "200 millis" : "1 second",
      orElse: () => Effect.sync(() => trace("no matched terminal script event within bound"))
    })
  )
  trace("probe arrivals=" + A.join(input.arrivals, ",") + " refusals=" + A.join(input.refusals, ","))
  expect(answer).toBe(guarded)
  expect(input.refusals).toEqual(guarded ? ["Denied worker probe"] : [])
  expect(input.arrivals).toEqual(guarded ? [] : ["/probe"])
})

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
  const isPopup = (message: StartupMessage) =>
    message.sessionId === undefined && message.params?.targetInfo.openerId !== undefined
  const attached = (message: StartupMessage) => {
    if (message.params === undefined) return
    if (message.params.targetInfo.type === "worker") workerAttached = true
    if (isPopup(message)) popup = message.params.sessionId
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
  traffic,
  evidence,
  trace
}: {
  readonly evidence: ReturnType<typeof popupEvidence>
  readonly traffic: (event: ProtocolEvent) => void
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
      if (direction === "receive") {
        traffic(message)
        evidence.network(message)
      }
      if (direction === "send" && message.method === "Runtime.runIfWaitingForDebugger") resumed(message.sessionId)
      else observe(message)
    })
  )
  return { attached, resumes }
})

const launchOffline = Effect.fnUntraced(function* ({
  executablePath,
  guarded,
  persistent
}: {
  readonly guarded: boolean
  readonly executablePath: string
  readonly persistent: boolean
}): Effect.fn.Return<BrowserContext, string, Scope.Scope> {
  const options = { offline: true, serviceWorkers: "allow" } as const
  if (persistent) {
    const context = yield* Effect.acquireRelease(
      Effect.promise(() => chromium.launchPersistentContext("", { executablePath, headless: true, ...options })),
      (opened) => Effect.promise(() => opened.close())
    )
    if (guarded) yield* nameLaunchedOffline(context)
    return context
  }
  const browser = yield* Effect.acquireRelease(
    Effect.promise(() => chromium.launch({ executablePath, headless: true })),
    (opened) => Effect.promise(() => opened.close())
  )
  const context = yield* Effect.promise(() => browser.newContext(options))
  if (guarded) nameOfflineContext(context)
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
  readonly answer: unknown
  readonly evidence: ReturnType<typeof popupEvidence>
  readonly refusals: ReadonlyArray<string>
  readonly diagnostic: (reason: string) => string
}) => {
  const { answer, evidence, refusals, diagnostic } = input
  if (answer === null) {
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
  measurement
}: {
  readonly measurement?: Measurement
  readonly persistent: boolean
}): Effect.fn.Return<
  void,
  HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const guarded = measurement?.guarded ?? true
  const events: Array<string> = []
  const trace = (entry: string) => {
    events.push(entry)
    measurement?.trace(entry)
  }
  const arrivals: Array<string> = []
  const denied = yield* originFor(
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.map((request) => {
        trace("probe arrival " + request.url)
        arrivals.push(request.url)
        return HttpServerResponse.text("Unexpected worker request")
      })
    )
  )
  // Check after Chrome closes so even a late arrival fails the trial.
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      expect(arrivals).toEqual(guarded ? [] : ["/probe"])
    })
  )
  let received = false
  const origin = yield* originFor(
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.map((request) => {
        if (measurement !== undefined) {
          const response = NodeHttpServerRequest.toServerResponse(request)
          trace("fixture received " + request.url)
          response.once("finish", () =>
            trace("fixture finished " + request.url + " status=" + String(response.statusCode))
          )
          response.once("close", () => trace("fixture closed " + request.url))
          if (request.url === "/popup") return HttpServerResponse.html(servedPage)
        }
        if (request.url === "/dedicated.js") {
          received = true
          if (measurement === undefined) trace("fixture received /dedicated.js")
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
        return HttpServerResponse.html("<title>Worker startup</title>")
      })
    )
  )
  // Release Chrome before the fixture server that owns its keep-alive connections.
  const context = yield* launchOffline({ executablePath, persistent, guarded })
  const browser = context.browser()
  assertTrue(browser !== null)
  const evidence = popupEvidence(origin + "/dedicated.js")
  trace("Chrome " + browser.version())
  const terminal = yield* Deferred.make<void>()
  const traffic = observeTraffic({ trace, script: origin + "/dedicated.js", terminal })
  const { attached, resumes } = yield* observeStartup({ browser, trace, evidence, traffic })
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
  if (!guarded) yield* Effect.promise(() => context.setOffline(false))
  else
    yield* holdBrowser({
      owner: context,
      handle: (request) => {
        if (request.url === denied + "/probe") return Effect.fail("Denied worker probe")
        if (new URL(request.url).origin !== origin) return Effect.fail("Outside fixture")
        trace("Fetch continuing " + request.url)
        return request.proceed.pipe(
          Effect.tap(() => Effect.sync(() => trace("continueRequest acknowledged " + request.url))),
          Effect.tapError(() => Effect.sync(() => trace("continueRequest failed " + request.url)))
        )
      },
      onRefusal: (entry) => {
        trace("Fetch refusal " + entry.url + " " + entry.reason)
        refusals.push(entry.reason)
      }
    }).pipe(stage("browser guard installation"))
  const page = yield* Effect.promise(() => context.newPage()).pipe(stage("page creation"))
  yield* Effect.promise(() => page.goto(origin)).pipe(stage("navigation"))
  if (measurement !== undefined) return yield* measureReply({ page, measurement, terminal, arrivals, refusals })
  // Keep worker construction in the same JavaScript turn as window.open.
  const popup = yield* Effect.tryPromise({
    try: () =>
      page.evaluate(`(async () => {
        const popup = window.open("about:blank")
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
  checkPopup({ answer: popup, evidence, refusals, diagnostic })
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

layer(NodeServices.layer)("worker startup", (it) => {
  const contexts = [{ persistent: false }, { persistent: true }]
  it.effect.each(contexts)(
    "only the guard resumes shared and service workers and the same-turn popup worker starts guarded or Chrome blocks its script (persistent=$persistent)",
    startup,
    { timeout: 15000 }
  )
})

const runTrial = Effect.fnUntraced(function* (index: number): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const guarded = index % 2 === 0
  const persistent = index % 4 >= 2
  const label = "trial=" + String(index + 1) + " guarded=" + String(guarded) + " persistent=" + String(persistent)
  const events: Array<string> = []
  const clock = yield* Clock.Clock
  const start = clock.currentTimeMillisUnsafe()
  const trace = (entry: string) => {
    events.push(String(clock.currentTimeMillisUnsafe() - start) + "ms " + entry)
  }
  const result = yield* startup({ persistent, measurement: { guarded, trace } }).pipe(
    Effect.timeout("15 seconds"),
    Effect.matchCause({
      onFailure: (cause) => {
        const failure = Cause.pretty(cause)
        trace(failure)
        return false
      },
      onSuccess: () => true
    })
  )
  yield* Console.log("Served popup " + label + " passed=" + String(result) + "\n" + A.join(events, "\n"))
  return result
})

layer(NodeServices.layer, { excludeTestServices: true })("served popup experiment", (it) => {
  it.effect(
    "alternates guarded and plain Playwright with both context kinds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileSystem.FileSystem> {
      const trials = yield* Effect.forEach(A.range(0, 159), runTrial, { concurrency: 1 })
      for (const slot of A.range(0, 3)) {
        const group = A.filter(trials, (_, index) => index % 4 === slot)
        yield* Console.log(
          "Served popup totals guarded=" +
            String(slot % 2 === 0) +
            " persistent=" +
            String(slot >= 2) +
            " passes=" +
            String(A.filter(group, (pass) => pass).length) +
            " trials=" +
            String(group.length)
        )
      }
      expect(trials).not.toContain(false)
    }),
    { timeout: 900000 }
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
