/**
 * Close every finished day of model calls from the model Worker's daily cron, on the usage model the Worker hosts.
 * The one thing not to break: the cron fires after midnight UTC and closes only days before the one it fires on, so a
 * day still running is never closed.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { closeEndedDays } from "@inventory/usage-domain/Allowance/CloseDays.rules"

import { HostedModels } from "./Models.host.ts"

/**
 * The daily cron expression that closes the finished days of model calls: five minutes past midnight UTC.
 *
 * @category constants
 */
export const dayCloseCron = "5 0 * * *"

/**
 * Closes each organization's finished day on the hosted usage model, and says in the log how many it sent.
 *
 * **Details**
 *
 * A read of the list that times out is logged and left: the next day's cron closes the day, and the first call of a
 * later day closes it before then. Days are closed under their own command ids, so a second fire closes nothing twice.
 *
 * **Example** (Run the closing as the cron does)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { closeDaysOnCron } from "./DayClose.host.ts"
 *
 * // Inside the Worker's runtime, with `HostedModels` built.
 * export const fire = closeDaysOnCron().pipe(Effect.asVoid)
 * ```
 *
 * @category programs
 */
export const closeDaysOnCron = Effect.fn("DayClose.cron")(function* (): Effect.fn.Return<void, never, HostedModels> {
  const { usage, departure } = yield* HostedModels
  const sent = yield* O.match(departure, {
    onNone: () => closeEndedDays(),
    onSome: ({ records }) => closeEndedDays(records)
  }).pipe(
    Effect.provideContext(usage),
    Effect.catchTags({
      StorageUnavailable: () => Effect.logWarning("Day close could not acquire a writer ticket").pipe(Effect.as(0)),
      ConsistencyTimeout: () =>
        Effect.logWarning("Day close could not read the days to close in time; the next run closes them").pipe(
          Effect.as(0)
        )
    })
  )
  yield* Effect.logInfo(`Day close sent CloseDay for ${sent} finished days`)
})
