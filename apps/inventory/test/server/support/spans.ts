/**
 * A tracer that keeps every span it starts, for a test to read what a trace said. Each call makes a fresh one, so no
 * two tests share what was recorded unless they share the tracer.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as Tracer from "effect/Tracer"

/** A recording tracer: the tracer itself, the layer that installs it, and the spans it started, oldest first. */
export interface RecordingTracer {
  readonly tracer: Tracer.Tracer
  readonly layer: Layer.Layer<never>
  readonly spans: () => ReadonlyArray<Tracer.NativeSpan>
}

/** A fresh recording tracer, with nothing recorded yet. */
export const recordingTracer = (): RecordingTracer => {
  const ended: Array<Tracer.NativeSpan> = []
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      ended.push(span)
      return span
    }
  })
  return { tracer, layer: Layer.succeed(Tracer.Tracer, tracer), spans: () => ended }
}
