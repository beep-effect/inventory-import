/**
 * The browser-wide guard: every request of every target of a browser (each page, popup, frame and worker) is held by
 * the Chrome DevTools Protocol until a judge releases it, and every worker's sockets are refused before its script
 * runs. `map test`, `map record` and `map capture` install it on the browser they own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { Browser, BrowserContext, Frame } from "playwright-core"

import { JsonValue } from "@beep/schema/Wire"

import {
  isGuardedTarget,
  isStartupReplacement,
  outsideGivenContexts,
  ranUnheld,
  startupRefusal
} from "./AttachedTarget.rules.ts"
import type { AttachedTarget, FailReason } from "./BrowserGuard.schema.ts"
import {
  BrowserContexts,
  BrowserSession,
  EvaluatedFlag,
  ExecutionContextCreated,
  FrameTree,
  NavigationHistory,
  OnlineRefused,
  PostData,
  RequestPaused,
  TargetAttached,
  TargetDetached,
  TargetList,
  WorkerTargetType
} from "./BrowserGuard.schema.ts"
import type { Decision } from "./Guard.rules.ts"
import { Decision as Decisions } from "./Guard.rules.ts"
import { gatedMethod } from "./internal/locked.ts"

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
  readonly headers: R.ReadonlyRecord<string, string>
  readonly body?: string
}

/**
 * The judge of every request: it is released only when the decision is a pass
 *
 * @category models
 */
export type RequestJudge = (request: BrowserRequest) => Effect.Effect<Decision>

/**
 * A reply the guard gives a held request in place of its server
 *
 * @category models
 */
export interface HeldReply {
  readonly status: number
  readonly headers: R.ReadonlyRecord<string, string>
  readonly body: Uint8Array
}

/**
 * A request held by the browser-wide guard, with the three ways to settle it
 *
 * @category models
 */
export interface HeldRequest {
  /** The address as the target asked for it, its fragment included. */
  readonly url: string
  readonly method: string
  readonly headers: R.ReadonlyRecord<string, string>
  /** The exact bytes of the body, when the request has one. */
  readonly body: Uint8Array | undefined
  /** The protocol's resource type: Document, XHR, Fetch, EventSource and more. */
  readonly resourceType: string
  /** The frame that sent it, when a frame did. */
  readonly frameId: string | undefined
  /** Whether it follows a redirect the guard answered. */
  readonly redirected: boolean
  /** Send the request to its server as it is. */
  readonly proceed: Effect.Effect<void, string>
  /** Answer the request with this reply; it never reaches its server. */
  readonly fulfill: (reply: HeldReply) => Effect.Effect<void, string>
  /** Fail the request; it never reaches its server. */
  readonly fail: (reason: FailReason) => Effect.Effect<void, string>
}

/**
 * The handler of every held request: it settles the request itself. One that fails leaves the request refused.
 *
 * @category models
 */
export type RequestHandler = (request: HeldRequest) => Effect.Effect<void, string>

/**
 * The constructors that open a peer-to-peer connection, which no DevTools domain holds
 *
 * @category constants
 */
export const peerConstructors: ReadonlyArray<string> = [
  "RTCPeerConnection",
  "webkitRTCPeerConnection",
  "RTCDataChannel",
  "RTCIceTransport",
  "RTCDtlsTransport",
  "RTCSctpTransport",
  "RTCRtpSender",
  "RTCRtpReceiver",
  "RTCRtpTransceiver"
]

/**
 * The constructors that open a socket, whose handshake and frames no DevTools domain holds
 *
 * @category constants
 */
export const socketConstructors: ReadonlyArray<string> = ["WebSocket", "WebSocketStream", "WebTransport"]

// The messages of the guard's own refusals, by which a realm's check knows them.
const socketsMessage = "Sockets are refused under the mapping guard"
const peersMessage = "Peer connections are refused under the mapping guard"

// A string or a list of strings written as a JavaScript literal in a script the guard runs in a realm. Strings always
// encode as JSON, so this never throws.
const scriptLiteral = (value: string | ReadonlyArray<string>): string =>
  Result.getOrThrow(JsonValue.FromJson.encodeResult(value))

/**
 * A script that makes each named global constructor a refusal that cannot be deleted or replaced
 *
 * **Details**
 *
 * Each constructor the realm has becomes a function that throws a `SecurityError` with the given message; a name the
 * realm lacks is left alone.
 *
 * @category formatting
 */
export const refuseConstructors = (input: {
  readonly names: ReadonlyArray<string>
  readonly message: string
}): string =>
  "for (const name of " +
  scriptLiteral(input.names) +
  ")\n  if (Object.getOwnPropertyDescriptor(globalThis, name) !== undefined)\n" +
  "    Object.defineProperty(globalThis, name, {\n" +
  "      value: function () { throw new DOMException(" +
  scriptLiteral(input.message) +
  ', "SecurityError") },\n      writable: false,\n      configurable: false\n    })'

/**
 * The script run in every worker before its own: the worker's socket and peer-connection constructors become
 * refusals that cannot be deleted or replaced. A socket's handshake and frames, and a peer connection's packets, do
 * not pass the Fetch domain, so a worker may open none.
 *
 * @category constants
 */
export const refuseWorkerSockets =
  "(() => {\n" +
  refuseConstructors({ names: socketConstructors, message: socketsMessage }) +
  "\n" +
  refuseConstructors({ names: peerConstructors, message: peersMessage }) +
  "\n})()"

// Whether a realm's socket and peer-connection constructors are the guard's refusals. A constructor counts only when it
// cannot be replaced and a call throws the guard's own `SecurityError`; a missing name proves nothing, so `WebSocket`
// and `RTCPeerConnection`, which every page realm has, must be present and refused.
const socketsRefused = (required: ReadonlyArray<string>) =>
  "(() => { const core = " +
  scriptLiteral(required) +
  "; const said = " +
  scriptLiteral([socketsMessage, peersMessage]) +
  "; return " +
  scriptLiteral([...socketConstructors, ...peerConstructors]) +
  ".every((name) => { const found = Object.getOwnPropertyDescriptor(globalThis, name); " +
  "if (found === undefined) return !core.includes(name); " +
  'if (found.configurable !== false || typeof found.value !== "function") return false; ' +
  "try { new found.value(); return false } catch (cause) { " +
  'return cause instanceof DOMException && cause.name === "SecurityError" && said.includes(cause.message) } }) })()'

