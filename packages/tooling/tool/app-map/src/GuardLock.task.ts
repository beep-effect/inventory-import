/**
 * The runtime lock of a guarded test worker, installed when the worker loads the configuration, before any spec
 * module is evaluated: every Playwright method and channel message that would send a request from Node, or take the
 * browser's guard off, is refused however it is reached, Node's own network is refused, and every browser the worker
 * opens is guarded browser-wide.
 *
 * @packageDocumentation
 */

import { createRequire, syncBuiltinESMExports } from "node:module"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { Browser, BrowserContext } from "playwright-core"

import type { Refused } from "./BrowserGuard.task.ts"
import { holdServerAccess, holdServerLaunch, interceptBrowser, nameOfflineContext } from "./BrowserGuard.task.ts"
import { installReadGuard, makeReadJudge } from "./ReadGuard.task.ts"
import type { Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"
import type { ContextHooks } from "./internal/locked.ts"
import { contextHooks, gatedMethod, refusingMethod } from "./internal/locked.ts"

/**
 * A Playwright call that would pass the mapping guard, refused before it did anything
 *
 * **Details**
 *
 * A spec called a Playwright method that would send a request past the guard, or take the guard off: nothing is sent
 *
 * @see {@link GuardBypassRefused.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class GuardBypassRefused extends S.TaggedError<GuardBypassRefused, { readonly brand: unique symbol }>(
  $I.id("GuardBypassRefused")
)(
  "GuardBypassRefused",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "What was refused and what to do instead" })) },
  { description: "A Playwright call that would pass the mapping guard, refused before it did anything" }
) {
  /** Whether a value is this refusal. */
  static readonly is = S.is(GuardBypassRefused)
}
export declare namespace GuardBypassRefused {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link GuardBypassRefused} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GuardBypassRefused"
    readonly message: string
  }
}

const refusal = (message: string) => GuardBypassRefused.make({ message })
const apiRefused = refusal(
  "API requests are refused under the mapping guard: they bypass the browser's routes. Drive the page instead."
)
const routeRefused = refusal(
  "Routes are the mapping guard's: a spec may not add, remove, replace or fetch one. Drive the page instead."
)
const cdpRefused = refusal(
  "Chrome DevTools Protocol sessions are refused under the mapping guard: a target made through one has no route."
)
const connectRefused = refusal(
  "Connecting to another browser is refused under the mapping guard: the worker's browser is the guarded one."
)
const bindingRefused = refusal(
  "Exposing a Node function to a page is refused under the mapping guard: the page could send through it."
)
const nodeRefused = refusal(
  "Node's own network is refused under the mapping guard: a request from Node meets no guard. Drive the page instead."
)

/**
 * The methods the lock replaces, by the class whose prototype holds them
 *
 * **Details**
 *
 * Each list names a class's own methods, so a method reached through `Object.getPrototypeOf` is the refusal too.
 * `BrowserContext.route` and `routeWebSocket` are not refusals: they run only while the guard installs itself on a
 * new context, and refuse at any other time.
 *
 * @category constants
 */
export const lockedMethods = {
  /** Every method that sends a request from Node, `_innerFetch` (which `fetch` and `Route.fetch` call) included. */
  APIRequestContext: ["fetch", "get", "head", "post", "put", "patch", "delete", "_innerFetch"],
  /** `fetch` sends from Node; `continue` can change the method and body of a held request. */
  Route: ["fetch", "continue"],
  /** A page's route runs before its context's; a binding hands the page a Node function. */
  Page: ["route", "routeFromHAR", "routeWebSocket", "unroute", "unrouteAll", "exposeBinding", "exposeFunction"],
  /** Removing a route removes the guard; a binding hands every page a Node function. */
  BrowserContext: ["routeFromHAR", "unroute", "unrouteAll", "newCDPSession", "exposeBinding", "exposeFunction"],
  /** A browser-wide session can make a target that has no route. */
  Browser: ["newBrowserCDPSession"],
  /** Another browser, or this one served out, is not the guarded one. */
  BrowserType: ["connect", "connectOverCDP", "launchServer"],
  /**
   * The private launcher behind `BrowserType.launchServer` (`_serverLauncher`), locked on its own class: it starts a
   * browser that no context hook of the worker reaches.
   */
  ServerLauncher: ["launchServer"]
} as const

