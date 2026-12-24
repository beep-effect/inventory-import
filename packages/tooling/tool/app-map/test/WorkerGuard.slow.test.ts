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
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Browser, BrowserContext } from "playwright-core"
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

// Temporary hosted controls. Remove this experiment before merging.
const modes = ["regression", "guarded", "guarded-network", "plain", "attach", "fetch"] as const
const arms = A.drop(modes, 1)
type Arm = (typeof modes)[number]
type Trace = (entry: string) => void

interface WireEvent {
  readonly method?: string
  readonly sessionId?: string
  readonly params?: {
    readonly sessionId?: string
    readonly targetInfo?: { readonly openerId?: string }
    readonly requestId?: string
    readonly request?: { readonly url: string }
    readonly response?: { readonly status: number; readonly url: string }
    readonly frame?: { readonly url: string }
    readonly name?: string
    readonly errorText?: string
    readonly canceled?: boolean
    readonly blockedReason?: string
  }
}

const networkDetail = (event: WireEvent) => {
  const data = event.params
  if (data === undefined) return ""
  if (event.method === "Network.loadingFailed")
    return (
      "error=" +
      String(data.errorText) +
      " canceled=" +
      String(data.canceled) +
      " blocked=" +
      String(data.blockedReason)
    )
  if (event.method === "Network.responseReceived") return "status=" + String(data.response?.status)
  return ""
}

// Playwright already enables Network, Page and lifecycle events. Observe its popup session passively.
const popupEvents = (trace: Trace) => {
  let popup: string | undefined
  let script: string | undefined
  const scriptUrl = (event: WireEvent) => event.params?.request?.url ?? event.params?.response?.url ?? ""
  const pageEvent = (event: WireEvent) => {
    if (event.method === "Page.frameNavigated") trace("frameNavigated " + String(event.params?.frame?.url))
    if (event.method === "Page.lifecycleEvent") trace("lifecycle " + String(event.params?.name))
  }
  const record = (event: WireEvent) => {
    const data = event.params
    pageEvent(event)
    const url = scriptUrl(event)
    if (Str.endsWith(url, "/dedicated.js")) script = data?.requestId
    if (script !== undefined && data?.requestId === script) trace(String(event.method) + " " + networkDetail(event))
  }
  const isPopup = (event: WireEvent) =>
    event.method === "Target.attachedToTarget" &&
    event.sessionId === undefined &&
    event.params?.targetInfo?.openerId !== undefined
  return (event: WireEvent) => {
    if (isPopup(event)) popup = event.params?.sessionId
    if (popup !== undefined && event.sessionId === popup) record(event)
  }
}

const control = Effect.fnUntraced(function* ({
  browser,
  context,
  arm,
  trace
}: {
  readonly browser: Browser
  readonly context: BrowserContext
  readonly arm: Arm
  readonly trace: Trace
}): Effect.fn.Return<void, never, Scope.Scope> {
  if (arm === "attach") {
    const session = yield* Effect.promise(() => browser.newBrowserCDPSession())
    const connection = connectionOf(browser)
    const send: unknown = Reflect.get(connection, "_rawSend")
    assertTrue(P.isFunction(send))
    // Browser-level auto-attach requires flat sessions. Resume only this control's own children.
    session.on("Target.attachedToTarget", ({ sessionId }) => {
      Reflect.apply(send, connection, [sessionId, "Runtime.runIfWaitingForDebugger", {}])
    })
    yield* Effect.promise(() =>
      session.send("Target.setAutoAttach", {
        autoAttach: true,
        waitForDebuggerOnStart: true,
        flatten: true
      })
    )
  }
  if (arm === "fetch") {
    const session = yield* Effect.promise(() => browser.newBrowserCDPSession())
    const requests = yield* Queue.unbounded<string>()
    session.on("Fetch.requestPaused", ({ requestId, request }) => {
      trace("paused " + request.url)
      Queue.offerUnsafe(requests, requestId)
    })
    yield* Queue.take(requests).pipe(
      Effect.flatMap((requestId) => Effect.promise(() => session.send("Fetch.continueRequest", { requestId }))),
      Effect.tap(() => Effect.sync(() => trace("continueRequest acknowledged"))),
      Effect.forever,
      Effect.forkScoped
    )
    yield* Effect.promise(() =>
      session.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] })
    )
  }
  yield* Effect.promise(() => context.setOffline(false))
})

interface StartupMessage {
  readonly method?: string
  readonly sessionId?: string
  readonly params?: TargetAttached.Encoded & NonNullable<WireEvent["params"]>
}

interface Resume {
  readonly type: string
  readonly byGuard: boolean
}