// Only the guard's browser session may resume shared and service workers. Playwright's root resumes even
// targets it detaches from, and a frame can also attach to its origin's service worker. Keep Chrome's default
// browser and tab exclusions when supplying the filter. Dedicated workers attach through their parent after
// the worker agent is bound. Sessions attached while it waits share the V8 pause, so Playwright alone cannot
// end it. A shared worker can receive Playwright's resume before its session binds to the agent and joins that pause.
const parentAutoAttach = {
  autoAttach: true,
  waitForDebuggerOnStart: true,
  flatten: true,
  filter: [
    { type: "browser", exclude: true },
    { type: "tab", exclude: true },
    { type: "shared_worker", exclude: true },
    { type: "service_worker", exclude: true },
    {}
  ]
}

/**
 * Install and verify the socket refusals in an isolated page world. Chrome can report the same realm
 * through multiple sessions and run several named scripts in it, so an existing verified lock is sufficient.
 *
 * @category constants
 */
export const guardIsolatedWorld = (() => {
  const check = socketsRefused(["WebSocket", "RTCPeerConnection"])
  return (
    "(() => { if (" +
    check +
    ") return true; " +
    refuseWorkerSockets +
    "; if (!" +
    check +
    ") throw new Error('Could not guard the isolated world'); return true })()"
  )
})()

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
  Effect.try({
    try: () => call({ session: input.session, method: "send", args: [input.method, input.params] }),
    catch: () => input.method + " failed"
  }).pipe(
    // Every call of the server's DevTools session is asynchronous: anything but a pending reply is a failed call.
    Effect.filterOrFail(P.isPromiseLike, () => input.method + " failed"),
    Effect.flatMap((reply) => Effect.tryPromise({ try: () => reply, catch: () => input.method + " failed" }))
  )

// A worker may lack peer connections, but it must positively identify the guarded WebSocket before resuming.
const guardWorker = (child: object) =>
  send({
    session: child,
    method: "Runtime.evaluate",
    params: { expression: refuseWorkerSockets + ";\n" + socketsRefused(["WebSocket"]), returnByValue: true }
  }).pipe(
    Effect.filterOrFail(
      (reply) => P.isObject(reply) && Reflect.get(reply, "exceptionDetails") === undefined,
      () => "The worker guard threw"
    ),
    Effect.flatMap(S.decodeUnknownEffect(EvaluatedFlag)),
    Effect.mapError(() => "The worker's socket check failed"),
    Effect.filterOrFail(
      (answer) => answer.result.value,
      () => "The worker's sockets could not be refused"
    ),
    Effect.asVoid
  )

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
// The judge of one intercepted browser: what settles each held request, and where its refusals go.
interface Judge {
  readonly handle: RequestHandler
  readonly onRefusal: (refused: Refused) => void
}
// One intercepted browser. Its judge is set once: a browser sealed at launch holds every request with none, refusing
// it, until the first call that brings one. Only targets of the contexts named in `allowed` (by DevTools context id)
// run; any other is closed before it runs. Refusals made before the judge wait for it in `early`.
interface Install {
  readonly connection: object
  readonly done: Deferred.Deferred<void, string>
  readonly judge: MutableRef.MutableRef<O.Option<Judge>>
  readonly early: MutableRef.MutableRef<ReadonlyArray<Refused>>
  readonly allowed: MutableRef.MutableRef<ReadonlyArray<string>>
}
// The browser connections the guard installs on, each with its one install: a browser is intercepted once, however
// many contexts it makes, and a context that comes while the install runs waits for it before it goes online.
let installs: ReadonlyArray<Install> = []
// The contexts launched offline, as the guard named them: the only contexts it installs on. Compared by reference.
let offlineFromLaunch: ReadonlyArray<object> = []
// The named contexts that went online, or were asked to, since they were named. The mark is one-way: going offline
// again does not clear it, and the guard never installs on such a context.
let wentOnline: ReadonlyArray<object> = []
// The named contexts whose browser the guard holds with a judge: only these may go online.
let judged: ReadonlyArray<object> = []
// The DevTools id of each context Playwright gives none (a persistent context), once the guard learned it.
let knownIds: ReadonlyArray<{ readonly context: object; readonly id: string }> = []
// The worker targets the guard attached to while they waited, whose sockets it refused before it let them run.
let heldWorkers: ReadonlyArray<string> = []

/**
 * Whether the browser-wide guard attached to this worker target and paused it before it ran, and refused its socket
 * and peer-connection constructors before it let it run
 *
 * @category predicates
 */
export const heldWorker = (targetId: string): boolean => A.contains(heldWorkers, targetId)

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

// True only while a client message's launch is being dispatched: the server's own launch runs synchronously inside it.
let dispatchingLaunch = false
const launchMethods = ["launch", "launchPersistentContext"]

// The object on the prototype chain that holds a method as its own, where the lock replaces it.
const ownerOf = (input: { readonly object: object; readonly method: string }): O.Option<object> => {
  let owner: unknown = Object.getPrototypeOf(input.object)
  while (P.isObject(owner)) {
    if (R.has(owner, input.method)) return O.some(owner)
    owner = Object.getPrototypeOf(owner)
  }
  return O.none()
}

// Replace one method with a wrapper that cannot be deleted or replaced; a method already replaced is left as it is.
const wrapMethod = (input: {
  readonly owner: object
  readonly method: string
  readonly wrap: (original: Function) => (this: unknown, ...args: ReadonlyArray<unknown>) => unknown
}): void => {
  const descriptor = Object.getOwnPropertyDescriptor(input.owner, input.method)
  const original: unknown = descriptor?.value
  if (descriptor?.configurable !== true || !P.isFunction(original)) return
  Object.defineProperty(input.owner, input.method, {
    value: input.wrap(original),
    writable: false,
    configurable: false
  })
}

/**
 * Refuse a browser launch on Playwright's server side unless a client message asked for it
 *
 * **Details**
 *
 * The private launcher behind `launchServer` calls the server's browser type directly, never through a message, so a
 * function saved from it before the lock still reaches the server. The server's `launch` and
 * `launchPersistentContext` refuse unless the browser type's dispatcher is running them for a message, which the
 * connection's own lock has already judged. A connection the guard does not hold is left as it is.
 *
 * @category programs
 */