/**
 * The channel messages the lock refuses, by the type of the object they are sent to
 *
 * **Details**
 *
 * A method is a wrapper over a message to Playwright's server, and a spec that reaches an object's `_channel` sends
 * the message without the method. These are refused at the connection, before the server sees them:
 * `BrowserContext.setWebSocketInterceptionPatterns` too, except while the guard installs itself on that context. Only the
 * socket guard can register its fixed document binding at installation. A
 * DevTools session opened before the lock sends nothing after it.
 *
 * @category constants
 */
export const refusedMessages = {
  APIRequestContext: ["fetch"],
  Route: ["continue"],
  Page: ["exposeBinding", "setNetworkInterceptionPatterns", "setWebSocketInterceptionPatterns"],
  BrowserContext: ["exposeBinding", "setNetworkInterceptionPatterns", "newCDPSession"],
  Browser: ["newBrowserCDPSession"],
  BrowserType: ["connectOverCDP"],
  LocalUtils: ["connect"],
  CDPSession: ["send", "detach"]
} as const

// The contexts whose guard is being installed right now: only they may call the context's `route` and
// `routeWebSocket`. Nothing outside this module can add one. Compared by reference: an effect hash set would hash a
// Playwright object by walking its whole client graph.
const installing = MutableRef.make<ReadonlyArray<object>>([])
const isInstalling = (context: unknown): boolean =>
  installing.pipe(
    MutableRef.get,
    A.some((entry) => entry === context)
  )

// Replace the named methods of one object with a refusal that cannot be deleted or replaced. A method already
// locked is left as it is, so locking twice is harmless.
const lock = ({
  owner,
  methods,
  refused
}: {
  readonly owner: object
  readonly methods: ReadonlyArray<string>
  readonly refused: GuardBypassRefused
}): void => {
  for (const method of methods)
    if (Object.getOwnPropertyDescriptor(owner, method)?.configurable === true)
      Object.defineProperty(owner, method, {
        value: refusingMethod(refused),
        writable: false,
        configurable: false
      })
}

// The guard's own `route` and `routeWebSocket`, open while it installs itself and refused at every other call.
const gate = ({
  owner,
  method
}: {
  readonly owner: object
  readonly method: "route" | "routeWebSocket" | "exposeBinding"
}): void => {
  const descriptor = Object.getOwnPropertyDescriptor(owner, method)
  const original: unknown = descriptor?.value
  if (descriptor?.configurable !== true || !P.isFunction(original)) return
  const opened = gatedMethod({
    original,
    admits: ({ self, args }) => isInstalling(self) && (method !== "exposeBinding" || args[0] === "__mapSocketRequest"),
    refused: () => (method === "exposeBinding" ? bindingRefused : routeRefused)
  })
  Object.defineProperty(owner, method, { value: opened, writable: false, configurable: false })
}

// Lock one Playwright object's class by its type, before any code outside the client holds the object.
const lockers: Record<string, (prototype: object) => void> = {
  APIRequestContext: (prototype) =>
    lock({ owner: prototype, methods: lockedMethods.APIRequestContext, refused: apiRefused }),
  Route: (prototype) => lock({ owner: prototype, methods: lockedMethods.Route, refused: routeRefused }),
  Page: (prototype) => {
    lock({
      owner: prototype,
      methods: ["route", "routeFromHAR", "routeWebSocket", "unroute", "unrouteAll"],
      refused: routeRefused
    })
    lock({ owner: prototype, methods: ["exposeBinding", "exposeFunction"], refused: bindingRefused })
  },
  BrowserContext: (prototype) => {
    gate({ owner: prototype, method: "route" })
    gate({ owner: prototype, method: "routeWebSocket" })
    lock({ owner: prototype, methods: ["routeFromHAR", "unroute", "unrouteAll"], refused: routeRefused })
    lock({ owner: prototype, methods: ["newCDPSession"], refused: cdpRefused })
    gate({ owner: prototype, method: "exposeBinding" })
    lock({ owner: prototype, methods: ["exposeFunction"], refused: bindingRefused })
  },
  Browser: (prototype) => lock({ owner: prototype, methods: lockedMethods.Browser, refused: cdpRefused }),
  BrowserType: (prototype) => lock({ owner: prototype, methods: lockedMethods.BrowserType, refused: connectRefused })
}

