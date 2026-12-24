/**
 * A Better Auth hook written as an Effect. Better Auth calls a hook and awaits what it returns, so this file is where
 * an Effect leaves as a Promise: one of the Promise law's entry points, and the only one for hooks. A host's options
 * write no Promise.
 *
 * **Details**
 *
 * One `ManagedRuntime` per isolate holds the tracer, logger, and settings; each request enters a boundary around its
 * execution scope carrying its `Database` and ambient Effect context, so `hook`, `hookSync`, and
 * `hookBackgroundTask` run Effects inside the isolate runtime with the active request's database.
 *
 * The one thing not to break: a refusal must reject with Better Auth's own `APIError`, or Better Auth answers 500 where
 * the person should read why (a closed sign-up reads "FORBIDDEN" with its sentence).
 *
 * @packageDocumentation
 */

import { AsyncLocalStorage } from "node:async_hooks"

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Scheduler from "effect/Scheduler"
import * as S from "effect/Schema"

import type { DatabaseService as AuthDatabaseShape } from "@alchemy.run/better-auth/Database"
import { Database as AuthDatabase } from "@alchemy.run/better-auth/Database"
import type { BetterAuthApiError } from "@alchemy.run/better-auth/Errors"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import type { BetterAuthOptions } from "better-auth"
import { APIError } from "better-auth/api"