export const holdServerLaunch = (input: { readonly connection: object; readonly refused: unknown }): void => {
  for (const dispatcher of browserTypeDispatchers(input.connection))
    for (const method of launchMethods) {
      markDispatchedLaunch({ dispatcher, method })
      refuseUndispatchedLaunch({ dispatcher, method, refused: input.refused })
    }
}

// The browser-type dispatchers of a held connection's server side; none for a connection the guard does not hold.
const browserTypeDispatchers = (connection: object): ReadonlyArray<object> => {
  const entry = A.findFirst(held, (candidate) => candidate.connection === connection)
  if (O.isNone(entry)) return []
  const server: unknown = entry.value.toImpl(connection)
  const byGuid: unknown = P.isObject(server) ? Reflect.get(server, "_dispatcherByGuid") : undefined
  const values: unknown = P.isObject(byGuid) ? Reflect.get(byGuid, "values") : undefined
  if (!P.isObject(byGuid) || !P.isFunction(values)) return []
  return A.filter(
    A.fromIterable<unknown>(Reflect.apply(values, byGuid, [])),
    (dispatcher): dispatcher is object =>
      P.isObject(dispatcher) && Reflect.get(dispatcher, "_type_BrowserType") === true
  )
}

// The dispatcher's launch method marks the launch it runs for a client message as dispatched while it runs.
const markDispatchedLaunch = ({ dispatcher, method }: { readonly dispatcher: object; readonly method: string }) =>
  O.map(ownerOf({ object: dispatcher, method }), (owner) =>
    wrapMethod({
      owner,
      method,
      wrap: (original) =>
        function (this: unknown, ...args: ReadonlyArray<unknown>): unknown {
          dispatchingLaunch = true
          const result = Result.try(() => Reflect.apply(original, this, args))
          dispatchingLaunch = false
          return Result.getOrThrow(result)
        }
    })
  )