const typeOf = (object: unknown): O.Option<string> =>
  P.isObject(object) ? O.liftPredicate(Reflect.get(object, "_type"), P.isString) : O.none()

const lockObject = (object: unknown): void => {
  if (!P.isObject(object)) return
  const locker = O.flatMap(typeOf(object), (type) => R.get(lockers, type))
  if (O.isSome(locker)) locker.value(Object.getPrototypeOf(object))
  // A browser type's server launcher is a plain object, not a channel owner: its class is locked through its owner.
  const launcher: unknown = Reflect.get(object, "_serverLauncher")
  if (P.isObject(launcher))
    lock({ owner: Object.getPrototypeOf(launcher), methods: lockedMethods.ServerLauncher, refused: connectRefused })
}

// The same messages, looked up by a type read off an object at run time.
const refusedByType: R.ReadonlyRecord<string, ReadonlyArray<string>> = refusedMessages

const isRefusedMessage = (input: {
  readonly type: string
  readonly method: string
  readonly object: unknown
  readonly params: unknown
}): boolean =>
  input.type === "BrowserContext" &&
  (input.method === "setWebSocketInterceptionPatterns" ||
    (input.method === "exposeBinding" &&
      P.isObject(input.params) &&
      Reflect.get(input.params, "name") === "__mapSocketRequest"))
    ? !isInstalling(input.object)
    : O.exists(R.get(refusedByType, input.type), (methods) => A.contains(methods, input.method))

// The client connections already locked, compared by reference.
const lockedConnections = MutableRef.make<ReadonlyArray<object>>([])
// The browsers a locked connection made after it was locked: no DevTools session from before the lock reaches them.
// Compared by reference.
const lockedBrowsers = MutableRef.make<ReadonlyArray<object>>([])

/**
 * Whether a Playwright client (a browser type such as `chromium`) talks over a connection the guard locked
 *
 * **Details**
 *
 * Playwright Test's `playwright` fixture hands a worker's specs the client its runner loaded. A runner whose copy of
 * Playwright is not the one the guard locked, such as a nested copy of another version, would hand out an unlocked
 * client: the guarded fixture refuses such a worker.
 *
 * @category predicates
 */
export const isLockedClient = (client: unknown): boolean => {
  const connection: unknown = P.isObject(client) ? Reflect.get(client, "_connection") : undefined
  return (
    P.isObject(connection) &&
    lockedConnections.pipe(
      MutableRef.get,
      A.some((entry) => entry === connection)
    )
  )
}

/**
 * Lock one Playwright client connection: its server side is the guard's alone, each object it creates has its class
 * locked before any code holds it, and the messages of {@link refusedMessages} are refused before they are sent.
 */
// A client connection's hooks: how it makes an object, how it sends a message, and the objects it already holds.
interface ConnectionHooks {
  readonly create: Function
  readonly send: Function
  readonly existing: Iterable<unknown>
}

const hooksOf = (connection: object): O.Option<ConnectionHooks> => {
  const create: unknown = Reflect.get(connection, "_createRemoteObject")
  const send: unknown = Reflect.get(connection, "onmessage")
  const objects: unknown = Reflect.get(connection, "_objects")
  const values: unknown = P.isObject(objects) ? Reflect.get(objects, "values") : undefined
  const existing: unknown = P.isFunction(values) ? Reflect.apply(values, objects, []) : undefined
  return P.isFunction(create) && P.isFunction(send) && P.isIterable(existing)
    ? O.some({ create, send, existing })
    : O.none()
}

// Each object's type, by its id, as it was when the object was made: a spec cannot change what a message is for.
type ObjectTypes = MutableHashMap.MutableHashMap<string, { readonly type: string; readonly object: object }>

const remember = ({ types, object }: { readonly types: ObjectTypes; readonly object: unknown }): void => {
  if (!P.isObject(object)) return
  const guid: unknown = Reflect.get(object, "_guid")
  const type = typeOf(object)
  if (P.isString(guid) && O.isSome(type)) MutableHashMap.set(types, guid, { type: type.value, object })
}

