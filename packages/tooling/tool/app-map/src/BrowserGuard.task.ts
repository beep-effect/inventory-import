/**
 * The browser-wide guard: every request of every target of a browser (each page, popup, frame and worker) is held by
 * the Chrome DevTools Protocol until a judge releases it, and every worker's sockets are refused before its script
 * runs. `map test`, `map record` and `map capture` install it on the browser they own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { Browser, BrowserContext } from "playwright-core"

import {
  BrowserSession,
  DocumentTargetType,
  PostData,
  RequestPaused,
  TargetAttached,
  TargetDetached,
  WorkerTargetType
} from "./BrowserGuard.schema.ts"
import type { Decision } from "./Guard.rules.ts"
import { Decision as Decisions } from "./Guard.rules.ts"

/**
 * One request the guard kept from the server.
 *
 * @category models
 */
export interface Refused {
  readonly method: string
  readonly url: string
  readonly reason: string
}

/**
 * A request a target of the browser is about to send, as the judge sees it
 *
 * @category models
 */
export interface BrowserRequest {
  readonly url: string
  readonly method: string
  readonly headers: Readonly<Record<string, string>>
  readonly body?: string
}

/**
 * The judge of every request: it is released only when the decision is a pass
 *
 * @category models
 */
export type RequestJudge = (request: BrowserRequest) => Effect.Effect<Decision>

/**
 * The script run in every worker before its own: the worker's socket constructors become refusals that cannot be
 * deleted or replaced. A socket's handshake and frames do not pass the Fetch domain, so a worker may open none.
 *
 * @category constants
 */
export const refuseWorkerSockets = `(() => {
  const refused = function () { throw new DOMException("Sockets are refused under the mapping guard", "SecurityError") }
  for (const name of ["WebSocket", "WebSocketStream", "WebTransport"])
    if (Object.getOwnPropertyDescriptor(globalThis, name) !== undefined)
      Object.defineProperty(globalThis, name, { value: refused, writable: false, configurable: false })
})()`

// Playwright's server-side DevTools session, whose calls the guard makes through `send`, `listenTo` and `childOf`.
const isCdpSession = (value: unknown): value is object =>
  P.isObject(value) &&
  P.isFunction(Reflect.get(value, "send")) &&
  P.isFunction(Reflect.get(value, "on")) &&
  P.isFunction(Reflect.get(value, "createChildSession"))

const call = (input: {
  readonly session: object
  readonly method: string
  readonly args: ReadonlyArray<unknown>
}): unknown => Reflect.apply(Reflect.get(input.session, input.method), input.session, [...input.args])

const send = (input: {
  readonly session: object
  readonly method: string
  readonly params?: object
}): Effect.Effect<unknown, string> =>
  Effect.tryPromise({
    try: () => Promise.resolve(call({ session: input.session, method: "send", args: [input.method, input.params] })),
    catch: () => input.method + " failed"
  })

const listenTo = (input: {
  readonly session: object
  readonly event: string
  readonly listener: (params: unknown) => void
}): void => {
  call({ session: input.session, method: "on", args: [input.event, input.listener] })
}

type ToImpl = (client: object) => unknown
const isToImpl = (value: unknown): value is ToImpl => P.isFunction(value)

// The server side of each Playwright client connection the guard holds: the worker's lock takes `toImpl` off the
// connection, so only the guard reaches the server objects. Compared by reference.
let held: ReadonlyArray<{ readonly connection: object; readonly toImpl: ToImpl }> = []
// The browser connections already intercepted, so a browser is intercepted once, however many contexts it makes.
let intercepted: ReadonlyArray<object> = []

/**
 * Keep the server side of a Playwright client connection for the guard alone, and refuse it to everyone else
 *
 * **Details**
 *
 * An in-process Playwright client reaches its server objects through `connection.toImpl`, and the server objects
 * hold the browser's own DevTools connection. The guard keeps the function and replaces it on the connection with
 * one that returns nothing, which cannot be deleted or replaced. A connection held twice is left as it is.
 *
 * @category programs
 */
export const holdServerAccess = (connection: object): void => {
  if (A.some(held, (entry) => entry.connection === connection)) return
  const toImpl: unknown = Reflect.get(connection, "toImpl")
  if (!isToImpl(toImpl)) return
  held = A.append(held, { connection, toImpl: (client: object) => Reflect.apply(toImpl, connection, [client]) })
  Object.defineProperty(connection, "toImpl", { value: () => undefined, writable: false, configurable: false })
}

const serverOf = (client: object): unknown => {
  const connection: unknown = Reflect.get(client, "_connection")
  if (!P.isObject(connection)) return undefined
  const toImpl = A.findFirst(held, (entry) => entry.connection === connection).pipe(
    O.map((entry) => entry.toImpl),
    O.orElse(() => {
      const live: unknown = Reflect.get(connection, "toImpl")
      return isToImpl(live) ? O.some((owner: object) => Reflect.apply(live, connection, [owner])) : O.none()
    })
  )
  return O.isSome(toImpl) ? toImpl.value(client) : undefined
}