// The server's browser type refuses a launch that no dispatcher is running for a client message.
const refuseUndispatchedLaunch = ({
  dispatcher,
  method,
  refused
}: {
  readonly dispatcher: object
  readonly method: string
  readonly refused: unknown
}) => {
  const browserType: unknown = Reflect.get(dispatcher, "_object")
  if (!P.isObject(browserType)) return
  O.map(ownerOf({ object: browserType, method }), (owner) =>
    wrapMethod({
      owner,
      method,
      wrap: (original) => gatedMethod({ original, admits: () => dispatchingLaunch, refused: () => refused })
    })
  )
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

const field = (input: { readonly value: unknown; readonly key: string }): unknown =>
  P.isObject(input.value) ? Reflect.get(input.value, input.key) : undefined

const serverBrowserOf = (owner: Browser | BrowserContext): unknown => {
  const server = serverOf(owner)
  return field({ value: server, key: "_browser" }) ?? server
}

// The browser's own DevTools connection: a server browser holds it, a server context holds its browser.
const browserConnectionOf = (owner: Browser | BrowserContext): Effect.Effect<object, string> => {
  const connection = field({ value: serverBrowserOf(owner), key: "_connection" })
  return P.isObject(connection) && isCdpSession(Reflect.get(connection, "rootSession"))
    ? Effect.succeed(connection)
    : Effect.fail("The browser's DevTools connection cannot be reached; the browser-wide guard cannot be installed")
}

// Playwright's server-side force kill for a locally launched browser: terminates the browser process group at once so
// no renderer keeps sending while a graceful `Browser.close` tears down DevTools sessions and clears offline emulation.
const browserKillOf = (owner: Browser | BrowserContext): O.Option<() => unknown> => {
  const options = field({ value: serverBrowserOf(owner), key: "options" })
  const browserProcess = field({ value: options, key: "browserProcess" })
  const kill = field({ value: browserProcess, key: "kill" })
  return P.isFunction(kill) ? O.some(() => Reflect.apply(kill, browserProcess, [])) : O.none()
}

const killProcess = (kill: () => unknown): Effect.Effect<void, string> =>
  Effect.try({ try: kill, catch: () => "kill failed" }).pipe(
    Effect.flatMap((reply) =>
      P.isPromiseLike(reply) ? Effect.tryPromise({ try: () => reply, catch: () => "kill failed" }) : Effect.void
    ),
    Effect.asVoid
  )

const closeBrowserOf = (input: {
  readonly owner: Browser | BrowserContext
  readonly root: object
}): Effect.Effect<void> => {
  const graceful = send({ session: input.root, method: "Browser.close" }).pipe(Effect.asVoid)
  return O.match(browserKillOf(input.owner), {
    onNone: () => graceful,
    onSome: (kill) => killProcess(kill).pipe(Effect.catch(() => graceful))
  }).pipe(Effect.ignore({ log: "Debug", message: "The browser was already closed" }))
}

const decodeAttached = S.decodeUnknownOption(TargetAttached)
const decodeDetached = S.decodeUnknownOption(TargetDetached)
const decodePaused = S.decodeUnknownOption(RequestPaused)
const decodeBody = S.decodeUnknownOption(PostData)
const decodeRealm = S.decodeUnknownOption(ExecutionContextCreated)
const isWorker = S.is(WorkerTargetType)
// literal-case: the target type the DevTools protocol reports for a page
const isPage = S.is(S.Literal("page"))
const utf8 = new TextEncoder()
const text = new TextDecoder("utf-8")

// The bytes of a body's base64 parts, one after another; a part Chrome does not carry refuses the request.
const joinedParts = (
  entries: NonNullable<RequestPaused["request"]["postDataEntries"]>
): Effect.Effect<O.Option<Uint8Array>, string> => {
  const parts = A.map(entries, (entry) => entry.bytes)
  if (!A.every(parts, P.isString)) return Effect.fail("Could not read a request's body")
  const decoded = A.map(parts, (part) => Buffer.from(part, "base64"))
  const whole = new Uint8Array(A.reduce(decoded, 0, (length, part) => length + part.length))
  let at = 0
  for (const part of decoded) {
    whole.set(part, at)
    at += part.length
  }
  return Effect.succeedSome(whole)
}

// The exact bytes of a paused request's body: its base64 parts, or the body Chrome gives on request. A body with a
// part Chrome does not carry (a file of a form) cannot be read, and the request is refused.
const bodyOf = Effect.fnUntraced(function* ({
  session,
  paused
}: {
  readonly session: object
  readonly paused: RequestPaused
}): Effect.fn.Return<O.Option<Uint8Array>, string> {
  const { requestId, request } = paused
  const entries = request.postDataEntries
  if (entries !== undefined && A.isReadonlyArrayNonEmpty(entries)) return yield* joinedParts(entries)
  if (request.postData !== undefined) return O.some(utf8.encode(request.postData))
  if (request.hasPostData !== true) return O.none()
  const fetched = yield* send({ session, method: "Fetch.getRequestPostData", params: { requestId } }).pipe(
    Effect.map(decodeBody)
  )
  if (O.isNone(fetched)) return yield* Effect.fail("Could not read a request's body")
  return O.some(utf8.encode(fetched.value.postData))
})

/**
 * The DevTools frame identifier of a Playwright frame, as a held request's `frameId` names it
 *
 * @category getters
 */
export const frameIdOf = (frame: Frame): O.Option<string> => {
  const server = serverOf(frame)
  const id: unknown = P.isObject(server) ? Reflect.get(server, "_id") : undefined
  return P.isString(id) ? O.some(id) : O.none()
}

/**
 * Name a context that was created offline, the only kind the guard installs on
 *
 * **Details**
 *
 * Taking a browser offline is a round trip: a page made while it runs can still send. So the guard does not take a
 * browser offline; it installs only on contexts named here, which were never online, and puts them online once it
 * holds every target. `openOwnedBrowser` names the context it launches offline, and the test lock names each context
 * it makes offline. A context named twice is named once.
 *
 * The mark is one-way. Naming watches the context's server side: from then on, a call that would put it online before
 * the guard holds its browser with a judge is refused ({@link onlineRefused}), and any such call, refused or not, marks
 * the context as online for good. Going offline again does not clear the mark, and the guard never installs on it.
 * A context whose server side the guard cannot reach is not named.
 *
 * @category programs
 */
export const nameOfflineContext = (context: BrowserContext): void => {
  if (A.some(offlineFromLaunch, (entry) => entry === context)) return
  const server = serverOf(context)
  const original: unknown = P.isObject(server) ? Reflect.get(server, "setOffline") : undefined
  // A context whose server side the guard cannot watch is never named, and the guard does not install on it.
  if (!P.isObject(server) || !P.isFunction(original)) return
  Object.defineProperty(server, "setOffline", {
    value: gatedMethod({
      original,
      // The server's `setOffline(progress, offline)`: anything but `true` puts the context online.
      admits: ({ args }) => {
        if (args[args.length - 1] === true) return true
        wentOnline = A.append(wentOnline, context)
        return A.some(judged, (entry) => entry === context)
      },
      refused: () => OnlineRefused.make({ message: onlineRefused })
    }),
    writable: false,
    configurable: false
  })
  offlineFromLaunch = A.append(offlineFromLaunch, context)
}

/**
 * The guard's refusal of a context launched offline that is asked to go online before the guard holds its browser
 *
 * @category constants
 */
export const onlineRefused =
  "A context launched offline goes online only once the guard holds its browser; it stays offline, and the guard " +
  "will not install on it"

// A context named offline that has never been online, nor asked to be, and that Playwright's server holds offline.
const heldOffline = (context: BrowserContext): boolean => {
  const server = serverOf(context)
  const options: unknown = P.isObject(server) ? Reflect.get(server, "_options") : undefined
  return (
    A.some(offlineFromLaunch, (entry) => entry === context) &&
    !A.some(wentOnline, (entry) => entry === context) &&
    P.isObject(options) &&
    Reflect.get(options, "offline") === true
  )
}

// The blank startup page of each owned browser's context, named by `openOwnedBrowser`: the one page the guard may find
// at install, which it replaces. Compared by reference.
let startupPages: ReadonlyArray<{
  readonly context: object
  readonly targetId: string
  readonly browserContextId: string | undefined
}> = []

/**
 * Name the blank startup page of a persistent context launched offline, which the guard replaces when it installs
 *
 * **Details**
 *
 * A headed Chrome quits when its last window closes, so a persistent context's startup page cannot be closed before
 * the guard. The guard accepts that one target, only while it is still `about:blank` with one history entry and the
 * context offline; at install it opens a blank page of its own, held from its start, and closes the named one. A
 * context names one page; a second call replaces the first.
 *
 * @category programs
 */
export const nameStartupPage = (input: {
  readonly context: BrowserContext
  readonly targetId: string
  readonly browserContextId?: string
}): void => {
  startupPages = A.append(
    A.filter(startupPages, (entry) => entry.context !== input.context),
    { context: input.context, targetId: input.targetId, browserContextId: input.browserContextId }
  )
}

// The reason a target of a browser sealed with no judge yet is refused.
const noJudgeYet = "The guard holds this browser and has no judge yet: nothing is sent until one is given"

// The reason a target of a context the guard was not given is closed.
const unnamedContextReason = (type: string): string =>
  "A " + type + " of a browser context the guard was not given; it was closed before it ran"

// Whether a page has only ever been `about:blank`, with no child frame, and whether every realm it has (each world of
// its main frame: the page's own, Playwright's and any other) refuses sockets and peer connections. Read over a session
// the guard attaches for the question and detaches after.
const neverNavigated = Effect.fnUntraced(function* ({
  session,
  targetId
}: {
  readonly session: object
  readonly targetId: string
}): Effect.fn.Return<
  { readonly navigated: boolean; readonly framed: boolean; readonly socketsRefused: boolean },
  string
> {
  const attached = yield* send({
    session,
    method: "Target.attachToTarget",
    params: { targetId, flatten: true }
  }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(BrowserSession)),
    Effect.mapError(() => "Could not attach to the startup page")
  )
  let realms: ReadonlyArray<number> = []
  const page = call({
    session,
    method: "createChildSession",
    args: [
      attached.sessionId,
      (method: string, params: unknown) => {
        if (method !== "Runtime.executionContextCreated") return
        const created = decodeRealm(params)
        if (O.isSome(created)) realms = A.append(realms, created.value.context.id)
      }
    ]
  })
  if (!isCdpSession(page)) return { navigated: true, framed: true, socketsRefused: false }
  const history = yield* send({ session: page, method: "Page.getNavigationHistory" }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(NavigationHistory)),
    Effect.mapError(() => "Could not read the startup page's history")
  )
  // An `about:blank`, `blob:` or `data:` child frame is a realm the page's own refusal never reached.
  const framed = yield* send({ session: page, method: "Page.getFrameTree" }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(FrameTree)),
    Effect.map((tree) => A.isReadonlyArrayNonEmpty(tree.frameTree.childFrames ?? [])),
    Effect.orElseSucceed(() => true)
  )
  // Chrome reports every realm the page has before it answers `Runtime.enable`. Its sockets and peer connections were
  // refused in each when it was named; a page with a realm that can still open one, or with no realm, is not the one.
  yield* send({ session: page, method: "Runtime.enable" }).pipe(Effect.orElseSucceed(() => undefined))
  const answers = yield* Effect.forEach(
    realms,
    (contextId) =>
      send({
        session: page,
        method: "Runtime.evaluate",
        params: { expression: socketsRefused(["WebSocket", "RTCPeerConnection"]), returnByValue: true, contextId }
      }).pipe(
        Effect.flatMap(S.decodeUnknownEffect(EvaluatedFlag)),
        Effect.map((answer) => answer.result.value),
        Effect.orElseSucceed(() => false)
      ),
    { concurrency: 1 }
  )
  yield* send({ session: page, method: "Runtime.disable" }).pipe(
    Effect.ignore({ log: "Debug", message: "The startup page's realms were already let go" })
  )
  yield* send({ session, method: "Target.detachFromTarget", params: { sessionId: attached.sessionId } }).pipe(
    Effect.ignore({ log: "Debug", message: "The startup page's session was already detached" })
  )
  return {
    navigated: !(history.entries.length === 1 && A.every(history.entries, (entry) => entry.url === "about:blank")),
    framed,
    socketsRefused: A.isReadonlyArrayNonEmpty(answers) && A.every(answers, (answer) => answer)
  }
})

