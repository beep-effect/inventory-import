/**
 * How long the worker waits for a page that is busy, and what it takes for a no.
 *
 * @packageDocumentation
 */

import { afterEach, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Queue from "effect/Queue"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { askPage } from "../src/internal/askPage.ts"

afterEach(() => {
  vi.unstubAllGlobals()
})

interface Question {
  readonly asks: string
  readonly port: MessagePort
}

/** A page that answers when the test does. */
const page = Effect.gen(function* () {
  const asked = yield* Queue.unbounded<Question>()
  vi.stubGlobal("postMessage", (asks: string, [port]: readonly [MessagePort]) =>
    Queue.offerUnsafe(asked, { asks, port })
  )
  return asked
})

// Breaks when the worker waits thirty seconds or less: a page that reads a long file late is taken for one that refuses.
it.effect(
  "takes an answer that comes after thirty seconds",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure> {
    const asked = yield* page
    const waiting = yield* Effect.forkChild(askPage(true))
    const { asks, port } = yield* Queue.take(asked)
    expect(asks).toBe("CheckWrite")
    yield* TestClock.adjust("31 seconds")
    port.postMessage(true)
    yield* Fiber.join(waiting)
    port.close()
  })
)

// Breaks when the wait has no end: a page that hangs would hold the lock for every other tab.
it.effect(
  "takes a minute of silence for a no",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
    const asked = yield* page
    const waiting = yield* askPage(false).pipe(Effect.flip, Effect.forkChild)
    const { asks, port } = yield* Queue.take(asked)
    expect(asks).toBe("CheckRead")
    yield* TestClock.adjust("1 minute")
    const refusal = yield* Fiber.join(waiting)
    expect(refusal).toMatchObject({ during: "Transaction", because: "Refused" })
    port.close()
  })
)
