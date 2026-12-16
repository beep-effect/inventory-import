/**
 * The Website builds its fetch handler on demand and shares it across requests to the same isolate.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"

import { vi } from "vitest"

import { Invariant } from "@inventory/kernel/Invariant"

import { makeFetch } from "../../src/server/worker.main.ts"

const request = () => new Request("https://inventory.example/api/v1/items")
const answer = () => Effect.succeed(new Response(null, { status: 204 }))

describe("Website startup", () => {
  it.effect(
    "builds on the first request and keeps the app for a later request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const builds = yield* Ref.make(0)
      const fetch = makeFetch(Ref.update(builds, Num.increment).pipe(Effect.as(answer)))

      const context = { waitUntil: vi.fn<ExecutionContext["waitUntil"]>() }
      const before = yield* Ref.get(builds)
      expect(before).toBe(0)
      const first = yield* Effect.promise(() => fetch(request(), undefined, context))
      expect(first.status).toBe(204)
      const afterFirst = yield* Ref.get(builds)
      expect(afterFirst).toBe(1)
      const later = yield* Effect.promise(() => fetch(request(), undefined, context))
      expect(later.status).toBe(204)
      const afterLater = yield* Ref.get(builds)
      expect(afterLater).toBe(1)
      expect(context.waitUntil).toHaveBeenCalledTimes(1)
    })
  )

  it.effect(
    "makes concurrent first requests wait for the same build",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const builds = yield* Ref.make(0)
      const started = yield* Deferred.make<void>()
      const finish = yield* Deferred.make<void>()
      const fetch = makeFetch(
        Ref.update(builds, Num.increment).pipe(
          Effect.andThen(Deferred.succeed(started, undefined)),
          Effect.andThen(Deferred.await(finish)),
          Effect.as(answer)
        )
      )

      const first = yield* Effect.promise(() => fetch(request())).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.await(started)
      const second = yield* Effect.promise(() => fetch(request())).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.succeed(finish, undefined)
      const firstResponse = yield* Fiber.join(first)
      const secondResponse = yield* Fiber.join(second)
      const total = yield* Ref.get(builds)
      expect(firstResponse.status).toBe(204)
      expect(secondResponse.status).toBe(204)
      expect(total).toBe(1)
    })
  )

  it.effect(
    "returns the secured 500 for a failed build and tries again on the next request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const builds = yield* Ref.make(0)
      const fetch = makeFetch(
        Ref.updateAndGet(builds, Num.increment).pipe(
          Effect.flatMap((attempt) =>
            attempt === 1 ? Effect.die(Invariant.make({ message: "Website build failed" })) : Effect.succeed(answer)
          )
        )
      )

      const failed = yield* Effect.promise(() => fetch(request()))
      expect(failed.status).toBe(500)
      expect(failed.headers.get("Cache-Control")).toBe("no-store")
      expect(failed.body).toBeNull()
      const retry = yield* Effect.promise(() => fetch(request()))
      const total = yield* Ref.get(builds)
      expect(retry.status).toBe(204)
      expect(total).toBe(2)
    })
  )
})