// The DevTools context id of each context, as a target's `browserContextId` names it. A persistent context is the
// browser's default context, which Playwright gives no id: Chrome names it, or the named startup page carries it.
const contextIdsOf = Effect.fnUntraced(function* ({
  root,
  contexts
}: {
  readonly root: object
  readonly contexts: ReadonlyArray<BrowserContext>
}): Effect.fn.Return<ReadonlyArray<string>, string> {
  const own = A.map(contexts, (context) => {
    const server = serverOf(context)
    const id: unknown = P.isObject(server) ? Reflect.get(server, "_browserContextId") : undefined
    return P.isString(id)
      ? O.some(id)
      : O.map(
          A.findFirst(knownIds, (entry) => entry.context === context),
          (entry) => entry.id
        )
  })
  if (A.every(own, O.isSome)) return A.getSomes(own)
  const listed = yield* send({ session: root, method: "Target.getBrowserContexts" }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(BrowserContexts)),
    Effect.mapError(() => "Could not list the browser's contexts")
  )
  const fallback = O.orElse(O.fromUndefinedOr(listed.defaultBrowserContextId), () =>
    O.flatMap(
      A.findFirst(startupPages, (entry) => A.some(contexts, (context) => context === entry.context)),
      (entry) => O.fromUndefinedOr(entry.browserContextId)
    )
  )
  if (O.isNone(fallback)) return yield* Effect.fail("Could not identify the browser's own context")
  knownIds = A.appendAll(
    knownIds,
    A.flatMap(A.zip(contexts, own), ([context, id]) => (O.isNone(id) ? [{ context, id: fallback.value }] : []))
  )
  return A.map(
    own,
    O.getOrElse(() => fallback.value)
  )
})

// Give a completed install its judge when it has none yet, handing the judge any refusals held before it came.
const attachJudge = ({ install, judge }: { readonly install: Install; readonly judge: O.Option<Judge> }): void => {
  if (install.judge.pipe(MutableRef.get, O.isSome) || O.isNone(judge)) return
  MutableRef.set(install.judge, judge)
  const early = MutableRef.getAndSet(install.early, [])
  for (const refused of early) judge.value.onRefusal(refused)
}

// Join an install already running: once it holds the browser, admit these contexts too, run any offline setup, and
// give the install its judge if it has none, handing the judge the refusals made before it came.
const joinInstall = Effect.fnUntraced(function* (input: {
  readonly install: Install
  readonly judge: O.Option<Judge>
  readonly allowed: ReadonlyArray<string>
  readonly beforeOnline: Effect.Effect<void, string>
}): Effect.fn.Return<void, string> {
  const { install, judge, beforeOnline } = input
  // The waited install admits these contexts only once it holds the browser; until then they stay offline.
  yield* Deferred.await(install.done)
  MutableRef.update(install.allowed, (admitted) => A.appendAll(admitted, input.allowed))
  yield* beforeOnline
  attachJudge({ install, judge })
})

// Start the browser's one install. Fail closed: every request is refused with no judge while the install runs, and an
// install that fails for any reason closes the browser before anything goes online, failing every caller waiting on it.
const startInstall = Effect.fnUntraced(function* (input: {
  readonly connection: object
  readonly judge: O.Option<Judge>
  readonly root: object
  readonly contexts: ReadonlyArray<BrowserContext>
  readonly closeBrowser: Effect.Effect<void>
  readonly beforeOnline: Effect.Effect<void, string>
}): Effect.fn.Return<void, string> {
  const { root, contexts, closeBrowser, beforeOnline } = input
  const install: Install = {
    connection: input.connection,
    done: yield* Deferred.make<void, string>(),
    judge: MutableRef.make(O.none()),
    early: MutableRef.make<ReadonlyArray<Refused>>([]),
    allowed: MutableRef.make<ReadonlyArray<string>>([])
  }
  installs = A.append(installs, install)
  const installed = yield* Effect.exit(
    installHold({ install, root, contexts, closeBrowser, beforeOnline }).pipe(Effect.tapError(() => closeBrowser))
  )
  if (Exit.isSuccess(installed)) attachJudge({ install, judge: input.judge })
  yield* Deferred.done(install.done, installed)
  yield* installed
})