// The guard enables Fetch on its own browser session before any pages open. Match each flattened
// attachment to its parent so a resume on a frame's child cannot pass for the guard's own resume.
const observeStartup = Effect.fnUntraced(function* ({
  browser,
  network,
  trace
}: {
  readonly browser: object
  readonly network: boolean
  readonly trace: (entry: string) => void
}): Effect.fn.Return<
  { readonly attached: ReadonlyArray<string>; readonly resumes: ReadonlyArray<Resume> },
  never,
  Scope.Scope
> {
  const connection = connectionOf(browser)
  const log: unknown = Reflect.get(connection, "_protocolLogger")
  assertTrue(P.isFunction(log))
  const record = popupEvents(trace)
  const attached: Array<string> = []
  const targets: Array<{ readonly id: string; readonly type: string; readonly parent: string | undefined }> = []
  const resumes: Array<Resume> = []
  let guard: string | undefined
  const attachedTo = (message: StartupMessage) => {
    if (message.params === undefined) return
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
      if (network && direction === "receive") record(message)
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

const trial = Effect.fnUntraced(function* ({
  arm,
  persistent
}: {
  readonly arm: Arm
  readonly persistent: boolean
}): Effect.fn.Return<
  string,
  HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const events: Array<string> = []
  const trace = (entry: string) => {
    events.push(entry)
  }
  let received = false
  const origin = yield* originFor(
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.map((request) => {
        if (request.url === "/dedicated.js") {
          const response = NodeHttpServerRequest.toServerResponse(request)
          response.once("finish", () => trace("fixture response finished"))
          response.once("close", () => trace("fixture response closed"))
          received = true
          trace("fixture received /dedicated.js")
          return HttpServerResponse.text(atEntry + "postMessage(guarded)", {
            contentType: "application/javascript"
          })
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
  const guarded = A.contains(["regression", "guarded", "guarded-network"], arm)
  const context = yield* launchOffline({ executablePath, persistent, guarded })
  const browser = context.browser()
  assertTrue(browser !== null)
  const { attached, resumes } = yield* observeStartup({
    browser,
    trace,
    network: arm !== "guarded" && arm !== "regression"
  })
  trace("Chrome " + browser.version())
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
    ". Startup: " +
    A.join(events, " -> ")
  const stage = (name: string) =>
    Effect.timeoutOrElse({
      duration: "4 seconds",
      orElse: () => Effect.fail(diagnostic("Worker startup stalled at " + name))
    })
  if (!guarded) yield* control({ browser, context, arm, trace }).pipe(stage("control installation"))
  else
    yield* holdBrowser({
      owner: context,
      handle: (request) => {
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
  // Keep construction in the opener's turn. The popup may not yet be visible to Playwright.
  const reply = yield* Effect.tryPromise({
    try: () =>
      page.evaluate(`(async () => {
        const popup = window.open("about:blank")
        const doc = popup.document
        const worker = new popup.Worker(new URL("/dedicated.js", location.href).href)
        const answer = await new Promise((resolve,reject) => {
          worker.onmessage = event => resolve({guarded: event.data, sameDocument: popup.document === doc})
          worker.onerror = event => {
            const detail = event instanceof popup.ErrorEvent || event instanceof ErrorEvent
              ? "ErrorEvent " + event.message + " at " + event.filename + ":" + event.lineno + ":" + event.colno
              : "plain Event (script load failed)"
            reject(new Error("Popup worker failed: " + detail + " sameDocument=" + (popup.document === doc)))
          }
        })
        worker.terminate()
        popup.close()
        return answer
      })()`),
    catch: (cause) => diagnostic(P.isError(cause) ? cause.message : "Popup evaluation failed")
  }).pipe(stage("popup worker reply"))
  assertTrue(P.isObject(reply))
  const popup: unknown = Reflect.get(reply, "guarded")
  trace("message guarded=" + String(popup) + " sameDocument=" + String(Reflect.get(reply, "sameDocument")))
  if (arm !== "regression") {
    yield* Console.log(diagnostic("Popup reply " + arm + " persistent=" + String(persistent)))
    expect(popup).toBe(guarded)
    return "reply"
  }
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
  expect([popup, shared, service]).toEqual([true, true, true])
  return "reply"
}, Effect.scoped)

layer(NodeServices.layer, { excludeTestServices: true })("worker startup", (it) => {
  it.effect.each([{ persistent: false }, { persistent: true }])(
    "only the guard resumes shared and service workers and the popup worker starts guarded (persistent=$persistent)",
    ({ persistent }) => trial({ persistent, arm: "regression" }).pipe(Effect.asVoid),
    { timeout: 15000 }
  )

  it.effect.each(arms)(
    "temporary popup controls %s",
    Effect.fnUntraced(function* (arm: Arm): Effect.fn.Return<void, never, FileSystem.FileSystem> {
      const outcomes = yield* Effect.forEach(
        A.range(1, 40),
        (attempt) => {
          const persistent = attempt % 2 === 0
          return trial({ arm, persistent }).pipe(
            Effect.timeout("15 seconds"),
            Effect.matchCauseEffect({
              onSuccess: () => Effect.succeed("reply"),
              onFailure: (cause) => {
                const detail = Cause.pretty(cause)
                const outcome = Str.includes(detail, "plain Event (script load failed)")
                  ? "load failure"
                  : "other failure"
                return Console.log(
                  "Popup failure " +
                    arm +
                    " attempt=" +
                    String(attempt) +
                    " persistent=" +
                    String(persistent) +
                    " " +
                    detail
                ).pipe(Effect.as(outcome))
              }
            })
          )
        },
        { concurrency: 1 }
      )
      const count = (kind: string) => String(A.filter(outcomes, (outcome) => outcome === kind).length)
      yield* Console.log(
        "Popup totals " +
          arm +
          " replies=" +
          count("reply") +
          " loadFailures=" +
          count("load failure") +
          " otherFailures=" +
          count("other failure")
      )
      expect(outcomes).not.toContain("other failure")
      expect(outcomes).not.toContain("load failure")
    }),
    { timeout: 620000 }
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
