/**
 * A tracer that records every span attribute written through it, for the span
 * hygiene tests.
 *
 * @packageDocumentation
 */

import * as Tracer from "effect/Tracer"

/**
 * One attribute a span recorded.
 *
 * @category models
 */
export interface RecordedAttribute {
  /**
   * Attribute key.
   */
  readonly key: string
  /**
   * Attribute value.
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
   * Every attribute written to a span of the tracer, in order.
   */
  readonly captured: ReadonlyArray<RecordedAttribute>
  /**
   * The tracer to install.
   */
  readonly tracer: Tracer.Tracer
}

/**
 * Makes a tracer whose native spans record every attribute written to them.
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
