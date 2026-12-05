/**
 * WHAT `sayError` DOES WITH A FAILURE ONCE IT IS SAID, on the browser's one runtime (`appRuntime`): given to
 * `@inventory/client/SayError.runtime` at start (web.main.tsx), since that package holds no runtime. The one thing a reader
 * must not break: the reference a person reads for a browser defect is the trace id its report is written under.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { FailureReporting } from "@inventory/client/SayError.runtime"
import { TraceId } from "@inventory/kernel/Ids"

import { appRuntime } from "@/Runtime/Api.runtime"

import { tagOf } from "./Failures.layer.ts"

/**
 * The line for a refusal carries its tag. The failure can carry request URLs or values from the form.
 */
const failureLine = (error: unknown): Effect.Effect<void> => {
  const line = Effect.logWarning("A failure was said")
  return O.match(tagOf(error), {
    onNone: () => line,
    onSome: (tag) => line.pipe(Effect.annotateLogs("error.type", tag))
  })
}

/**
 * Reports a defect under a trace opened for it, and answers that trace's id (decision "a defect in the browser opens
 * a trace for its report"). The span is made at once, so the id is in hand for the words, and the report runs inside
 * it, so its line and what the collector gets carry the same id. Where the runtime cannot make one yet (it is still
 * being built) the defect is reported with no span and has no reference.
 */
const defect: FailureReporting["defect"] = (cause) => {
  const opened = appRuntime.runSyncExit(Effect.makeSpan("browser.defect", { root: true }))
  if (Exit.isFailure(opened)) {
    appRuntime.runFork(ErrorReporter.report(cause))
    return O.none()
  }
  const span = opened.value
  appRuntime.runFork(
    ErrorReporter.report(cause).pipe(
      Effect.withParentSpan(span),
      Effect.ensuring(
        Effect.clockWith((clock) => Effect.sync(() => span.end(clock.currentTimeNanosUnsafe(), Exit.void)))
      )
    )
  )
  return S.decodeOption(TraceId)(span.traceId)
}

/**
 * The app's way to log a failure and report a defect, for `installFailureReporting`.
 *
 * @category constants
 */
export const failureReporting: FailureReporting = {
  failure: (error) => {
    appRuntime.runFork(failureLine(error))
  },
  defect
}