// The connection locks each object it makes as it makes it, remembers its type, and records each browser.
const lockCreate = (input: { readonly connection: object; readonly create: Function; readonly types: ObjectTypes }) => {
  const { create, types } = input
  Object.defineProperty(input.connection, "_createRemoteObject", {
    value: function (this: unknown, ...args: ReadonlyArray<unknown>): unknown {
      const object: unknown = Reflect.apply(create, this, args)
      lockObject(object)
      remember({ types, object })
      if (P.isObject(object) && O.exists(typeOf(object), (type) => type === "Browser"))
        MutableRef.update(lockedBrowsers, A.append(object))
      return object
    },
    writable: false,
    configurable: false
  })
}

// The refused message a client message is, judged by its object's type as it was made.
const refusedMessage = ({
  types,
  message
}: {
  readonly types: ObjectTypes
  readonly message: unknown
}): O.Option<string> => {
  const guid: unknown = P.isObject(message) ? Reflect.get(message, "guid") : undefined
  const params: unknown = P.isObject(message) ? Reflect.get(message, "params") : undefined
  const method: unknown = P.isObject(message) ? Reflect.get(message, "method") : undefined
  if (!P.isString(guid) || !P.isString(method)) return O.none()
  return MutableHashMap.get(types, guid).pipe(
    O.filter((known) => isRefusedMessage({ type: known.type, method, params, object: known.object })),
    O.map((known) => known.type + "." + method)
  )
}

// The connection refuses, before it sends, each message that would send past the guard.
const lockSend = (input: { readonly connection: object; readonly send: Function; readonly types: ObjectTypes }) => {
  const { send, types } = input
  Object.defineProperty(input.connection, "onmessage", {
    value: function (this: unknown, message: unknown): unknown {
      const refused = refusedMessage({ types, message })
      if (O.isSome(refused))
        return refusal("The mapping guard refuses " + refused.value + ": it would send past the guard.").pipe(
          Result.fail,
          Result.getOrThrow
        )
      return Reflect.apply(send, this, [message])
    },
    writable: false,
    configurable: false
  })
}

const lockConnection = (connection: object): Effect.Effect<void, string> => {
  if (
    lockedConnections.pipe(
      MutableRef.get,
      A.some((entry) => entry === connection)
    )
  )
    return Effect.void
  const hooks = hooksOf(connection)
  if (O.isNone(hooks))
    return Effect.fail("This Playwright's client connection has no hooks; the mapping guard cannot be installed")
  const { create, send, existing } = hooks.value
  MutableRef.update(lockedConnections, A.append(connection))
  holdServerAccess(connection)
  holdServerLaunch({ connection, refused: connectRefused })
  const types: ObjectTypes = MutableHashMap.empty()
  for (const object of existing) {
    lockObject(object)
    remember({ types, object })
  }
  lockCreate({ connection, create, types })
  lockSend({ connection, send, types })
  return Effect.void
}

const require = createRequire(import.meta.url)

// Replace one function of a Node module, or of the global scope, with a refusal that cannot be deleted or replaced.
const refuseNode = (input: { readonly owner: object; readonly names: ReadonlyArray<string> }): void => {
  for (const name of input.names)
    if (Object.getOwnPropertyDescriptor(input.owner, name)?.configurable === true)
      Object.defineProperty(input.owner, name, {
        value: () => nodeRefused.pipe(Result.fail, Result.getOrThrow),
        writable: false,
        configurable: false
      })
}

/**
 * Refuse Node's own network in this process: `fetch`, `WebSocket` and `EventSource`, every way the `net`, `tls`,
 * `http`, `https`, `http2` and `dgram` modules open a connection, and a worker thread (a fresh global scope)
 *
 * **Details**
 *
 * The modules' named exports are synchronised (`syncBuiltinESMExports`), so `import { request } from "node:http"`
 * is the refusal too. Only the processes of a test run are locked: they speak to each other and to the browser over
 * pipes, never a socket.
 *
 * **Gotchas**
 *
 * `child_process` stays open, since the runner starts its workers and a worker its browser through it; so do
 * `process.binding` and native addons. The spec check refuses every one of them by name.
 *
 * @category programs
 */
