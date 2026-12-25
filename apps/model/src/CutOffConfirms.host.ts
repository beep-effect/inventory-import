/**
 * Finish the confirms cut off between the catalog's model and today's tables, from the model Worker's cron, so an
 * import a person confirmed is never left as if they had not, with no page open to finish it. The one thing not to
 * break: a run may meet a confirm its own request, a read of the import or another run is writing, and each confirm is
 * written once.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { FinishingNeeds } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { finishCutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import type { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"

import { HostedModels } from "./Models.host.ts"

/**
 * The cron expression that finishes the cut-off confirms: every minute, so a confirm whose items are written is in
 * today's tables within about two minutes, the first of which is left to the request that pressed it.
 *
 * @category constants
 */
export const cutOffConfirmCron = "* * * * *"

/**
 * Finishes every confirm cut off at least a minute ago, and says in the log how many.
 *
 * **Details**
 *
 * A run that finds none reads one statement and says nothing. A read that fails is logged and left: the next run finds
 * the same confirms again.
 *
 * **Example** (Finish the cut-off confirms as the cron does)
 *
 * ```ts
 * import { finishConfirmsOnCron } from "./CutOffConfirms.host.ts"
 *
 * // Inside the Worker's runtime, with `HostedModels`, `CutOffConfirms` and the import store built.
 * export const fire = finishConfirmsOnCron()
 * ```
 *
 * @category programs
 */
export const finishConfirmsOnCron = Effect.fn("CutOffConfirms.cron")(function* (): Effect.fn.Return<
  void,
  never,
  HostedModels | CutOffConfirms | FinishingNeeds
> {
  const { departure } = yield* HostedModels
  const finished = yield* O.match(departure, {
    onNone: () => finishCutOffConfirms(),
    onSome: ({ records }) => finishCutOffConfirms(records)
  }).pipe(
    Effect.catchTag("StorageUnavailable", () =>
      Effect.logWarning("The cut-off confirms could not be read; the next run finishes them").pipe(Effect.as(0))
    )
  )
  if (finished > 0) yield* Effect.logInfo(`The schedule finished ${finished} cut-off confirms`)
})