// The browser's own DevTools connection: a server browser holds it, a server context holds its browser.
const browserConnectionOf = (owner: Browser | BrowserContext): Effect.Effect<object, string> => {
  const server = serverOf(owner)
  const browser: unknown = P.isObject(server) ? (Reflect.get(server, "_browser") ?? server) : undefined
  const connection: unknown = P.isObject(browser) ? Reflect.get(browser, "_connection") : undefined
  return P.isObject(connection) && isCdpSession(Reflect.get(connection, "rootSession"))
    ? Effect.succeed(connection)
    : Effect.fail("The browser's DevTools connection cannot be reached; the browser-wide guard cannot be installed")
}

const decodeAttached = S.decodeUnknownOption(TargetAttached)
const decodeDetached = S.decodeUnknownOption(TargetDetached)
const decodePaused = S.decodeUnknownOption(RequestPaused)
const decodeBody = S.decodeUnknownOption(PostData)
const isWorker = S.is(WorkerTargetType)
const isDocument = S.is(DocumentTargetType)
const hasException = (result: unknown): boolean =>
  P.isObject(result) && Reflect.get(result, "exceptionDetails") !== undefined

/**
 * Hold every request of every target of a browser until the judge releases it, and refuse every worker's sockets
 *
 * **Details**
 *
 * The guard attaches to the browser itself over Playwright's own DevTools connection and enables the Fetch domain for
 * every request, so a page, a popup (`about:blank` included, now or later), a frame, and a dedicated, shared or
 * service worker are held alike. A request the judge passes is continued; any other is failed and handed to
 * `onRefusal`, and so is one the judge could not judge. Every new target is attached to before it runs
 * (`waitForDebuggerOnStart`, flattened): a worker's `WebSocket`, `WebSocketStream` and `WebTransport` become
 * refusals ({@link refuseWorkerSockets}), its own new targets are attached to the same way, and only then is it
 * resumed. A page, frame or worker already running when the guard attaches is closed (a page replaced by a blank
 * one first, so its context keeps a page): a document loaded before the Fetch domain was enabled is not held until it
 * navigates. A target the guard fails to set up is closed; if it
 * cannot be closed, the browser is. If the guard's
 * session ends, the browser is closed. A browser is intercepted once, however often this is called on it or its
 * contexts.
 *
 * **Gotchas**
 *
 * A page's WebSocket is not held here: no DevTools domain holds a socket's handshake or frames. The page layer is
 * Playwright's `routeWebSocket`, which `installReadGuard` installs on each context.
 *
 * @category programs
 */