export const lockNodeNetwork = (): void => {
  refuseNode({ owner: globalThis, names: ["fetch", "WebSocket", "EventSource", "WebSocketStream"] })
  const net: object = require("node:net")
  const socket: unknown = Reflect.get(net, "Socket")
  if (P.isFunction(socket)) refuseNode({ owner: socket.prototype, names: ["connect"] })
  refuseNode({ owner: net, names: ["connect", "createConnection"] })
  refuseNode({ owner: require("node:tls"), names: ["connect"] })
  refuseNode({ owner: require("node:http"), names: ["request", "get"] })
  refuseNode({ owner: require("node:https"), names: ["request", "get"] })
  refuseNode({ owner: require("node:http2"), names: ["connect"] })
  refuseNode({ owner: require("node:dgram"), names: ["createSocket"] })
  refuseNode({ owner: require("node:worker_threads"), names: ["Worker"] })
  syncBuiltinESMExports()
}

interface Instrumentation {
  readonly addListener: (hooks: ContextHooks) => void
  readonly removeListener: (hooks: ContextHooks) => void
}
// The instrumentation is a Proxy with no `has` trap, so its methods are read, never tested with `in`.
const isInstrumentation = (value: unknown): value is Instrumentation =>
  P.isObject(value) &&
  P.isFunction(Reflect.get(value, "addListener")) &&
  P.isFunction(Reflect.get(value, "removeListener"))

/**
 * Lock the Playwright client an object belongs to, and guard every browser context it makes from now on
 *
 * **Details**
 *
 * The client's connection is locked (each object's class as it is created, the messages of {@link refusedMessages},
 * the server side kept for the guard), and each new context blocks service workers and gets the target's read guard
 * (`installReadGuard`: its browser intercepted browser-wide, its pages' sockets refused) before it is handed out.
 * The returned function's effect stops guarding new contexts; the locks last as long as the process.
 *
 * @category programs
 */
export const guardClient = Effect.fn("Map.guardClient")(function* (input: {
  readonly client: object
  readonly target: Target
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<() => Effect.Effect<void>, string> {
  const { client, target, onRefusal } = input
  const connection: unknown = Reflect.get(client, "_connection")
  const instrumentation: unknown = Reflect.get(client, "_instrumentation")
  if (!P.isObject(connection) || !isInstrumentation(instrumentation))
    return yield* Effect.fail("This Playwright has no context hooks; the mapping guard cannot be installed")
  yield* lockConnection(connection)
  const services = yield* Effect.context<never>()
  const install = (context: BrowserContext) =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        MutableRef.update(installing, A.append(context))
      }),
      () => installReadGuard({ context, target, onRefusal }),
      () =>
        Effect.sync(() => {
          MutableRef.update(
            installing,
            A.filter((entry) => entry !== context)
          )
        })
    )
  const hooks = contextHooks({
    services,
    // A service worker's requests leave no page, so no context may allow one, whatever a spec asks.
    // Every context is made offline, whatever a spec asks, so the guard installs with no window: it puts the context
    // online once it holds the browser.
    before: (options) =>
      Effect.sync(() => {
        options.serviceWorkers = "block"
        options.offline = true
      }),
    after: (context) => Effect.sync(() => nameOfflineContext(context)).pipe(Effect.andThen(install(context)))
  })
  instrumentation.addListener(hooks)
  return () => Effect.sync(() => instrumentation.removeListener(hooks))
})

/**
 * The guard's refusal of a browser launched before its client was locked
 *
 * @category constants
 */
export const unlockedBrowser =
  "The guard installs only on a browser launched through the locked client: a DevTools session opened before the " +
  "lock could reach the browser's own default context. It was not installed, and the browser was closed"

/**
 * The guard's refusal of a browser with no context launched offline, such as one `chromium.launch` made
 *
 * @category constants
 */
export const noOfflineContext =
  "The guard installs only on a browser with a context launched offline: this one has none, and Chrome's own default " +
  "context is never launched offline. It was not installed, and the browser was closed"