// Hold a browser: install once, then admit the contexts, set the judge if it has none, and put the contexts online
// when a judge was given. Fails closed: the browser is closed before any refusal is returned.
const holdWith = Effect.fnUntraced(function* (input: {
  readonly owner: Browser | BrowserContext
  readonly judge: O.Option<Judge>
  readonly beforeOnline: Effect.Effect<void, string>
}): Effect.fn.Return<void, string> {
  const { owner, judge, beforeOnline } = input
  const connection = yield* browserConnectionOf(owner)
  const contexts = "contexts" in owner ? owner.contexts() : [owner]
  const root: unknown = Reflect.get(connection, "rootSession")
  if (!isCdpSession(root)) return yield* Effect.fail("The browser has no DevTools root session")
  const closeBrowser = closeBrowserOf({ owner, root })
  // No window: the guard never takes an online browser offline, whose pages could send while that round trip runs. A
  // context that has been online, or was asked to be, refuses the install, and the browser is closed.
  const refuseOnline = Effect.gen(function* () {
    const wasOnline = A.filter(contexts, (context) => !heldOffline(context))
    if (!A.isReadonlyArrayNonEmpty(wasOnline)) return
    yield* closeBrowser
    return yield* Effect.fail(
      "The guard installs only on a browser launched offline, and " +
        wasOnline.length +
        " of its contexts had been online, or asked to go online; it was not installed, and the browser was closed"
    )
  })
  yield* refuseOnline
  yield* O.match(
    A.findFirst(installs, (entry) => entry.connection === connection),
    {
      onNone: () => startInstall({ connection, judge, root, contexts, closeBrowser, beforeOnline }),
      onSome: (running) =>
        contextIdsOf({ root, contexts }).pipe(
          Effect.tapError(() => closeBrowser),
          Effect.flatMap((allowed) => joinInstall({ install: running, judge, allowed, beforeOnline }))
        )
    }
  )
  // A context put online while this call waited is refused as well.
  yield* refuseOnline
  if (O.isNone(judge)) return
  judged = A.appendAll(judged, contexts)
  yield* Effect.forEach(
    contexts,
    (context) =>
      Effect.tryPromise({
        try: () => context.setOffline(false),
        catch: () => "Could not put the browser online once the guard held it"
      }),
    { discard: true, concurrency: 1 }
  )
})

/**
 * Hold every request of every target of a browser until the handler settles it, and refuse every worker's sockets
 *
 * **Details**
 *
 * The guard attaches to the browser itself over Playwright's own DevTools connection and enables the Fetch domain for
 * every request, so a page, a popup (`about:blank` included), a frame, and a dedicated, shared or service worker are
 * held alike. The handler settles each one: sends it, answers it in its server's place, or fails it. One the handler
 * fails on, or whose body cannot be read, is failed and handed to `onRefusal`. Every new target is attached to before
 * it runs (`waitForDebuggerOnStart`, flattened): a worker's socket and peer-connection constructors become refusals
 * ({@link refuseWorkerSockets}), its own new targets are attached to the same way, and only then is it resumed. A page,
 * frame or worker of a browser context the guard was not given is closed before it runs. A target the guard fails to
 * set up is closed; if it cannot be closed, the browser is. If the guard's session ends, the browser is closed. A
 * browser is intercepted once, however often this is called on it or its contexts; the first handler given is the one
 * that judges.
 *
 * The guard comes first. It installs only on contexts created offline and never online since, nor asked to be
 * ({@link nameOfflineContext}): taking an online browser offline is a round trip, and a page made while it runs can
 * still send. It refuses to install when the browser already has a page, frame or worker: a target that ran before
 * the Fetch domain held it may already be sending, and closing it does not take back a request it gave the network.
 * It fails closed: a refused or failed install, and a target that appears while the guard installs, close the browser
 * before anything goes online. Only once the guard holds every target with a handler do the contexts go online; a call
 * for another context of a browser whose install is running waits for that install first.
 *
 * **Gotchas**
 *
 * A page's WebSocket is not held here: no DevTools domain holds a socket's handshake or frames. The page layer is
 * Playwright's `routeWebSocket`, which `installReadGuard` installs on each context. A persistent context opens with a
 * blank page: launched offline, `openOwnedBrowser` refuses its sockets, names it, and seals the browser
 * ({@link sealBrowser}), which replaces it.
 *
 * @category programs
 */
export const holdBrowser = Effect.fn("Map.holdBrowser")(function* (input: {
  readonly owner: Browser | BrowserContext
  readonly handle: RequestHandler
  readonly onRefusal: (refused: Refused) => void
  /** Setup run while the browser is held offline, before any startup page is replaced or contexts go online. */
  readonly beforeOnline?: Effect.Effect<void, string>
}): Effect.fn.Return<void, string> {
  yield* holdWith({
    owner: input.owner,
    judge: O.some({ handle: input.handle, onRefusal: input.onRefusal }),
    beforeOnline: input.beforeOnline ?? Effect.void
  })
})

/**
 * Hold a browser launched offline at once, with no judge yet: every request of every target is refused, and its
 * contexts stay offline, until {@link holdBrowser} gives it a handler
 *
 * **Details**
 *
 * `openOwnedBrowser` seals the browser it launches before it hands out the context, so no context, page or worker of
 * that browser sends anything before interception is on. A context of the browser that the guard was not given, made
 * by Playwright or by a DevTools session, runs nothing: each of its targets is closed before it runs. The refusals
 * made before the handler are handed to the handler's `onRefusal` when it comes.
 *
 * @category programs
 */
export const sealBrowser = Effect.fn("Map.sealBrowser")(function* (
  context: BrowserContext
): Effect.fn.Return<void, string> {
  yield* holdWith({ owner: context, judge: O.none(), beforeOnline: Effect.void })
})

// A page or worker already running when the guard installs, other than the startup page it replaces, refuses it.
const refuseEarlyTargets = (input: {
  readonly running: ReadonlyArray<AttachedTarget>
  readonly startup: O.Option<AttachedTarget>
}): Effect.Effect<void, string> => {
  const startupId = O.map(input.startup, (page) => page.targetId)
  const early = A.filter(input.running, (info) => isGuardedTarget(info.type) && !O.contains(startupId, info.targetId))
  return A.isReadonlyArrayNonEmpty(early)
    ? Effect.fail(
        "The guard installs before any page or worker, and the browser already has " +
          A.join(
            A.map(early, (info) => info.type + " " + info.url),
            ", "
          ) +
          "; it was not installed, and the browser was closed"
      )
    : Effect.void
}

