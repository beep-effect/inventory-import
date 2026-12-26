/**
 * Say it in the log when a saga's run died. The engine keeps a died run's result and starts the run for nothing again,
 * so what it was doing for the person stays undone until someone looks: an import reads "being written" for ever.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"

import * as Workflows from "alchemy/Workflows"

import * as Span from "@beep/observability/Span"

/**
 * One error in the log for each saga's run that died, with its saga, its id and the type of what it died of.
 *
 * **Details**
 *
 * The engine calls this after it stored the run's result, and again if the call was cut off, so a death may be said
 * twice. A run that completed says nothing. The defect's text stays out of the line, because it can hold an item's values.
 *
 * @category layers
 */
export const DiedRunsLogged: Layer.Layer<Workflows.OnResult> = Layer.succeed(
  Workflows.OnResult,
  Effect.fn("DiedRuns.log")(function* ({ executionId, status, workflow }): Effect.fn.Return<void> {
    yield* Match.value(status).pipe(
      Match.tag("Died", ({ defect }) =>
        Effect.logError("A saga's run died and will not start again").pipe(
          Effect.annotateLogs({
            "app.saga": workflow,
            "app.saga.run": executionId,
            "error.type": Span.errorType(defect)
          })
        )
      ),
      Match.orElse(() => Effect.void)
    )
  })
)
