/**
 * Ownership of browser requests made before the API client claims their responses.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as References from "effect/References"
import type * as Scope from "effect/Scope"

import { afterEach, vi } from "vitest"

import { installPageRuntime, pageRuntime } from "@beep/browser/PageRuntime.runtime"

import { early, forgetEarly, takeEarly } from "@inventory/client/Early.browser"

import { heldFetch, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

afterEach(() => {
  forgetEarly()
  vi.unstubAllGlobals()
})

describe("an early GET", () => {
  it.effect(
    "starts once per path and hands off the original response once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const native = new Response("early answer")
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(native)
      vi.stubGlobal("location", { href: "http://localhost/" })
      vi.stubGlobal("fetch", fetch)
      early("/early/claim")
      early("/early/claim")
      const taken = yield* assertedValue(takeEarly("/early/claim"))
      expect(taken).toBe(native)
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(fetch).toHaveBeenCalledWith(
        new URL("http://localhost/early/claim"),
        expect.objectContaining({ method: "GET" })
      )
      expect(takeEarly("/early/claim")).toEqual(O.none())
      early("/early/previous-session")
      yield* settle
      forgetEarly()
      expect(takeEarly("/early/previous-session")).toEqual(O.none())
    })
  )

  it.effect(
    "aborts an unclaimed request when forgotten and a claimed request when its consumer is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { started } = yield* heldFetch
      early("/early/forgotten")
      const unclaimed = yield* started
      expect(unclaimed.aborted).toBe(false)
      forgetEarly()
      yield* settle
      expect(unclaimed.aborted).toBe(true)

      early("/early/interrupted")
      const signal = yield* started
      const consumer = yield* assertedValue(takeEarly("/early/interrupted")).pipe(Effect.forkChild)
      yield* settle
      expect(signal.aborted).toBe(false)
      yield* Fiber.interrupt(consumer)
      expect(signal.aborted).toBe(true)
      expect(takeEarly("/early/interrupted")).toEqual(O.none())
    })
  )
  it.effect(
    "logs a discarded transport failure at Debug and stays quiet for an interrupted fetch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const logs: Array<unknown> = []
      const previous = pageRuntime()
      const runtime = ManagedRuntime.make(
        Layer.mergeAll(
          Logger.layer([
            Logger.map(Logger.formatStructured, ({ level, message, annotations }) => {
              logs.push({ level, message, errorType: annotations["error.type"] })
            })
          ]),
          Layer.succeed(References.MinimumLogLevel, "Debug")
        )
      )
      installPageRuntime(runtime)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
      )
      vi.stubGlobal("location", { href: "http://localhost/" })
      vi.stubGlobal(
        "fetch",
        vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError("private request details"))
      )
      early("/early/failed")
      yield* settle
      forgetEarly()
      yield* settle
      const expected = [{ level: "DEBUG", message: "Discarded a failed early request", errorType: "TransportError" }]
      expect(logs).toEqual(expected)
      vi.unstubAllGlobals()

      const { started } = yield* heldFetch
      early("/early/still-pending")
      const signal = yield* started
      forgetEarly()
      yield* settle
      expect(signal.aborted).toBe(true)
      expect(logs).toEqual(expected)
    })
  )
})

const readChunk = (
  body: ReadableStream<Uint8Array>
): Effect.Effect<ReadableStreamReadResult<Uint8Array>, Cause.UnknownError> =>
  Effect.acquireUseRelease(
    Effect.sync(() => body.getReader()),
    (reader) => Effect.tryPromise({ try: () => reader.read(), catch: (cause) => new Cause.UnknownError(cause) }),
    (reader) =>
      Effect.tryPromise({ try: () => reader.cancel(), catch: (cause) => new Cause.UnknownError(cause) }).pipe(
        Effect.ensuring(Effect.sync(() => reader.releaseLock()))
      )
  )

it.effect(
  "cancels a forgotten streaming body and leaves a claimed one readable",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const canceled = vi.fn<() => void>()
    const abandoned = new Response(new ReadableStream<Uint8Array>({ cancel: canceled }))
    const claimed = new Response(
      new ReadableStream<Uint8Array>({
        start: (body) => body.enqueue(new TextEncoder().encode("claimed")),
        cancel: canceled
      })
    )
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(abandoned).mockResolvedValueOnce(claimed)
    vi.stubGlobal("location", { href: "http://localhost/" })
    vi.stubGlobal("fetch", fetch)
    early("/early/stream-abandoned")
    early("/early/stream-claimed")
    const response = yield* assertedValue(takeEarly("/early/stream-claimed"))
    yield* settle
    expect(canceled).not.toHaveBeenCalled()
    forgetEarly()
    yield* settle
    expect(canceled).toHaveBeenCalledOnce()
    expect(abandoned.bodyUsed).toBe(true)
    expect(response.bodyUsed).toBe(false)
    const body = assertedValue(O.fromNullishOr(response.body))
    const chunk = yield* readChunk(body)
    expect(new TextDecoder().decode(chunk.value)).toBe("claimed")
    expect(body.locked).toBe(false)
  })
)

it.effect(
  "releases the reader lock when both reading and cancellation fail",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadableStreamReadResult<Uint8Array>> {
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => controller.error(new Error("stream failed"))
    })
    const error = yield* readChunk(body).pipe(Effect.flip)
    expect(Cause.isUnknownError(error)).toBe(true)
    expect(body.locked).toBe(false)
  })
)
