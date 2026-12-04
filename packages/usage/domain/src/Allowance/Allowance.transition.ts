/**
 * The rules of every step of an allowance: what its one command may make of the state before it. Each is written as
 * it was in the aggregate's file, with its type on its name: the lock keeps a rule's text, and this is that text.
 *
 * The one thing not to break: every rule is one comparison the prover reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"

import type { Transition as AggregateTransition } from "@alchemy.run/domain/Aggregate"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as AllowanceState from "./Allowance.state.ts"
import type * as TakeCall from "./commands/TakeCall.command.ts"
import type * as CallTaken from "./events/CallTaken.event.ts"

/** One step of an allowance: the states around a command, and the events it recorded. */
type Transition = AggregateTransition<AllowanceState.State, TakeCall.Command, CallTaken.Event>
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * Within one day the count only rises, by one call at a time.
 *
 * @category rules
 * @since 0.0.0
 */
export const WithinADayTheCountRisesByOne: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(before)
  || !AllowanceState.guards.Counting(after)
  || !DateTime.Equivalence(after.day, before.day)
  || after.taken === before.taken + 1

/**
 * A new day's count starts at 1.
 *
 * @category rules
 * @since 0.0.0
 */
export const ANewDayStartsAtOne: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(after)
  || (AllowanceState.guards.Counting(before) && DateTime.Equivalence(before.day, after.day))
  || after.taken === 1

/**
 * A day changes only forward: a clock behind the stored day counts against the stored day.
 *
 * @category rules
 * @since 0.0.0
 */
export const ADayChangesOnlyForward: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(before)
  || !AllowanceState.guards.Counting(after)
  || DateTime.isGreaterThanOrEqualTo(after.day, before.day)

/**
 * An allowance never changes organization.
 *
 * @category rules
 * @since 0.0.0
 */
export const AnAllowanceNeverChangesOrganization: Rule = ({ before, after }) =>
  !AllowanceState.guards.Counting(before)
  || !AllowanceState.guards.Counting(after)
  || before.organizationId === after.organizationId

/**
 * Only its own organization takes a call from it.
 *
 * @category rules
 * @since 0.0.0
 */
export const OnlyItsOwnOrganizationTakesACall: Asked = Effect.fn("Allowance.OnlyItsOwnOrganizationTakesACall")(
  function* ({ command }) {
    return (yield* CurrentActor).organizationId === command.organizationId
  }
)

/**
 * A viewer takes only the table assistant's call (today's endpoints: the assistant is open to every member, the
 * check and the suggestions need an editor).
 *
 * @category rules
 * @since 0.0.0
 */
export const AViewerTakesOnlyTheAssistantsCall: Asked = Effect.fn("Allowance.AViewerTakesOnlyTheAssistantsCall")(
  function* ({ command }) {
    return (yield* CurrentActor).role !== "viewer" || command.purpose === "View"
  }
)

/**
 * Every call taken says who asked and for what, as the command was sent.
 *
 * @category rules
 * @since 0.0.0
 */
export const EveryCallSaysWhoAndWhatFor: Asked = Effect.fn("Allowance.EveryCallSaysWhoAndWhatFor")(function* ({
  command,
  events
}) {
  const actor = yield* CurrentActor
  return A.every(events, (e) => e.by === actor.memberId && e.purpose === command.purpose)
})
