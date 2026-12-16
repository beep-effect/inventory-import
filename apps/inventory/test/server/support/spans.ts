/**
 * A tracer that keeps every span it starts, for a test to read what a trace said. Each call makes a fresh one, so no
 * two tests share what was recorded unless they share the tracer.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Tracer from "effect/Tracer"

/** A recording tracer: the tracer itself, the layer that installs it, and the spans it started, oldest first. */
export interface RecordingTracer {
  readonly tracer: Tracer.Tracer
  readonly layer: Layer.Layer<never>
  readonly spans: () => ReadonlyArray<Tracer.NativeSpan>
}

/**
 * A fresh recording tracer, with nothing recorded yet. `onStart` is told each span's name as it starts, after the span
 * is recorded: a test that makes a client leave at a named span does it there.
 */
export const recordingTracer = (options?: { readonly onStart?: (name: string) => void }): RecordingTracer => {
  const ended: Array<Tracer.NativeSpan> = []
  const tracer = Tracer.make({
    span: (spanOptions) => {
      const span = new Tracer.NativeSpan(spanOptions)
      ended.push(span)
      options?.onStart?.(spanOptions.name)
      return span
    }
  })
  return { tracer, layer: Layer.succeed(Tracer.Tracer, tracer), spans: () => ended }
}

/**
 * Whether a span ended because its fiber was interrupted, and for no other reason.
 *
 * @category predicates
 */
export const endedInterrupted = (span: Tracer.NativeSpan): boolean =>
  Match.valueTags(span.status, {
    Started: () => false,
    Ended: ({ exit }) => Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
  })