export const interceptBrowser = Effect.fn("Map.interceptBrowser")(function* (input: {
  readonly owner: Browser | BrowserContext
  readonly judge: RequestJudge
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<void, string> {
  const { owner, judge, onRefusal } = input
  const connection = yield* browserConnectionOf(owner)
  if (A.some(intercepted, (entry) => entry === connection)) return
  intercepted = A.append(intercepted, connection)
  const root: unknown = Reflect.get(connection, "rootSession")
  if (!isCdpSession(root)) return yield* Effect.fail("The browser has no DevTools root session")
  const closeBrowser = send({ session: root, method: "Browser.close" }).pipe(
    Effect.ignore({ log: "Debug", message: "The browser was already closed" })
  )
  const { sessionId } = yield* send({ session: root, method: "Target.attachToBrowserTarget" }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(BrowserSession)),
    Effect.mapError(() => "Could not attach to the browser")
  )

  const answer = Effect.fnUntraced(function* ({
    session,
    paused
  }: {
    readonly session: object
    readonly paused: RequestPaused
  }): Effect.fn.Return<void, string> {
    const { requestId, request } = paused
    const fetched =
      request.postData === undefined && request.hasPostData === true
        ? yield* send({ session, method: "Fetch.getRequestPostData", params: { requestId } }).pipe(
            Effect.map((result) => O.map(decodeBody(result), ({ postData }) => postData))
          )
        : O.fromUndefinedOr(request.postData)
    if (request.hasPostData === true && O.isNone(fetched)) return yield* Effect.fail("Could not read a request's body")
    const decision = yield* judge({
      url: request.url,
      method: request.method,
      headers: request.headers,
      ...(O.isSome(fetched) ? { body: fetched.value } : {})
    })
    if (Decisions.guards.Pass(decision))
      return yield* send({ session, method: "Fetch.continueRequest", params: { requestId } }).pipe(Effect.asVoid)
    return yield* Effect.fail(Decisions.guards.Refuse(decision) ? decision.reason : "Refused by the guard")
  })

  const onPaused =
    (session: object) =>
    (params: unknown): void => {
      const paused = decodePaused(params)
      // A request the guard cannot read stays held: it is never sent.
      if (O.isNone(paused)) return
      const { requestId, request } = paused.value
      Effect.runFork(
        answer({ session, paused: paused.value }).pipe(
          Effect.catch((reason) =>
            Effect.sync(() => onRefusal({ method: request.method, url: request.url, reason })).pipe(
              Effect.andThen(
                send({ session, method: "Fetch.failRequest", params: { requestId, errorReason: "BlockedByClient" } })
              ),
              Effect.ignore({ log: "Debug", message: "A refused request was already settled when failed" })
            )
          )
        )
      )
    }

  // Set up a new target while it waits: refuse a worker's sockets, attach to what it opens, then let it run. One
  // that cannot be set up is closed, and the browser with it when even that fails.
  const setUp = (input: { readonly browser: object; readonly child: object; readonly event: TargetAttached }) => {
    const { browser, child, event } = input
    const { targetId, type, url } = event.targetInfo
    const steps = Effect.gen(function* () {
      if (isWorker(type)) {
        const result = yield* send({
          session: child,
          method: "Runtime.evaluate",
          params: { expression: refuseWorkerSockets }
        })
        if (hasException(result)) return yield* Effect.fail("The worker's sockets could not be refused")
      }
      yield* send({
        session: child,
        method: "Target.setAutoAttach",
        params: { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }
      })
      yield* send({ session: child, method: "Runtime.runIfWaitingForDebugger" })
    })
    Effect.runFork(
      steps.pipe(
        Effect.catch(() =>
          Effect.sync(() =>
            onRefusal({ method: "TARGET", url, reason: "The guard could not attach to a " + type + "; it was closed" })
          ).pipe(
            Effect.andThen(send({ session: browser, method: "Target.closeTarget", params: { targetId } })),
            Effect.catch(() => closeBrowser)
          )
        )
      )
    )
  }

  let session: object | undefined
  // The targets that ran before the guard, being closed: the guard returns once they are.
  let closing: ReadonlyArray<Fiber.Fiber<void>> = []
  const listen =
    (owning: () => object | undefined) =>
    (method: string, params: unknown): void => {
      const self = owning()
      if (self === undefined || session === undefined || method !== "Target.attachedToTarget") return
      const event = decodeAttached(params)
      if (O.isNone(event)) return
      // A document or worker already running when the guard attached loaded before the Fetch domain held its
      // requests, and its requests are not held until it navigates: it is closed, never left to run. A page is
      // replaced by a blank one first, which the guard holds from its start, so its context keeps a page.
      const { targetId, type, url, browserContextId } = event.value.targetInfo
      if (!event.value.waitingForDebugger && (isDocument(type) || isWorker(type))) {
        onRefusal({
          method: "TARGET",
          url,
          reason: "A " + type + " that ran before the guard cannot be held; it was closed"
        })
        const replace = S.is(S.Literal("page"))(type)
          ? send({
              session,
              method: "Target.createTarget",
              params: { url: "about:blank", ...(browserContextId === undefined ? {} : { browserContextId }) }
            })
          : Effect.void
        closing = A.append(
          closing,
          Effect.runFork(
            replace.pipe(
              Effect.andThen(send({ session, method: "Target.closeTarget", params: { targetId } })),
              Effect.asVoid,
              Effect.catch(() => closeBrowser)
            )
          )
        )
        return
      }
      let child: unknown
      child = call({
        session: self,
        method: "createChildSession",
        args: [event.value.sessionId, listen(() => (P.isObject(child) ? child : undefined))]
      })
      if (P.isObject(child)) setUp({ browser: session, child, event: event.value })
    }
  const created = call({ session: root, method: "createChildSession", args: [sessionId, listen(() => session)] })
  if (!isCdpSession(created)) return yield* Effect.fail("Could not open the browser-wide session")
  session = created
  // The guard's session ending would leave the browser unguarded: the browser goes with it.
  listenTo({
    session: root,
    event: "Target.detachedFromTarget",
    listener: (params) => {
      if (O.exists(decodeDetached(params), (event) => event.sessionId === sessionId)) Effect.runFork(closeBrowser)
    }
  })
  listenTo({ session: created, event: "Fetch.requestPaused", listener: onPaused(created) })
  yield* send({
    session: created,
    method: "Fetch.enable",
    params: { patterns: [{ urlPattern: "*", requestStage: "Request" }] }
  }).pipe(
    Effect.andThen(
      send({
        session: created,
        method: "Target.setAutoAttach",
        params: { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }
      })
    ),
    Effect.tapError(() => closeBrowser),
    Effect.mapError(() => "Could not hold the browser's requests and targets")
  )
  // Chrome reports the targets already running before it answers `setAutoAttach`.
  yield* Fiber.awaitAll(closing)
})