// The startup page is replaced only while it never navigated, framed a child, or kept its sockets.
const refuseUsedStartup = Effect.fnUntraced(function* (input: {
  readonly session: object
  readonly startup: O.Option<AttachedTarget>
  readonly closeBrowser: Effect.Effect<void>
}): Effect.fn.Return<void, string> {
  if (O.isNone(input.startup)) return
  const { targetId, url } = input.startup.value
  const seen = yield* neverNavigated({ session: input.session, targetId })
  const refused = startupRefusal({ url, ...seen })
  if (O.isNone(refused)) return
  yield* input.closeBrowser
  return yield* Effect.fail(refused.value)
})

// A blank page held from its start takes the startup page's place, so a headed window stays open.
const replaceStartupPage = Effect.fnUntraced(function* (input: {
  readonly session: object
  readonly startup: AttachedTarget
  readonly contexts: ReadonlyArray<BrowserContext>
  readonly closeBrowser: Effect.Effect<void>
}): Effect.fn.Return<void, string> {
  const { session, contexts, closeBrowser } = input
  const { targetId, browserContextId } = input.startup
  const before = A.flatMap(contexts, (context) => context.pages())
  yield* send({
    session,
    method: "Target.createTarget",
    params: { url: "about:blank", ...(browserContextId === undefined ? {} : { browserContextId }) }
  }).pipe(
    Effect.andThen(send({ session, method: "Target.closeTarget", params: { targetId } })),
    Effect.tapError(() => closeBrowser),
    Effect.mapError(() => "Could not replace the browser's startup page; the browser was closed")
  )
  // Playwright learns of the closed page and its replacement after Chrome does.
  yield* Effect.forEach(
    A.filter(before, (page) => !page.isClosed()),
    (page) =>
      Effect.tryPromise({
        try: () => page.waitForEvent("close", { timeout: 5000 }),
        catch: () => "The startup page did not close"
      }),
    { discard: true, concurrency: 1 }
  )
  yield* Effect.forEach(
    A.filter(contexts, (context) => !A.isReadonlyArrayNonEmpty(context.pages())),
    (context) =>
      Effect.tryPromise({
        try: () => context.waitForEvent("page", { timeout: 5000 }),
        catch: () => "The page that replaced the startup page did not open"
      }),
    { discard: true, concurrency: 1 }
  )
})

const ranBeforeMessage = (ranBefore: ReadonlyArray<string>): string =>
  "A target ran before the guard (" + A.join(ranBefore, ", ") + "); the browser was closed"

const holdError = (ranBefore: ReadonlyArray<string>): string =>
  A.isReadonlyArrayNonEmpty(ranBefore)
    ? ranBeforeMessage(ranBefore)
    : "Could not hold the browser's requests and targets; the browser was closed"

