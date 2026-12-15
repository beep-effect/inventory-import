/**
 * The command that takes a call from an allowance: the rejections only it returns, and what the allowance decides of
 * it. No command starts a day and nothing is scheduled: the first call of a later day counts 1 against that day
 * (decision 25: "the 40 come back together at 00:00 UTC"). The one thing not to break: that first call closes the day
 * before it when no `CloseDay` has, so a day's total is recorded before its count is let go.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual } from "effect/Function"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { AllowanceNotFound } from "../Allowance.rejection.ts"
import * as AllowanceState from "../Allowance.state.ts"
import * as CallTaken from "../events/CallTaken.event.ts"
import * as DayClosed from "../events/DayClosed.event.ts"

/**
 * The day's model calls are used; they come back at midnight UTC
 *
 * **Details**
 *
 * The day's calls are used: they come back at 00:00 UTC.
 *
 * @category errors
 */
export class DayUsedUp extends Domain.Rejection(
  "DayUsedUp",
  {
    day: AllowanceState.UtcDay.pipe(
      S.annotateKey({ description: "The UTC day whose calls are used, as days since 1970-01-01" })
    )
  },
  $I.named("DayUsedUp", {
    description: "The day's model calls are used; they come back at midnight UTC",
    httpApiStatus: 429
  })
) {
  /**
   * A refusal: one Warn line naming who was refused what, with no stack. A field, not a
   * getter: the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"

  static readonly is = S.is(this)
}

/**
 * The person's role is too low for this call
 *
 * **Details**
 *
 * The person's role is too low for this call: `required` is the lowest role that may take it, so the screen can say
 * which role they have, which one this needs and whom to ask, as the catalog's `NotPermitted` does. A viewer takes
 * only the table assistant's call. It is asked before the organization, as the catalog asks it.
 *
 * @category errors
 */
export class NotPermitted extends Domain.Rejection(
  "NotPermitted",
  { required: Role.pipe(S.annotateKey({ description: "The lowest role that may take this call" })) },
  $I.named("NotPermitted", { description: "The person's role is too low for this call", httpApiStatus: 403 })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack. A field, not a
   * getter: the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
}

/**
 * Take one of the day's model calls for the asker's organization, before a model is asked
 *
 * **Details**
 *
 * Take one call from the organization's allowance before a model is asked.
 *
 * The organization is an input only so the call finds its instance: `decide` refuses one that is not the actor's.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "TakeCall",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the call is taken from" })),
      purpose: ModelCallPurpose.pipe(S.annotateKey({ description: "What the call is for" }))
    },
    events: [DayClosed.Event, CallTaken.Event],
    rejects: [DayUsedUp, NotPermitted, AllowanceNotFound]
  },
  $I.named("TakeCall", {
    description: "Take one of the day's model calls for the asker's organization, before a model is asked"
  })
) {}

/**
 * Counts one call against the day `now` falls on, or against the stored day when the clock is behind it.
 *
 * **Details**
 *
 * A call on a later day than the one still counted records `DayClosed` for that day, with its count, before its own
 * `CallTaken`; a day already closed, or no day yet, records the call alone.
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer asking for
 * anything but the table assistant's call; `AllowanceNotFound` for another organization's allowance; `DayUsedUp` when
 * the day it counts against has taken its forty.
 *
 * @category programs
 */
export const decide: {
  /**
   * Data-last. Set up the command and clock before the allowance state is read.
   *
   * **Example** (Refuse a viewer's request to check data)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   *
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   * import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
   *
   * import { Fresh } from "../Allowance.state.ts"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("mem_ana"), role: "viewer" })
   * const now = DateTime.makeUnsafe("2026-12-01T09:30:00Z")
   *
   *
   * const command = Command.make({ organizationId, purpose: "Check" })
   * const check = decide(command, { now })
   * const refusal = Effect.runSync(
   *   check(Fresh.make({})).pipe(Effect.flip, Effect.provideService(CurrentActor, actor))
   * )
   *
   * refusal._tag
   * // => "NotPermitted"
   * ```
   */
  (
    cmd: Command,
    context: { readonly now: DateTime.Utc }
  ): (
    s: AllowanceState.State
  ) => Effect.Effect<
    ReadonlyArray<DayClosed.Event | CallTaken.Event>,
    DayUsedUp | NotPermitted | AllowanceNotFound,
    CurrentActor
  >
  /**
   * Data-first. Decide the command with its state and clock together.
   *
   * **Example** (Count a viewer's allowed table-assistant call)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   *
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   * import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
   * import { Command, decide } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
   *
   * import { Fresh } from "../Allowance.state.ts"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("mem_ana"), role: "viewer" })
   * const now = DateTime.makeUnsafe("2026-12-01T09:30:00Z")
   *
   *
   * const command = Command.make({ organizationId, purpose: "View" })
   * const events = Effect.runSync(
   *   decide(Fresh.make({}), command, { now }).pipe(Effect.provideService(CurrentActor, actor))
   * )
   *
   * events.length
   * // => 1
   * ```
   */
  (
    s: AllowanceState.State,
    cmd: Command,
    context: { readonly now: DateTime.Utc }
  ): Effect.Effect<
    ReadonlyArray<DayClosed.Event | CallTaken.Event>,
    DayUsedUp | NotPermitted | AllowanceNotFound,
    CurrentActor
  >
} = dual(
  3,
  Effect.fn("Allowance.TakeCall")(function* (
    s: AllowanceState.State,
    cmd: Command,
    { now }: { readonly now: DateTime.Utc }
  ): Effect.fn.Return<
    ReadonlyArray<DayClosed.Event | CallTaken.Event>,
    DayUsedUp | NotPermitted | AllowanceNotFound,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    // Report the insufficient role before comparing the request's organization.
    if (actor.role === "viewer" && cmd.purpose !== "View") return yield* NotPermitted.make({ required: "editor" })
    if (actor.organizationId !== cmd.organizationId) return yield* AllowanceNotFound.make({})
    const today = AllowanceState.dayOf(now)
    // A later day's first call closes the day still counted, when no CloseDay has closed it yet, then starts its own.
    if (AllowanceState.guards.Counting(s) && DateTime.isLessThan(s.day, today)) {
      return [
        DayClosed.Event.make({ organizationId: s.organizationId, day: s.day, calls: s.taken }),
        CallTaken.Event.make({
          organizationId: cmd.organizationId,
          day: today,
          by: actor.memberId,
          purpose: cmd.purpose
        })
      ]
    }
    // A later day starts its own count; a clock behind the stored day counts against the stored day.
    if (AllowanceState.guards.Fresh(s) || DateTime.isGreaterThan(today, s.day)) {
      return [
        CallTaken.Event.make({
          organizationId: cmd.organizationId,
          day: today,
          by: actor.memberId,
          purpose: cmd.purpose
        })
      ]
    }
    if (s.taken >= dailyModelCalls) return yield* DayUsedUp.make({ day: s.day })
    return [
      CallTaken.Event.make({ organizationId: cmd.organizationId, day: s.day, by: actor.memberId, purpose: cmd.purpose })
    ]
  })
)
