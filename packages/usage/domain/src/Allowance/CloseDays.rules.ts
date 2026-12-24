/**
 * The daily closing of every finished day of model calls: what the model Worker's cron runs, on the model it hosts. The
 * one thing not to break: each finished day is sent once under its own command id, so a cron that fires twice, or a
 * retry after a failure, closes nothing twice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"

import type * as Domain from "@alchemy.run/domain"
import type { Identifier } from "@alchemy.run/domain/Aggregate"
import type { ViewKey } from "@alchemy.run/domain/View"

import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { scheduledWrite } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { Allowance } from "./Allowance.aggregate.ts"
import { dayOf } from "./Allowance.state.ts"
import { DaysToClose } from "./AllowanceDays.view.ts"
import * as CloseDay from "./commands/CloseDay.command.ts"

/** Who closes the days: no person, the Worker's own cron, named so the log and the events can tell it apart. */
const closer = MemberId.make("usage-day-close")

/**
 * Sends `CloseDay` for each organization whose counted day is over, and answers how many it sent.
 *
 * **Details**
 *
 * Reads `DaysToClose`, keeps the days before today's UTC day, and sends each one `CloseDay` as the cron, one at a
 * time, with the command id `close-day/<organization>/<day>`. A day the first call of a later day closed first is
 * answered with nothing recorded. The cron acts in each organization as itself with the lowest role: `CloseDay`
 * reads no role, and no rule of a call taken applies to it.
 *
 * **Example** (Close the days a cron finds finished)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { closeEndedDays } from "@inventory/usage-domain/Allowance/CloseDays.rules"
 *
 * // Run inside the usage model's context, as the model Worker's cron does.
 * export const nightly = closeEndedDays().pipe(Effect.tap((sent) => Effect.log(`closed ${sent} days`)))
 * ```
 *
 * @category programs
 */
export const closeEndedDays = Effect.fn("Usage.closeEndedDays")(function* (
  records?: Pick<OrganizationRecordsShape, "write">
): Effect.fn.Return<
  number,
  Domain.ConsistencyTimeout | StorageUnavailable,
  Identifier<typeof Allowance> | ViewKey<"DaysToClose">
> {
  const allowances = yield* Allowance
  const days = yield* DaysToClose
  const listed = yield* days.get("All")
  const now = yield* DateTime.now
  const today = dayOf(now)
  const ended = A.filter(
    A.flatMap(A.fromOption(listed), (state) => state.open),
    (open) => DateTime.isLessThan(open.day, today)
  )
  const sent = yield* Effect.forEach(
    ended,
    (open) =>
      scheduledWrite({
        records,
        organizationId: open.organizationId,
        run: allowances
          .send(CloseDay.Command.make({ organizationId: open.organizationId, day: open.day }), {
            commandId: `close-day/${open.organizationId}/${DateTime.formatIsoDate(open.day)}`
          })
          .pipe(
            // The id is the day's own and the command is made from the same day, so one id never carries two inputs.
            Effect.catchTag("CommandIdReused", () =>
              Effect.die(Invariant.make({ message: "close-day: one day's id was sent with two inputs" }))
            ),
            Effect.provideService(
              CurrentActor,
              Actor.make({ organizationId: open.organizationId, memberId: closer, role: "viewer" })
            )
          )
      }),
    { concurrency: 1 }
  )
  return A.getSomes(sent).length
})