/**
 * Lock a browser's Playwright client, guard every context it makes, and intercept the browser at once
 *
 * **Details**
 *
 * {@link guardClient} on the browser's client, and the browser intercepted browser-wide now (`interceptBrowser`),
 * so a target made before any context is held too. A test worker calls {@link guardTestProcess} instead, before any spec
 * is loaded.
 *
 * Only a browser launched through a client already locked is guarded. Chrome's own default context cannot be launched
 * offline, so on a browser made before the lock a DevTools session from before it could make a page there that sends
 * before the guard holds it. Any other browser is closed and refused, and nothing is locked.
 *
 * A browser launched through the locked client with `chromium.launch` has no Playwright context, and its own default
 * context is never launched offline: a page there could send before the guard holds it. Such a browser is closed and
 * refused with {@link noOfflineContext}; launch it with `launchPersistentContext` and `offline: true` instead. On a
 * browser the guard holds, a page, frame or worker of any context the guard was not given is closed before it runs.
 *
 * @category programs
 */
export const guardBrowser = Effect.fn("Map.guardBrowser")(function* (input: {
  readonly browser: Browser
  readonly target: Target
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<() => Effect.Effect<void>, string> {
  const { browser, target, onRefusal } = input
  const refusal = lockedBrowsers.pipe(
    MutableRef.get,
    A.some((entry) => entry === browser)
  )
    ? A.isReadonlyArrayNonEmpty(browser.contexts())
      ? O.none()
      : O.some(noOfflineContext)
    : O.some(unlockedBrowser)
  if (O.isSome(refusal)) {
    yield* Effect.tryPromise({ try: () => browser.close(), catch: () => "The refused browser did not close" }).pipe(
      Effect.ignore({ log: "Warn", message: "The refused browser did not close" })
    )
    return yield* Effect.fail(refusal.value)
  }
  const stop = yield* guardClient({ client: browser, target, onRefusal })
  yield* interceptBrowser({ owner: browser, judge: yield* makeReadJudge(target), onRefusal })
  return stop
})

const registryKey = Symbol.for("@beep/app-map/guard")

/**
 * The guard of a test worker, as the fixture reads it: the requests refused so far
 *
 * @category models
 */
export interface WorkerGuard {
  /** The requests refused so far, in the order they were refused. */
  readonly refused: () => ReadonlyArray<Refused>
}
const isWorkerGuard = (value: unknown): value is WorkerGuard =>
  P.isObject(value) && P.isFunction(Reflect.get(value, "refused"))

/**
 * The test worker's guard, when the configuration installed it
 *
 * @category getters
 */
export const workerGuard = (): O.Option<WorkerGuard> =>
  O.liftPredicate(Reflect.get(globalThis, registryKey), isWorkerGuard)

/**
 * Guard a process of a test run before any spec module is evaluated: Node's network refused, the Playwright client
 * locked, and every context it makes guarded
 *
 * **Details**
 *
 * Playwright Test's runner, its loader and each worker load the configuration before they load a spec file (the
 * runner and the loader evaluate each spec module to list its tests, a worker to run them), so the configuration
 * calls this in each ({@link lockNodeNetwork}, then {@link guardClient} on the process's Playwright client); no spec
 * module can hold a reference from before the lock. The refusals are kept where the fixture reads them
 * ({@link workerGuard}), whichever copy of this module it loaded.
 *
 * @category programs
 */
export const guardTestProcess = Effect.fn("Map.guardTestProcess")(function* (input: {
  readonly clients: ReadonlyArray<object>
  readonly target: Target
}): Effect.fn.Return<void, string> {
  if (O.isSome(workerGuard())) return
  const refusals = MutableRef.make<ReadonlyArray<Refused>>([])
  const registry: WorkerGuard = { refused: () => MutableRef.get(refusals) }
  lockNodeNetwork()
  // Each copy of Playwright once: two clients on one connection share its context hooks, which install the guard.
  const distinct = A.dedupeWith(
    input.clients,
    (first, second) => Reflect.get(first, "_connection") === Reflect.get(second, "_connection")
  )
  yield* Effect.forEach(
    distinct,
    (client) =>
      guardClient({
        client,
        target: input.target,
        onRefusal: (refused) => MutableRef.update(refusals, A.append(refused))
      }),
    { discard: true, concurrency: 1 }
  )
  Object.defineProperty(globalThis, registryKey, { value: registry, writable: false, configurable: false })
})
