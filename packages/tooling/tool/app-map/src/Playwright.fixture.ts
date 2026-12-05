/**
 * Playwright Test's `test` with the target's guard on every browser context. A spec that `map test` runs imports
 * `test` and `expect` from `@beep/app-map/playwright`, never from `@playwright/test`.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodePath from "@effect/platform-node-shared/NodePath"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { expect, test as base } from "@playwright/test"
import type { APIRequestContext, BrowserContext, Page } from "playwright-core"

import type { Refused } from "./ReadGuard.task.ts"
import { installReadGuard } from "./ReadGuard.task.ts"
import type { Target } from "./Target.schema.ts"
import { readTarget } from "./TargetFile.task.ts"
import { TestRunJson, testRunVariable } from "./TestRun.schema.ts"
import { $I } from "./internal/identity.ts"

const runTarget = Effect.fn("Map.runTarget")(function* (): Effect.fn.Return<Target, string> {
  const encoded = yield* Config.String(testRunVariable).pipe(
    Effect.mapError(() => "Run specs with `bun run beep map test --target <file>`, which sets " + testRunVariable)
  )
  const run = yield* S.decodeEffect(TestRunJson)(encoded).pipe(Effect.mapError(() => "Invalid " + testRunVariable))
  const { target } = yield* readTarget(run.target).pipe(
    Effect.mapError((cause) => (typeof cause === "string" ? cause : "Could not read the target file")),
    Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))
  )
  return target
})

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
  "Routes are the mapping guard's: a spec may not add, remove or replace one. Drive the page instead."
)
const cdpRefused = refusal(
  "Chrome DevTools Protocol sessions are refused under the mapping guard: a target made through one has no route."
)

// Replace the named methods of one object with a refusal that cannot be deleted or replaced. The object stays usable
// otherwise. A page's `request` is its context's, so an object already locked is left as it is.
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
    if (!Object.hasOwn(owner, method) || Object.getOwnPropertyDescriptor(owner, method)?.configurable === true)
      Object.defineProperty(owner, method, {
        value: () => Promise.reject(refused),
        writable: false,
        configurable: false
      })
}
// Every method that sends a request. The context itself stays open, so its tracing and its close still work.
const sending = ["fetch", "get", "head", "post", "put", "patch", "delete"]
// A page's route runs before its context's, and a newer context route before the guard's.
const routing = ["route", "routeFromHAR", "routeWebSocket", "unroute", "unrouteAll"]

const lockPage = (page: Page): void => {
  lock({ owner: page, methods: routing, refused: routeRefused })
  lock({ owner: page.request, methods: sending, refused: apiRefused })
}
const lockContext = (context: BrowserContext): void => {
  lock({ owner: context, methods: routing, refused: routeRefused })
  lock({ owner: context, methods: ["newCDPSession"], refused: cdpRefused })
  lock({ owner: context.request, methods: sending, refused: apiRefused })
  for (const page of context.pages()) lockPage(page)
  context.on("page", lockPage)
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

// Without the hook no context could be guarded, so the worker stops before any test runs.
const instrumentationOf = (playwright: unknown): Effect.Effect<Instrumentation, string> => {
  const instrumentation =
    P.isObject(playwright) && P.hasProperty(playwright, "_instrumentation") ? playwright._instrumentation : undefined
  return isInstrumentation(instrumentation)
    ? Effect.succeed(instrumentation)
    : Effect.fail("This Playwright has no context hooks; the mapping guard cannot be installed")
}

/**
 * Playwright Test's `test`, every browser context of the worker guarded by the run's target before it is handed out
 *
 * **Details**
 *
 * The guard is installed on each browser context the worker makes, the test's own and any a spec opens itself
 * (`browser.newContext()`, `browser.newPage()`), before the context reaches the spec, and every context blocks
 * service workers. What would pass the guard is refused with {@link GuardBypassRefused}: a request from any API
 * request context (the `request` fixture, `context.request`, `page.request`, `playwright.request.newContext()`),
 * whose requests never pass a browser route; a route a spec adds or removes on a context or a page (a page's route
 * and a newer context route run before the guard's); and a Chrome DevTools Protocol session, through which a spec
 * could make a target that has no route. The requests the guard refused during a test are attached to
 * it as `guard-refusals.json` and named in an annotation, so the trace viewer and the report show them beside the
 * step that sent them.
 *
 * **Gotchas**
 *
 * A spec is code run in Node: a `fetch` of its own leaves no browser and meets no guard. The guard holds the browser,
 * not the spec's process.
 *
 * @category programs
 */
export const test = base.extend<{ readonly _guardRefusals: void }, { readonly _mapGuard: Array<Refused> }>({
  _mapGuard: [
    async ({ playwright, browser }, use) => {
      const target = await Effect.runPromise(runTarget())
      const instrumentation = await Effect.runPromise(instrumentationOf(playwright))
      const refusals: Array<Refused> = []
      // Every browser of the worker shares this prototype, the one a spec might launch itself included.
      lock({ owner: Object.getPrototypeOf(browser), methods: ["newBrowserCDPSession"], refused: cdpRefused })
      const hooks: ContextHooks = {
        // A service worker's requests leave no page, so no context may allow one, whatever a spec asks.
        runBeforeCreateBrowserContext: async (options) => {
          options.serviceWorkers = "block"
        },
        runAfterCreateBrowserContext: async (context) => {
          await Effect.runPromise(installReadGuard({ context, target, onRefusal: (refused) => refusals.push(refused) }))
          lockContext(context)
        },
        runAfterCreateRequestContext: async (request) => lock({ owner: request, methods: sending, refused: apiRefused })
      }
      instrumentation.addListener(hooks)
      await use(refusals)
      instrumentation.removeListener(hooks)
    },
    { scope: "worker", auto: true }
  ],
  _guardRefusals: [
    async ({ _mapGuard }, use, testInfo) => {
      const from = _mapGuard.length
      await use()
      const refusals = A.drop(_mapGuard, from)
      if (A.isReadonlyArrayNonEmpty(refusals)) {
        testInfo.annotations.push({ type: "guard", description: refusals.length + " requests refused by the guard" })
        await testInfo.attach("guard-refusals.json", {
          body: JSON.stringify(refusals, null, 2),
          contentType: "application/json"
        })
      }
    },
    { auto: true }
  ]
})

/**
 * Playwright Test's `expect`, from the same copy of the runner as {@link test}.
 *
 * @category programs
 */
export { expect }
