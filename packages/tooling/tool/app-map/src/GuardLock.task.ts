/**
 * The runtime lock of a guarded test worker: every Playwright method that would send a request from Node, or take the
 * browser's guard off, is replaced on its class's prototype by a refusal, once, before a spec runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { APIRequestContext, Browser, BrowserContext, Page, Route } from "playwright-core"

import type { Refused } from "./ReadGuard.task.ts"
import { installReadGuard } from "./ReadGuard.task.ts"
import type { Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A spec called a Playwright method that would send a request past the guard, or take the guard off: nothing is sent
 *
 * @category errors
 */
export class GuardBypassRefused extends S.TaggedError<GuardBypassRefused, { readonly brand: unique symbol }>(
  $I.id("GuardBypassRefused")
)(
  "GuardBypassRefused",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "What was refused and what to do instead" })) },
  { description: "A Playwright call that would pass the mapping guard, refused before it did anything" }
) {}
export declare namespace GuardBypassRefused {
  /**
   * Fields carried by the encoded representation.
   *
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
  /** `fetch` sends from Node; `continue` can change the method and body of a read the guard released. */
  Route: ["fetch", "continue"],
  /** A page's route runs before its context's, so a page may hold none. */
  Page: ["route", "routeFromHAR", "routeWebSocket", "unroute", "unrouteAll"],
  /** A newer context route runs before the guard's; removing a route removes the guard. */
  BrowserContext: ["routeFromHAR", "unroute", "unrouteAll", "newCDPSession"],
  /** A browser-wide session can make a target that has no route. */
  Browser: ["newBrowserCDPSession"],
  /** Another browser, or this one served out, is not the guarded one. */
  BrowserType: ["connect", "connectOverCDP", "launchServer"]
} as const

// The contexts whose guard is being installed right now: only they may call the context's `route` and
// `routeWebSocket`. Nothing outside this module can add one. Compared by reference: an effect hash set would hash a
// Playwright object by walking its whole client graph.
let installing: ReadonlyArray<object> = []
const isInstalling = (context: unknown): boolean => A.some(installing, (entry) => entry === context)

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
        value: () => Promise.reject(refused),
        writable: false,
        configurable: false
      })
}

const lockRoute = (route: Route): void =>
  lock({ owner: Object.getPrototypeOf(route), methods: lockedMethods.Route, refused: routeRefused })

// The guard's own `route` and `routeWebSocket`, open while it installs itself and refused at every other call. The
// first request the guard routes hands it a Route, whose prototype is locked before the guard judges it: no spec
// can hold a Route before then, since it can add no route of its own.
const gate = ({ owner, method }: { readonly owner: object; readonly method: "route" | "routeWebSocket" }): void => {
  const descriptor = Object.getOwnPropertyDescriptor(owner, method)
  const original: unknown = descriptor?.value
  if (descriptor?.configurable !== true || !P.isFunction(original)) return
  const opened = function (this: unknown, ...args: Array<unknown>): unknown {
    if (!isInstalling(this)) return Promise.reject(routeRefused)
    const handler = args[1]
    if (method === "route" && P.isFunction(handler))
      args[1] = (route: Route, ...rest: Array<unknown>): unknown => {
        lockRoute(route)
        return Reflect.apply(handler, undefined, [route, ...rest])
      }
    return Reflect.apply(original, this, args)
  }
  Object.defineProperty(owner, method, { value: opened, writable: false, configurable: false })
}

const lockRequest = (request: APIRequestContext): void =>
  lock({ owner: Object.getPrototypeOf(request), methods: lockedMethods.APIRequestContext, refused: apiRefused })

const lockPage = (page: Page): void =>
  lock({ owner: Object.getPrototypeOf(page), methods: lockedMethods.Page, refused: routeRefused })

const lockContext = (context: BrowserContext): void => {
  const prototype = Object.getPrototypeOf(context)
  gate({ owner: prototype, method: "route" })
  gate({ owner: prototype, method: "routeWebSocket" })
  lock({ owner: prototype, methods: ["routeFromHAR", "unroute", "unrouteAll"], refused: routeRefused })
  lock({ owner: prototype, methods: ["newCDPSession"], refused: cdpRefused })
  lockRequest(context.request)
  for (const page of context.pages()) lockPage(page)
  context.on("page", lockPage)
}

const lockBrowser = (browser: Browser): void => {
  lock({ owner: Object.getPrototypeOf(browser), methods: lockedMethods.Browser, refused: cdpRefused })
  lock({
    owner: Object.getPrototypeOf(browser.browserType()),
    methods: lockedMethods.BrowserType,
    refused: connectRefused
  })
}

/**
 * The hooks Playwright's client calls around every context it makes. Playwright Test registers its own the same
 * way (trace recording); the shape is not part of Playwright's published types.
 */
interface ContextHooks {
  readonly runBeforeCreateBrowserContext: (options: Record<string, unknown>) => Promise<void>
  readonly runAfterCreateBrowserContext: (context: BrowserContext) => Promise<void>
  readonly runAfterCreateRequestContext: (request: APIRequestContext) => Promise<void>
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

// Every object of one Playwright client shares its instrumentation; without it no context could be guarded.
const instrumentationOf = (browser: Browser): Effect.Effect<Instrumentation, string> => {
  const instrumentation: unknown = Reflect.get(browser, "_instrumentation")
  return isInstrumentation(instrumentation)
    ? Effect.succeed(instrumentation)
    : Effect.fail("This Playwright has no context hooks; the mapping guard cannot be installed")
}

/**
 * Guard every browser context the browser's Playwright client makes from now on, and lock what would pass the guard
 *
 * **Details**
 *
 * Each new context blocks service workers and has the target's guard installed before it is handed out, and the
 * methods of {@link lockedMethods} are replaced on their prototypes by a refusal ({@link GuardBypassRefused}) that
 * cannot be deleted or replaced, so they refuse however they are reached. The browser's and the browser type's are
 * locked at once, the request context's and the context's when the first context or request context is made, a
 * page's when the first page opens, and a route's when the guard routes its first request: no spec can hold one of
 * those before. The locks last as long as the process; the returned effect stops guarding new contexts.
 *
 * **Gotchas**
 *
 * The lock holds Playwright's public methods and `_innerFetch`. A spec that can name Playwright's private fields
 * (`_channel`, `_connection`, `_routes`) still reaches the protocol under them; the spec check refuses every
 * `_`-prefixed name.
 *
 * @category programs
 */
export const guardBrowser = Effect.fn("Map.guardBrowser")(function* (input: {
  readonly browser: Browser
  readonly target: Target
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<Effect.Effect<void>, string> {
  const { browser, target, onRefusal } = input
  const instrumentation = yield* instrumentationOf(browser)
  lockBrowser(browser)
  const install = (context: BrowserContext) =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        lockContext(context)
        installing = A.append(installing, context)
      }),
      () => installReadGuard({ context, target, onRefusal }),
      () =>
        Effect.sync(() => {
          installing = A.filter(installing, (entry) => entry !== context)
        })
    )
  const hooks: ContextHooks = {
    // A service worker's requests leave no page, so no context may allow one, whatever a spec asks.
    runBeforeCreateBrowserContext: async (options) => {
      options.serviceWorkers = "block"
    },
    runAfterCreateBrowserContext: (context) => Effect.runPromise(install(context)),
    runAfterCreateRequestContext: async (request) => lockRequest(request)
  }
  instrumentation.addListener(hooks)
  return Effect.sync(() => instrumentation.removeListener(hooks))
})
