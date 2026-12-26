/**
 * Say it in the log when a saga's run died. The engine keeps a died run's result and starts the run for nothing again,
 * so what it was doing for the person stays undone until someone looks: an import reads "being written" for ever.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import * as Workflows from "alchemy/Workflows"

/**
 * One error in the log for each saga's run that died, with its saga, its id and what it died of.
 *
 * **Details**
 *
 * The engine calls this after it stored the run's result, and again if the call was cut off, so a death may be said
 * twice. A run that completed says nothing.
 *
 * @category layers
 */
export const DiedRunsLogged: Layer.Layer<Workflows.OnResult> = Layer.succeed(
  Workflows.OnResult,
  Effect.fn("DiedRuns.log")(function* ({ executionId, status, workflow }): Effect.fn.Return<void> {
    if (status._tag !== "Died") return
    yield* Effect.logError("A saga's run died and will not start again", Cause.die(status.defect)).pipe(
      Effect.annotateLogs({ "app.saga": workflow, "app.saga.run": executionId })
    )
  })
)
