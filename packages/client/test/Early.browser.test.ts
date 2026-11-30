/**
 * Ownership of browser requests made before the API client claims their responses.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { afterEach, vi } from "vitest"

import { early, forgetEarly, takeEarly } from "@inventory/client/Early"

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
})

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
    const reader = assertedValue(O.fromNullishOr(response.body)).getReader()
    const chunk = yield* Effect.tryPromise({
      try: () => reader.read(),
      catch: (cause) => new Cause.UnknownError(cause)
    })
    expect(new TextDecoder().decode(chunk.value)).toBe("claimed")
    yield* Effect.tryPromise({ try: () => reader.cancel(), catch: (cause) => new Cause.UnknownError(cause) })
  })
)
