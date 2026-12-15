/**
 * `makeRecordingTracer` records each attribute written to its spans, in order, from the span's options and from the
 * program inside it, and keeps each tracer's record its own.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { makeRecordingTracer } from "@beep/span-tests/RecordingTracer"

describe("@beep/span-tests/RecordingTracer", () => {
  it.effect(
    "records the span's own attributes and the ones annotated inside it, in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { captured, tracer } = makeRecordingTracer()

      yield* Effect.annotateCurrentSpan("outcome", "ok").pipe(
        Effect.withSpan("call", { attributes: { tool: "Tokenize" } }),
        Effect.withTracer(tracer)
      )

      assert.deepStrictEqual(captured, [
        { key: "tool", value: "Tokenize" },
        { key: "outcome", value: "ok" }
      ])
    })
  )

  it.effect(
    "keeps each tracer's record apart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const first = makeRecordingTracer()
      const second = makeRecordingTracer()

      yield* Effect.void.pipe(
        Effect.withSpan("call", { attributes: { tool: "Tokenize" } }),
        Effect.withTracer(first.tracer)
      )

      assert.deepStrictEqual(first.captured, [{ key: "tool", value: "Tokenize" }])
      assert.deepStrictEqual(second.captured, [])
    })
  )
})
