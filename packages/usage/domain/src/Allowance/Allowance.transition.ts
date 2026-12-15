/**
 * The rules of every step of an allowance: what its two commands, a call taken and a day closed, may make of the state
 * before them. Each is written as it was in the aggregate's file, with its type on its name: the lock keeps a rule's
 * text, and this is that text.
 *
 * **Details**
 *
 * The one thing not to break: every rule is one comparison the prover reads. The rules that read who is acting are
 * rules of a call taken: a day is closed by the Worker's cron, for which they say nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"

import type { Transition as AggregateTransition } from "@alchemy.run/domain/Aggregate"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as AllowanceState from "./Allowance.state.ts"
import { AllowanceCommand } from "./commands/AllowanceCommand.union.ts"
import { AllowanceEvent } from "./events/AllowanceEvent.union.ts"

/** One step of an allowance: the states around a command, and the events it recorded. */
type Transition = AggregateTransition<AllowanceState.State, AllowanceCommand, AllowanceEvent>
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * Within one day the count only rises, by one call at a time.
 *
 * @category properties
 */
export const WithinADayTheCountRisesByOne: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(before)
  || !AllowanceState.guards.Counting(after)
  || !DateTime.Equivalence(after.day, before.day)
  || after.taken === before.taken + 1

/**
 * A new day's count starts at 1. A day counted on, or closed and counted on by a clock behind it, is not a new day.
 *
 * @category properties
 */
export const ANewDayStartsAtOne: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(after)
  || (!AllowanceState.guards.Fresh(before) && DateTime.Equivalence(before.day, after.day))
  || after.taken === 1

/**
 * A day changes only forward: a clock behind the stored day counts against the stored day.
 *
 * @category properties
 */
export const ADayChangesOnlyForward: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(before)
  || !AllowanceState.guards.Counting(after)
  || DateTime.isGreaterThanOrEqualTo(after.day, before.day)

/**
 * An allowance never changes organization.
 *
 * @category properties
 */
export const AnAllowanceNeverChangesOrganization: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(before)
  || !AllowanceState.guards.Counting(after)
  || before.organizationId === after.organizationId

/**
 * Only its own organization takes a call from it.
 *
 * @category properties
 */
export const OnlyItsOwnOrganizationTakesACall: Asked = Effect.fn("Allowance.OnlyItsOwnOrganizationTakesACall")(
  function* ({ command }) {
    return !AllowanceCommand.guards.TakeCall(command) || (yield* CurrentActor).organizationId === command.organizationId
  }
)

/**
 * A viewer takes only the table assistant's call (today's endpoints: the assistant is open to every member, the
 * check and the suggestions need an editor).
 *
 * @category properties
 */
export const AViewerTakesOnlyTheAssistantsCall: Asked = Effect.fn("Allowance.AViewerTakesOnlyTheAssistantsCall")(
  function* ({ command }) {
    return (
      !AllowanceCommand.guards.TakeCall(command)
      || (yield* CurrentActor).role !== "viewer"
      || command.purpose === "View"
    )
  }
)

/**
 * Every call taken says who asked and for what, as the command was sent: only a call taken records one.
 *
 * @category properties
 */
export const EveryCallSaysWhoAndWhatFor: Asked = Effect.fn("Allowance.EveryCallSaysWhoAndWhatFor")(function* ({
  command,
  events
}) {
  const actor = yield* CurrentActor
  return A.every(
    events,
    (e) =>
      !AllowanceEvent.guards.CallTaken(e)
      || (AllowanceCommand.guards.TakeCall(command) && e.by === actor.memberId && e.purpose === command.purpose)
  )
})

/**
 * A day is closed with what the allowance counted for it: its organization, its day and its count, and only from a
 * day being counted, so a day is closed once.
 *
 * @category properties
 */
export const AClosingRecordsTheDaysCount: Rule = ({ before, events }) =>
  A.every(
    events,
    (e) =>
      !AllowanceEvent.guards.DayClosed(e)
      || (AllowanceState.guards.Counting(before)
        && e.organizationId === before.organizationId
        && DateTime.Equivalence(e.day, before.day)
        && e.calls === before.taken)
  )

/**
 * Closing a day takes no call: it records the closing and nothing else.
 *
 * @category properties
 */
export const ClosingADayTakesNoCall: Rule = ({ command, events }) =>
  !AllowanceCommand.guards.CloseDay(command) || A.every(events, (e) => AllowanceEvent.guards.DayClosed(e))
