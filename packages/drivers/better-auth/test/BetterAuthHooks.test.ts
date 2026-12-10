/**
 * A hook written as an Effect answers Better Auth with its value, and its refusal is the `APIError` Better Auth turns
 * into a 403 with the same sentence: any other rejection would reach the person as a 500.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"

import type { DatabaseService as DatabaseShape } from "@alchemy.run/better-auth/Database"
import { Database } from "@alchemy.run/better-auth/Database"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { APIError } from "better-auth/api"
import { emailOTP } from "better-auth/plugins/email-otp"

import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import {
  HookRefused,
  hook,
  hookBackgroundTask,
  hookSync,
  makeHookBoundary,
  makeHookRunner,
  makeHookRuntime,
  withHookBoundary,
  withHookBoundaryEffect
} from "@beep/better-auth/Hooks"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../src/internal/identity.ts"

class HookRejection extends S.TaggedError<HookRejection, { readonly brand: unique symbol }>($I.id("HookRejection"))(
  "HookRejection",
  { cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The original rejected value" })) },
  { description: "The rejection captured from a Better Auth hook" }
) {}

interface GreetingShape {
  readonly hello: string
}

class Greeting extends Context.Service<Greeting, GreetingShape>()($I.id("Greeting")) {}

const greetingLayer = (value: string) =>
  Layer.sync(Greeting, () => {
    const hello: GreetingShape["hello"] = value
    return Greeting.of({ hello })
  })

const makeSpanRecorder = () => {
  const spans: Array<Tracer.NativeSpan> = []
  const tracerLayer = Layer.succeed(
    Tracer.Tracer,
    Tracer.make({
      span: (options) => {
        const span = new Tracer.NativeSpan(options)
        spans.push(span)
        return span
      }
    })
  )
  return { spans, tracerLayer }
}

const emptyStore = () => ({ user: [], session: [], account: [], verification: [] })

const verifiedAda = {
  id: "user_ada",
  name: "Ada Lovelace",
  email: "ada@example.test",
  emailVerified: true,
  createdAt: DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc),
  updatedAt: DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)
}

describe("a Better Auth hook as an Effect", () => {
  it.effect(
    "answers with the Effect's value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answer = yield* Effect.promise(() => hook(Effect.succeed({ data: { name: "Dana" } })))
      expect(answer).toEqual({ data: { name: "Dana" } })
    })
  )

  it.effect(
    "rejects a refusal as Better Auth's FORBIDDEN with the sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refusal = HookRefused.make({ message: "New accounts are closed." })
      const { cause: rejected } = yield* Effect.flip(
        Effect.tryPromise({
          try: () => hook(refusal.pipe(Effect.fail)),
          catch: (cause) => HookRejection.make({ cause })
        })
      )
      expect(rejected).toBeInstanceOf(APIError)
      expect(rejected).toMatchObject({ status: "FORBIDDEN", statusCode: 403, message: "New accounts are closed." })
    })
  )
})

describe("the per-isolate hook runtime and request boundary", () => {
  it.effect(
    "runs hooks on the isolate ManagedRuntime with the boundary Database, Tracer parent, and Logger",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { spans, tracerLayer } = makeSpanRecorder()
      const logged = A.empty<readonly [string, unknown]>()
      const logger = Logger.make(({ logLevel, message }) => {
        logged.push([logLevel, message])
      })
      const adapterA = memoryAdapter(emptyStore())
      const dbA: DatabaseShape = { provider: "sqlite", runtime: Effect.succeed(adapterA) }
      const isolateContext = yield* Layer.mergeAll(greetingLayer("hi"), tracerLayer, Logger.layer([logger])).pipe(
        Layer.build
      )
      const runtime = makeHookRuntime(isolateContext)
      const runner = makeHookRunner(runtime)
      const answer = yield* Effect.withSpan("HookParent")(
        Effect.gen(function* () {
          const requestContext = yield* Effect.context<never>()
          const boundary = makeHookBoundary({ runtime, database: dbA, requestContext })
          return yield* withHookBoundaryEffect({
            boundary,
            effect: Effect.promise(() =>
              runner.hook(
                Effect.gen(function* () {
                  const greeting = yield* Greeting
                  const database = yield* Database
                  const resolved = yield* Layer.build(RuntimeContext.phantom).pipe(
                    Effect.flatMap((runtimeContext) => database.runtime.pipe(Effect.provideContext(runtimeContext))),
                    Effect.scoped
                  )
                  yield* Effect.logInfo("inside hook")
                  return { hello: greeting.hello, provider: database.provider, resolved }
                }).pipe(Effect.withSpan("HookChild"))
              )
            )
          })
        })
      ).pipe(Effect.provideContext(isolateContext))
      expect(answer.hello).toBe("hi")
      expect(answer.provider).toBe("sqlite")
      expect(answer.resolved).toBe(adapterA)
      expect(logged).toContainEqual(["Info", ["inside hook"]])
      const childSpan = yield* A.findFirst(spans, (span) => span.name === "HookChild").pipe(
        Effect.fromOption,
        Effect.orDie
      )
      const childParent = yield* childSpan.parent.pipe(Effect.fromOption, Effect.orDie)
      assertTrue(P.hasProperty(childParent, "name"))
      expect(childParent.name).toBe("HookParent")
    }, Effect.scoped)
  )

  it.effect(
    "isolates concurrent request databases across async boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const adapterA = memoryAdapter(emptyStore())
      const adapterB = memoryAdapter(emptyStore())
      const dbA: DatabaseShape = { provider: "sqlite", runtime: Effect.succeed(adapterA) }
      const dbB: DatabaseShape = { provider: "postgres", runtime: Effect.succeed(adapterB) }
      const runtime = makeHookRuntime(Context.empty())
      const runner = makeHookRunner(runtime)
      const startedA = yield* Deferred.make<boolean>()
      const releaseA = yield* Deferred.make<boolean>()
      const readDatabase = Effect.fnUntraced(function* (input: {
        readonly database: DatabaseShape
        readonly interleave: Effect.Effect<void>
      }): Effect.fn.Return<{
        readonly beforeProvider: string
        readonly afterProvider: string
        readonly resolved: unknown
      }> {
        const requestContext = yield* Effect.context<never>()
        const boundary = makeHookBoundary({ runtime, database: input.database, requestContext })
        return yield* withHookBoundaryEffect({
          boundary,
          effect: Effect.promise(() =>
            runner.hook(
              Effect.gen(function* () {
                const before = yield* Database
                yield* input.interleave
                const after = yield* Database
                const resolved = yield* Layer.build(RuntimeContext.phantom).pipe(
                  Effect.flatMap((runtimeContext) => after.runtime.pipe(Effect.provideContext(runtimeContext))),
                  Effect.scoped
                )
                return {
                  beforeProvider: before.provider,
                  afterProvider: after.provider,
                  resolved
                }
              })
            )
          )
        })
      })
      const interleaveA = Deferred.succeed(startedA, true).pipe(Effect.andThen(Deferred.await(releaseA)), Effect.asVoid)
      const interleaveB = Deferred.await(startedA).pipe(
        Effect.andThen(Deferred.succeed(releaseA, true)),
        Effect.andThen(Effect.yieldNow)
      )
      const [first, second] = yield* Effect.all(
        [
          readDatabase({ database: dbA, interleave: interleaveA }),
          readDatabase({ database: dbB, interleave: interleaveB })
        ],
        {
          concurrency: 2
        }
      )
      expect(first.beforeProvider).toBe("sqlite")
      expect(first.afterProvider).toBe("sqlite")
      expect(first.resolved).toBe(adapterA)
      expect(second.beforeProvider).toBe("postgres")
      expect(second.afterProvider).toBe("postgres")
      expect(second.resolved).toBe(adapterB)
    })
  )

  it.effect(
    "runs synchronous callbacks on the isolate runtime with the active Database via hookSync",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const logged = A.empty<readonly [string, unknown]>()
      const logger = Logger.make(({ logLevel, message }) => {
        logged.push([logLevel, message])
      })
      const adapter = memoryAdapter(emptyStore())
      const db: DatabaseShape = { provider: "postgres", runtime: Effect.succeed(adapter) }
      const isolateContext = yield* greetingLayer("sync-hi").pipe(Layer.merge(Logger.layer([logger])), Layer.build)
      const runtime = makeHookRuntime(isolateContext)
      const runner = makeHookRunner(runtime)
      const boundary = makeHookBoundary({ runtime, database: db, requestContext: Context.empty() })
      const syncAnswer = withHookBoundary({
        boundary,
        run: () =>
          runner.hookSync(
            Effect.gen(function* () {
              const greeting = yield* Greeting
              const database = yield* Database
              yield* Effect.logInfo("sync hook")
              return `${greeting.hello}:${database.provider}`
            })
          )
      })
      const boundaryProvider = withHookBoundary({
        boundary,
        run: () =>
          hookSync(
            Effect.gen(function* () {
              const database = yield* Database
              yield* Effect.logInfo("top-level sync hook")
              return database.provider
            })
          )
      })
      expect(syncAnswer).toBe("sync-hi:postgres")
      expect(boundaryProvider).toBe("postgres")
      expect(logged).toContainEqual(["Info", ["sync hook"]])
      expect(logged).toContainEqual(["Info", ["top-level sync hook"]])
    }, Effect.scoped)
  )

  it.effect(
    "tracks background tasks in a child span on the active boundary via hookBackgroundTask",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HookRejection, Scope.Scope> {
      const { spans, tracerLayer } = makeSpanRecorder()
      const deferred = yield* Deferred.make<boolean>()
      const testContext = yield* Effect.context<never>()
      const defer: AuthBackgroundTasks = (work) => {
        Effect.runForkWith(testContext)(
          Effect.promise(() => work).pipe(Effect.andThen(Deferred.succeed(deferred, true)))
        )
      }
      const isolateContext = yield* Layer.build(tracerLayer)
      const runtime = makeHookRuntime(isolateContext)
      const adapter = memoryAdapter({ ...emptyStore(), user: [verifiedAda] })
      const db: DatabaseShape = { provider: "sqlite", runtime: Effect.succeed(adapter) }
      const auth = betterAuth({
        baseURL: "http://localhost",
        database: adapter,
        secret: "a-memory-secret-long-enough-for-better-auth",
        logger: { disabled: true },
        plugins: [emailOTP({ sendVerificationOTP: () => hook(Effect.void) })],
        advanced: { backgroundTasks: { handler: hookBackgroundTask(defer) } }
      })
      const body = yield* Effect.orDie(
        UnknownValue.FromJson.encodeEffect({ email: verifiedAda.email, type: "sign-in" })
      )
      const response = yield* Effect.withSpan("BackgroundParent")(
        Effect.gen(function* () {
          const requestContext = yield* Effect.context<never>()
          const boundary = makeHookBoundary({ runtime, database: db, requestContext })
          return yield* withHookBoundaryEffect({
            boundary,
            effect: Effect.tryPromise({
              try: () =>
                auth.handler(
                  new Request("http://localhost/api/auth/email-otp/send-verification-otp", {
                    method: "POST",
                    headers: { "content-type": "application/json", origin: "http://localhost" },
                    body
                  })
                ),
              catch: (cause) => HookRejection.make({ cause })
            })
          })
        })
      ).pipe(Effect.provideContext(isolateContext))
      expect(response.status).toBe(200)
      const settled = yield* Deferred.await(deferred)
      expect(settled).toBe(true)
      const bgSpan = yield* A.findFirst(spans, (span) => span.name === "BetterAuth.backgroundTask").pipe(
        Effect.fromOption,
        Effect.orDie
      )
      const bgParent = yield* bgSpan.parent.pipe(Effect.fromOption, Effect.orDie)
      assertTrue(P.hasProperty(bgParent, "name"))
      expect(bgParent.name).toBe("BackgroundParent")
    }, Effect.scoped)
  )

  it.effect(
    "rejects HookRefused as Better Auth's FORBIDDEN inside an active boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const db: DatabaseShape = { provider: "sqlite", runtime: Effect.succeed(memoryAdapter(emptyStore())) }
      const runtime = makeHookRuntime(Context.empty())
      const runner = makeHookRunner(runtime)
      const boundary = makeHookBoundary({ runtime, database: db, requestContext: Context.empty() })
      const refusal = HookRefused.make({ message: "Denied at boundary." })
      const { cause: rejected } = yield* withHookBoundaryEffect({
        boundary,
        effect: Effect.tryPromise({
          try: () => runner.hook(refusal.pipe(Effect.fail)),
          catch: (cause) => HookRejection.make({ cause })
        })
      }).pipe(Effect.flip)
      expect(rejected).toBeInstanceOf(APIError)
      expect(rejected).toMatchObject({ status: "FORBIDDEN", statusCode: 403, message: "Denied at boundary." })
    })
  )
})