import { BetterAuthInvariant } from "./BetterAuth.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * A hook refused what Better Auth was about to do
 *
 * **Details**
 *
 * A hook refused what Better Auth was about to do (make an account for an email nobody invited). `message` is what
 * the person reads; Better Auth answers 403 with it.
 *
 * @see {@link HookRefused.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class HookRefused extends S.TaggedError<HookRefused, { readonly brand: unique symbol }>($I.id("HookRefused"))(
  "HookRefused",
  {
    message: S.String.pipe(S.annotateKey({ description: "What the person reads, in the app's own words" }))
  },
  { description: "A hook refused what Better Auth was about to do" }
) {
  static readonly is = S.is(this)
}

export declare namespace HookRefused {
  /**
   * The refusal's tag and message.
   *
   * @see {@link HookRefused} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "HookRefused"
    readonly message: string
  }
}

/**
 * Where Better Auth hands work it does after answering (rate-limit updates, cleanup), so the platform keeps it alive:
 * a Worker passes its `waitUntil`. Named here so a host's settings need not name a Promise.
 *
 * @category models
 */
export type AuthBackgroundTasks = NonNullable<NonNullable<BetterAuthOptions["advanced"]>["backgroundTasks"]>["handler"]

/**
 * The per-isolate runtime that runs Better Auth hooks, database hooks, outbound email callbacks, background tasks, and
 * SDK logs with the isolate's tracer, logger, and settings.
 *
 * @category models
 */
export type HookRuntime<R = never> = ManagedRuntime.ManagedRuntime<R, never>

/**
 * The per-request context bound while Better Auth handles one request, carrying that request's `Database`, ambient
 * Effect context, and isolate runtime runners without leaking service requirements into the storage slot.
 *
 * @category models
 */
export interface HookBoundary {
  readonly database: AuthDatabaseShape
  readonly requestContext: Context.Context<never>
  readonly runPromise: <A, E>(effect: Effect.Effect<A, E, never>) => Promise<A>
  readonly runSync: <A, E>(effect: Effect.Effect<A, E, never>) => A
}

/**
 * Hook runners bound to a typed isolate runtime so a callback can require both isolate services and the request's
 * `Database`.
 *
 * @category models
 */
export interface HookRunner<HR = never> {
  readonly hook: <A>(effect: Effect.Effect<A, HookRefused | APIError, HR | AuthDatabase>) => Promise<A>
  readonly hookSync: <A>(effect: Effect.Effect<A, never, HR | AuthDatabase>) => A
  readonly backgroundTask: (defer: AuthBackgroundTasks) => AuthBackgroundTasks
}

const hookStorage = new AsyncLocalStorage<HookBoundary>()

const fallbackRuntime: HookRuntime = ManagedRuntime.make(Layer.empty)

const absentDatabase: AuthDatabaseShape = {
  provider: "sqlite",
  runtime: Effect.die(
    BetterAuthInvariant.make({
      message: "A Better Auth hook asked for the request database outside a request boundary"
    })
  )
}

const mapRefusal = <A, R>(effect: Effect.Effect<A, HookRefused | APIError, R>): Effect.Effect<A, APIError, R> =>
  effect.pipe(
    // A refusal rejects the hook's Promise with Better Auth's own error, which it answers as a 403 with the sentence.
    Effect.mapError((refused) =>
      HookRefused.is(refused) ? new APIError("FORBIDDEN", { message: refused.message }) : refused
    )
  )

const withBoundaryServices = <A, E, R>(input: {
  readonly effect: Effect.Effect<A, E, R | AuthDatabase>
  readonly boundary: O.Option<HookBoundary>
}): Effect.Effect<A, E, Exclude<R, AuthDatabase>> =>
  O.match(input.boundary, {
    onNone: () => input.effect.pipe(Effect.provideService(AuthDatabase, absentDatabase)),
    onSome: (active) =>
      input.effect.pipe(
        Effect.provideService(AuthDatabase, active.database),
        Effect.provideContext(active.requestContext)
      )
  })

const boundScheduler = (input: {
  readonly base: Scheduler.Scheduler
  readonly boundary: HookBoundary
}): Scheduler.Scheduler => ({
  executionMode: input.base.executionMode,
  shouldYield: (fiber) => input.base.shouldYield(fiber),
  makeDispatcher: () => {
    const dispatcher = input.base.makeDispatcher()
    return {
      scheduleTask: (task, priority) => {
        dispatcher.scheduleTask(() => {
          hookStorage.run(input.boundary, task)
        }, priority)
      },
      flush: () => {
        hookStorage.run(input.boundary, () => {
          dispatcher.flush()
        })
      }
    }
  }
})

/**
 * Builds the per-isolate `HookRuntime` from the driver's ambient Effect context.
 *
 * **Details**
 *
 * `Layer.succeedContext(context)` holds already-built services whose lifecycles remain governed by the isolate or
 * test scope that built `context`, so the runtime stays usable when a Worker entry closes its startup scope after
 * returning a long-lived `fetch` handler.
 *
 * @category constructors
 */
export const makeHookRuntime = <R>(context: Context.Context<R>): HookRuntime<R> =>
  context.pipe(Layer.succeedContext, ManagedRuntime.make)

/**
 * Captures one request's database and ambient Effect context alongside the isolate's hook runtime for entry via
 * `withHookBoundary` or `withHookBoundaryEffect`.
 *
 * @category constructors
 */
export const makeHookBoundary = <HR>(input: {
  readonly runtime: HookRuntime<HR>
  readonly database: AuthDatabaseShape
  readonly requestContext: Context.Context<never>
}): HookBoundary => ({
  database: input.database,
  requestContext: input.requestContext,
  runPromise: (effect) => input.runtime.runPromise(effect),
  runSync: (effect) => input.runtime.runSync(effect)
})

/**
 * Builds typed `hook`, `hookSync`, and `backgroundTask` runners against a specific `HookRuntime` so hooks can require
 * both that runtime's isolate services and the active boundary's `Database`.
 *
 * @category constructors
 */
export const makeHookRunner = <HR>(runtime: HookRuntime<HR>): HookRunner<HR> => {
  const runHook = <A>(effect: Effect.Effect<A, HookRefused | APIError, HR | AuthDatabase>): Promise<A> =>
    runtime.runPromise(
      withBoundaryServices({ effect: mapRefusal(effect), boundary: O.fromUndefinedOr(hookStorage.getStore()) })
    )
  const runHookSync = <A>(effect: Effect.Effect<A, never, HR | AuthDatabase>): A =>
    runtime.runSync(withBoundaryServices({ effect, boundary: O.fromUndefinedOr(hookStorage.getStore()) }))
  const backgroundTask =
    (defer: AuthBackgroundTasks): AuthBackgroundTasks =>
    (promise) => {
      const tracked = Effect.promise(() => promise).pipe(Effect.withSpan("BetterAuth.backgroundTask"))
      const prepared = withBoundaryServices({ effect: tracked, boundary: O.fromUndefinedOr(hookStorage.getStore()) })
      defer(runtime.runPromise(prepared))
    }
  return { hook: runHook, hookSync: runHookSync, backgroundTask }
}

/**
 * Runs a synchronous or Promise-returning Better Auth call inside the given `HookBoundary`.
 *
 * @category combinators
 */
export const withHookBoundary = <A>(input: { readonly boundary: HookBoundary; readonly run: () => A }): A =>
  hookStorage.run(input.boundary, input.run)

/**
 * Runs an Effect inside the given `HookBoundary`, binding `AsyncLocalStorage` across yields and concurrent fibers via a
 * per-boundary scheduler wrapper.
 *
 * @category combinators
 */
export const withHookBoundaryEffect = <A, E, R>(input: {
  readonly boundary: HookBoundary
  readonly effect: Effect.Effect<A, E, R>
}): Effect.Effect<A, E, R> =>
  Effect.context<R>().pipe(
    Effect.flatMap((context) => {
      const baseScheduler = Context.get(context, Scheduler.Scheduler)
      const scheduler = boundScheduler({ base: baseScheduler, boundary: input.boundary })
      return Effect.callback<A, E>((resume) => {
        const fiber = hookStorage.run(input.boundary, () => Effect.runForkWith(context)(input.effect, { scheduler }))
        fiber.addObserver((exit) => {
          resume(exit)
        })
        return Fiber.interrupt(fiber)
      })
    })
  )

const isBoundaryEffect = (value: unknown): value is Effect.Effect<unknown, BetterAuthApiError, RuntimeContext> =>
  Effect.isEffect(value)

/**
 * Wraps every Effect-returning method on an `auth.api` proxy so each endpoint execution enters the active hook
 * boundary.
 *
 * @category combinators
 */
export const wrapApiWithHookBoundary = <Api extends object>(input: {
  readonly api: Api
  readonly enter: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}): Api => {
  const wrappers = MutableHashMap.empty<PropertyKey, (...args: ReadonlyArray<unknown>) => unknown>()
  return new Proxy(input.api, {
    get(target, prop, receiver) {
      const existing = MutableHashMap.get(wrappers, prop)
      if (O.isSome(existing)) return existing.value
      const value: unknown = Reflect.get(target, prop, receiver)
      if (!P.isFunction(value)) return value
      const wrapper = (...args: ReadonlyArray<unknown>): unknown => {
        const result: unknown = Reflect.apply(value, target, args)
        return isBoundaryEffect(result) ? input.enter(result) : result
      }
      MutableHashMap.set(wrappers, prop, wrapper)
      return wrapper
    }
  })
}

const prepareHook = <A>(effect: Effect.Effect<A, HookRefused | APIError, AuthDatabase>) => {
  const boundary = O.fromUndefinedOr(hookStorage.getStore())
  return { boundary, prepared: withBoundaryServices({ effect: mapRefusal(effect), boundary }) }
}

/**
 * Runs a hook for Better Auth: its value is what the hook answers, and a `HookRefused` rejects as Better Auth's
 * `APIError("FORBIDDEN")` with the same sentence. A plugin may also supply its own protocol error, such as a conflict
 * during a directory update.
 *
 * **Details**
 *
 * When invoked inside an active `HookBoundary`, runs on the isolate's `ManagedRuntime` with the request's ambient
 * Effect context and `Database`; outside a boundary, falls back to running standalone with no request database.
 *
 * **Example** (Passing an approved value through to Better Auth)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { hook } from "@beep/better-auth/Hooks"
 *
 * const approved = Effect.succeed({ emailVerified: true })
 * const user = await hook(approved)
 * user.emailVerified // => true
 * ```
 *
 * @category converting
 */
export const hook = <A>(effect: Effect.Effect<A, HookRefused | APIError, AuthDatabase>): Promise<A> => {
  const { boundary, prepared } = prepareHook(effect)
  if (O.isSome(boundary)) return boundary.value.runPromise(prepared)
  return Effect.runPromise(prepared)
}

/**
 * Runs a hook for Better Auth in a callback slot whose signature widens its return type to `unknown` even though
 * Better Auth awaits the returned Promise at runtime.
 *
 * **Details**
 *
 * Runs on the active `HookBoundary` with the same `HookRefused` translation as `hook`, keeping the Promise boundary
 * inside this entry point so callers pass an Effect without exposing a raw Promise to an `unknown` slot.
 *
 * @category converting
 */
export const hookAwaited = <A>(effect: Effect.Effect<A, HookRefused | APIError, AuthDatabase>): unknown => {
  const { boundary, prepared } = prepareHook(effect)
  if (O.isSome(boundary)) return boundary.value.runPromise(prepared)
  return Effect.runPromise(prepared)
}

/**
 * Runs a synchronous Effect callback for Better Auth (such as the SDK logger) on the active `HookBoundary` when inside
 * one, or standalone when outside a request boundary.
 *
 * @category converting
 */
export const hookSync = <A>(effect: Effect.Effect<A, never, AuthDatabase>): A =>
  O.fromUndefinedOr(hookStorage.getStore()).pipe(
    O.match({
      onNone: () => fallbackRuntime.runSync(withBoundaryServices({ effect, boundary: O.none() })),
      onSome: (boundary) => boundary.runSync(withBoundaryServices({ effect, boundary: O.some(boundary) }))
    })
  )

/**
 * Wraps Better Auth's background task defer handler (`waitUntil`) so post-response work enters a
 * `BetterAuth.backgroundTask` span on the active hook boundary before being deferred.
 *
 * @category combinators
 */
export const hookBackgroundTask =
  (defer: AuthBackgroundTasks): AuthBackgroundTasks =>
  (promise) => {
    const boundary = O.fromUndefinedOr(hookStorage.getStore())
    const tracked = Effect.promise(() => promise).pipe(Effect.withSpan("BetterAuth.backgroundTask"))
    const prepared = withBoundaryServices({ effect: tracked, boundary })
    if (O.isSome(boundary)) {
      defer(boundary.value.runPromise(prepared))
      return
    }
    defer(Effect.runPromise(prepared))
  }
