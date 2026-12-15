/**
 * The command that closes one organization's day of model calls into its history, sent by the model Worker's daily
 * cron and by nothing a browser reaches. It never refuses, so a cron that sends it twice, late or for a day still
 * running is answered with nothing recorded. The one thing not to break: a day is closed only once the clock is past
 * it, with the count the allowance holds for it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import * as AllowanceState from "../Allowance.state.ts"
import * as DayClosed from "../events/DayClosed.event.ts"

/**
 * Close an organization's finished UTC day of model calls into its history
 *
 * **Details**
 *
 * The organization finds the allowance; the day says which day the sender means to close, so a cron that read an
 * earlier day than the allowance now counts closes nothing. It has no rejections: an Aggregate may schedule it, and a
 * cron has nobody to tell.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "CloseDay",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose day is closed" })),
      day: AllowanceState.UtcDay.pipe(S.annotateKey({ description: "The UTC day to close, as days since 1970-01-01" }))
    },
    events: [DayClosed.Event]
  },
  $I.named("CloseDay", { description: "Close an organization's finished UTC day of model calls into its history" })
) {}

/**
 * Records `DayClosed` for the day the allowance counts, once `now` is past it, and nothing otherwise.
 *
 * **Details**
 *
 * Nothing is recorded for an allowance with no call yet, for a day already closed (by an earlier `CloseDay` or by the
 * first call of a later day), for a day still running, or for a day other than the one the command names.
 *
 * @category programs
 */
export const decide: {
  /**
   * Data-last. Set up the command and clock before the allowance state is read.
   *
   * **Example** (Close yesterday's count)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { Counting } from "@inventory/usage-domain/Allowance/Allowance.state"
   * import { Command, decide } from "@inventory/usage-domain/Allowance/commands/CloseDay.command"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const now = DateTime.makeUnsafe("2026-12-02T00:05:00Z")
   * const close = decide(Command.make({ organizationId, day }), { now })
   *
   * close(Counting.make({ organizationId, day, taken: 12 }))[0]?.calls
   * // => 12
   * ```
   */
  (cmd: Command, context: { readonly now: DateTime.Utc }): (s: AllowanceState.State) => ReadonlyArray<DayClosed.Event>
  /**
   * Data-first. Decide the command with its state and clock together.
   *
   * **Example** (A day still running is not closed)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { Counting } from "@inventory/usage-domain/Allowance/Allowance.state"
   * import { Command, decide } from "@inventory/usage-domain/Allowance/commands/CloseDay.command"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const now = DateTime.makeUnsafe("2026-12-01T23:59:00Z")
   *
   * decide(Counting.make({ organizationId, day, taken: 12 }), Command.make({ organizationId, day }), { now }).length
   * // => 0
   * ```
   */
  (s: AllowanceState.State, cmd: Command, context: { readonly now: DateTime.Utc }): ReadonlyArray<DayClosed.Event>
} = dual(
  3,
  (s: AllowanceState.State, cmd: Command, { now }: { readonly now: DateTime.Utc }): ReadonlyArray<DayClosed.Event> =>
    AllowanceState.guards.Counting(s) &&
    DateTime.Equivalence(s.day, cmd.day) &&
    DateTime.isLessThan(s.day, AllowanceState.dayOf(now))
      ? [DayClosed.Event.make({ organizationId: s.organizationId, day: s.day, calls: s.taken })]
      : []
)
