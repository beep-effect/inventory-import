/**
 * A tracer that records every attribute written to its spans, for the tests that check what a span carries and what
 * it keeps off.
 *
 * @packageDocumentation
 */

import * as Tracer from "effect/Tracer"

/**
 * One attribute a span recorded: its key and the value written under it.
 *
 * @category models
 */
export interface RecordedAttribute {
  /**
   * The attribute's key.
   */
  readonly key: string
  /**
   * The value written under the key.
   */
  readonly value: unknown
}

/**
 * A recording tracer and the attributes it has captured so far.
 *
 * @category models
 */
export interface RecordingTracer {
  /**
   * Every attribute written to a span of the tracer, in the order it was written.
   */
  readonly captured: ReadonlyArray<RecordedAttribute>
  /**
   * The tracer to install, with `Effect.withTracer`.
   */
  readonly tracer: Tracer.Tracer
}

/**
 * Makes a tracer whose native spans record every attribute written to them, the span's own options included.
 *
 * **When to use**
 *
 * In a test that asserts a key reaches a span, or never does: install the tracer around the program with
 * `Effect.withTracer`, then search `captured`.
 *
 * **Example** (Recording the attributes of a span)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeRecordingTracer } from "@beep/span-tests/RecordingTracer"
 *
 * const recording = makeRecordingTracer()
 * Effect.runSync(
 *   Effect.void.pipe(
 *     Effect.withSpan("call", { attributes: { tool: "Tokenize" } }),
 *     Effect.withTracer(recording.tracer)
 *   )
 * )
 * recording.captured // => [{ key: "tool", value: "Tokenize" }]
 * ```
 *
 * @category constructors
 */
export const makeRecordingTracer = (): RecordingTracer => {
  const captured: Array<RecordedAttribute> = []
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      const original = span.attribute.bind(span)
      span.attribute = (key: string, value: unknown) => {
        captured.push({ key, value })
        original(key, value)
      }
      return span
    }
  })
  return { captured, tracer }
}