const installHold = Effect.fnUntraced(function* (input: {
  readonly install: Install
  readonly root: object
  readonly contexts: ReadonlyArray<BrowserContext>
  readonly closeBrowser: Effect.Effect<void>
  readonly beforeOnline: Effect.Effect<void, string>
}): Effect.fn.Return<void, string> {
  // The guard's callbacks run outside any fiber: each runs its work with this install's services.
  const services = yield* Effect.context<never>()
  const runFork = Effect.runForkWith(services)
  const { install, root, contexts, closeBrowser, beforeOnline } = input
  // Each refusal goes to the judge's `onRefusal`, or waits for the judge.
  const onRefusal = (refused: Refused): void =>
    install.judge.pipe(
      MutableRef.get,
      O.match({
        onNone: () => {
          MutableRef.update(install.early, A.append(refused))
        },
        onSome: (judge) => judge.onRefusal(refused)
      })
    )
  // A browser sealed with no judge yet refuses every request.
  const handle: RequestHandler = (request) =>
    install.judge.pipe(
      MutableRef.get,
      O.match({
        onNone: () => Effect.fail(noJudgeYet),
        onSome: (judge) => judge.handle(request)
      })
    )
  const { sessionId } = yield* send({ session: root, method: "Target.attachToBrowserTarget" }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(BrowserSession)),
    Effect.mapError(() => "Could not attach to the browser")
  )

  const held = Effect.fnUntraced(function* ({
    session,
    paused
  }: {
    readonly session: object
    readonly paused: RequestPaused
  }): Effect.fn.Return<HeldRequest, string> {
    const { requestId, request } = paused
    const body = yield* bodyOf({ session, paused })
    const settle = (answer: { readonly method: string; readonly params: object }) =>
      send({ session, method: answer.method, params: { requestId, ...answer.params } }).pipe(Effect.asVoid)
    return {
      url: request.url + (request.urlFragment ?? ""),
      method: request.method,
      headers: request.headers,
      body: O.getOrUndefined(body),
      resourceType: paused.resourceType ?? "Other",
      frameId: paused.frameId,
      redirected: paused.redirectedRequestId !== undefined,
      proceed: settle({ method: "Fetch.continueRequest", params: {} }),
      fulfill: (reply) =>
        settle({
          method: "Fetch.fulfillRequest",
          params: {
            responseCode: reply.status,
            responseHeaders: R.collect(reply.headers, (name, value) => ({ name, value })),
            body: Buffer.from(reply.body).toString("base64")
          }
        }),
      fail: (errorReason) => settle({ method: "Fetch.failRequest", params: { errorReason } })
    }
  })

  const onPaused =
    (session: object) =>
    (params: unknown): void => {
      const paused = decodePaused(params)
      // A request the guard cannot read stays held: it is never sent.
      if (O.isNone(paused)) return
      const { requestId, request } = paused.value
      runFork(
        held({ session, paused: paused.value }).pipe(
          Effect.flatMap(handle),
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
    // Chrome's own interface (an omnibox popup, a tab strip) runs no page of the mapped app and loads nothing the
    // Fetch domain does not hold: it is resumed as it is, and never closed, which could close the browser.
    if (!isGuardedTarget(type)) {
      runFork(
        send({ session: child, method: "Runtime.runIfWaitingForDebugger" }).pipe(
          Effect.ignore({ log: "Debug", message: "A target of Chrome's own interface did not wait to be resumed" })
        )
      )
      return
    }
    const steps = Effect.gen(function* () {
      if (isWorker(type)) {
        yield* guardWorker(child)
        heldWorkers = A.append(heldWorkers, targetId)
      }
      yield* send({
        session: child,
        method: "Target.setAutoAttach",
        params: parentAutoAttach
      })
      yield* send({ session: child, method: "Runtime.runIfWaitingForDebugger" })
    })
    runFork(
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
  // A document or worker that ran while the guard installed: the browser is closed, and the install fails.
  let ranBefore: ReadonlyArray<string> = []
  const startupId = MutableRef.make<O.Option<string>>(O.none())
  // A target attached to the guard: a held kind that ran before it closes the browser, the startup page waits to be
  // replaced, one of a context the guard was not given is closed, and every other is set up on its own child session.
  const onAttached = (input: { readonly self: object; readonly browser: object; readonly event: TargetAttached }) => {
    const { self, browser, event } = input
    const { targetId, type, url } = event.targetInfo
    const replaced = isStartupReplacement({ target: event.targetInfo, startup: MutableRef.get(startupId) })
    if (ranUnheld({ waitingForDebugger: event.waitingForDebugger, type, replaced })) {
      ranBefore = A.append(ranBefore, type + " " + url)
      onRefusal({ method: "TARGET", url, reason: "A " + type + " ran before the guard; the browser was closed" })
      runFork(closeBrowser)
      return
    }
    if (replaced) return
    if (outsideGivenContexts({ target: event.targetInfo, allowed: MutableRef.get(install.allowed) })) {
      onRefusal({ method: "TARGET", url, reason: unnamedContextReason(type) })
      runFork(
        send({ session: browser, method: "Target.closeTarget", params: { targetId } }).pipe(
          Effect.catch(() => closeBrowser)
        )
      )
      return
    }
    let child: unknown
    child = call({
      session: self,
      method: "createChildSession",
      args: [event.sessionId, listen(() => (P.isObject(child) ? child : undefined))]
    })
    if (P.isObject(child)) setUp({ browser, child, event })
  }
  const listen =
    (owning: () => object | undefined) =>
    (method: string, params: unknown): void => {
      const self = owning()
      const browser = session
      if (self === undefined || browser === undefined || method !== "Target.attachedToTarget") return
      O.map(decodeAttached(params), (event) => onAttached({ self, browser, event }))
    }
  const created = call({ session: root, method: "createChildSession", args: [sessionId, listen(() => session)] })
  if (!isCdpSession(created)) return yield* Effect.fail("Could not open the browser-wide session")
  session = created
  // The guard's session ending would leave the browser unguarded: the browser goes with it.
  listenTo({
    session: root,
    event: "Target.detachedFromTarget",
    listener: (params) => {
      if (O.exists(decodeDetached(params), (event) => event.sessionId === sessionId)) runFork(closeBrowser)
    }
  })
  // Hold every request browser-wide (with no judge yet, so every request is refused) before listing or inspecting
  // targets, so nothing can leave the browser during the install checks.
  listenTo({ session: created, event: "Fetch.requestPaused", listener: onPaused(created) })
  yield* send({
    session: created,
    method: "Fetch.enable",
    params: { patterns: [{ urlPattern: "*", requestStage: "Request" }] }
  }).pipe(
    Effect.tapError(() => closeBrowser),
    Effect.mapError(() => holdError(ranBefore))
  )
  const allowed = yield* contextIdsOf({ root, contexts })
  MutableRef.set(install.allowed, allowed)
  const running = yield* send({ session: root, method: "Target.getTargets" }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(TargetList)),
    Effect.mapError(() => "Could not list the browser's targets")
  )
  // The named startup page, if it is still a blank page that never navigated: the one target the guard replaces.
  const named = A.findFirst(startupPages, (entry) => A.some(contexts, (context) => context === entry.context))
  startupPages = A.filter(startupPages, (entry) => !A.some(contexts, (context) => context === entry.context))
  const startup = O.flatMap(named, (entry) =>
    A.findFirst(
      running.targetInfos,
      (info) => info.targetId === entry.targetId && isPage(info.type) && info.url === "about:blank"
    )
  )
  MutableRef.set(
    startupId,
    O.map(startup, (page) => page.targetId)
  )
  yield* refuseEarlyTargets({ running: running.targetInfos, startup })
  yield* refuseUsedStartup({ session: created, startup, closeBrowser })
  yield* send({
    session: created,
    method: "Target.setAutoAttach",
    params: { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }
  }).pipe(
    Effect.tapError(() => closeBrowser),
    Effect.mapError(() => holdError(ranBefore))
  )
  // Transfer ownership only after the guard is listening, while all contexts are still offline.
  yield* send({ session: root, method: "Target.setAutoAttach", params: parentAutoAttach }).pipe(
    Effect.mapError(() => holdError(ranBefore))
  )
  // Chrome reports the targets already running before it answers `setAutoAttach`.
  if (A.isReadonlyArrayNonEmpty(ranBefore)) return yield* Effect.fail(ranBeforeMessage(ranBefore))
  yield* beforeOnline
  if (O.isSome(startup)) yield* replaceStartupPage({ session: created, startup: startup.value, contexts, closeBrowser })
})

/**
 * Hold every request of every target of a browser until the judge releases it, and refuse every worker's sockets
 *
 * **Details**
 *
 * {@link holdBrowser} with a judge: a request the judge passes is sent as it is; any other is failed and handed to
 * `onRefusal`, and so is one the judge could not judge.
 *
 * @category programs
 */
export const interceptBrowser = Effect.fn("Map.interceptBrowser")(function* (input: {
  readonly owner: Browser | BrowserContext
  readonly judge: RequestJudge
  readonly onRefusal: (refused: Refused) => void
  /** Setup run while the browser is held offline, before any startup page is replaced or contexts go online. */
  readonly beforeOnline?: Effect.Effect<void, string>
}): Effect.fn.Return<void, string> {
  const { owner, judge, onRefusal, beforeOnline } = input
  yield* holdBrowser({
    owner,
    onRefusal,
    ...(beforeOnline === undefined ? {} : { beforeOnline }),
    handle: (held) =>
      judge({
        url: held.url,
        method: held.method,
        headers: held.headers,
        ...(held.body === undefined ? {} : { body: text.decode(held.body) })
      }).pipe(
        Effect.flatMap((decision) =>
          Decisions.guards.Pass(decision)
            ? held.proceed
            : Effect.fail(Decisions.guards.Refuse(decision) ? decision.reason : "Refused by the guard")
        )
      )
  })
})
