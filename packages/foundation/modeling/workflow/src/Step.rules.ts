/**
 * The one reducer every workflow uses. A snapshot and an event give the next outcome. The reducer holds no catalogue
 * code: the caller supplies each guard's answer, and a refusal leaves the snapshot as it was, definition included.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { CatalogName } from "./CatalogName.schema.ts"
import {
  AlreadyFinished,
  Ambiguous,
  Finished,
  GuardNotAnswered,
  GuardRefused,
  Moved,
  NoTransition,
  Refused,
  StepOutcome,
  UnknownDestination,
  UnknownState
} from "./StepOutcome.schema.ts"
import type { WorkflowEvent } from "./WorkflowDefinition.schema.ts"
import { TakenStep, WorkflowSnapshot } from "./WorkflowSnapshot.schema.ts"

type GuardAnswer = { readonly name: CatalogName; readonly passed: boolean }

/**
 * The outcome of offering one event to a snapshot.
 *
 * **Details**
 *
 * An unknown current state is refused before a finished one. One matching transition is taken when every named
 * guard was answered and passed, and the destination is a state of the same definition. Two matches are refused
 * rather than chosen. The definition on the next snapshot is the one the run started with.
 *
 * @category combinators
 */
export const step: {
  /**
   * Data-last. Capture the event and the guard answers, then offer a snapshot.
   *
   * **Example** (Finish a draft by piping the snapshot)
   *
   * ```ts
   * import { step } from "@beep/workflow/Step"
   * import { StepOutcome } from "@beep/workflow/StepOutcome"
   * import { Transition, WorkflowDefinition, WorkflowEvent, WorkflowState } from "@beep/workflow/WorkflowDefinition"
   * import { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"
   *
   * const definition = WorkflowDefinition.make({
   *   id: "order-approval",
   *   version: 1,
   *   states: [
   *     WorkflowState.make({ name: "Draft", ending: false }),
   *     WorkflowState.make({ name: "Approved", ending: true })
   *   ],
   *   initial: "Draft",
   *   transitions: [Transition.make({ from: "Draft", event: "submit", to: "Approved" })]
   * })
   * const snapshot = WorkflowSnapshot.make({ definition, state: "Draft" })
   * const event = WorkflowEvent.make({ name: "submit", payload: {} })
   * const take = step(event, [])
   *
   * StepOutcome.guards.Finished(take(snapshot))
   * // => true
   * ```
   */
  (event: WorkflowEvent, answers: ReadonlyArray<GuardAnswer>): (snapshot: WorkflowSnapshot) => StepOutcome
  /**
   * Data-first. Offer the snapshot, the event and the guard answers together.
   *
   * **Example** (Finish a draft in one call)
   *
   * ```ts
   * import { step } from "@beep/workflow/Step"
   * import { StepOutcome } from "@beep/workflow/StepOutcome"
   * import { Transition, WorkflowDefinition, WorkflowEvent, WorkflowState } from "@beep/workflow/WorkflowDefinition"
   * import { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"
   *
   * const definition = WorkflowDefinition.make({
   *   id: "order-approval",
   *   version: 1,
   *   states: [
   *     WorkflowState.make({ name: "Draft", ending: false }),
   *     WorkflowState.make({ name: "Approved", ending: true })
   *   ],
   *   initial: "Draft",
   *   transitions: [Transition.make({ from: "Draft", event: "submit", to: "Approved" })]
   * })
   * const snapshot = WorkflowSnapshot.make({ definition, state: "Draft" })
   * const event = WorkflowEvent.make({ name: "submit", payload: {} })
   *
   * StepOutcome.guards.Finished(step(snapshot, event, []))
   * // => true
   * ```
   */
  (snapshot: WorkflowSnapshot, event: WorkflowEvent, answers: ReadonlyArray<GuardAnswer>): StepOutcome
} = dual(3, (snapshot: WorkflowSnapshot, event: WorkflowEvent, answers: ReadonlyArray<GuardAnswer>): StepOutcome => {
  const stay = (refusal: Refused["refusal"]): StepOutcome =>
    Object.assign(Refused.make({ refusal, snapshot }), { snapshot })
  const current = A.findFirst(snapshot.definition.states, (state) => state.name === snapshot.state)
  if (O.isNone(current)) return stay(UnknownState.make({ state: snapshot.state }))
  if (current.value.ending) return stay(AlreadyFinished.make({}))

  const matches = A.filter(
    snapshot.definition.transitions,
    (transition) => transition.from === snapshot.state && transition.event === event.name
  )
  return A.match(matches, {
    onEmpty: () => stay(NoTransition.make({ event: event.name })),
    onNonEmpty: (found) => {
      if (A.isReadonlyArrayNonEmpty(A.tailNonEmpty(found))) return stay(Ambiguous.make({ event: event.name }))
      const transition = A.headNonEmpty(found)
      for (const name of transition.guards) {
        const answer = A.findFirst(answers, (item) => item.name === name)
        if (O.isNone(answer)) return stay(GuardNotAnswered.make({ name }))
        if (!answer.value.passed) return stay(GuardRefused.make({ name }))
      }
      const destination = A.findFirst(snapshot.definition.states, (state) => state.name === transition.to)
      if (O.isNone(destination)) return stay(UnknownDestination.make({ state: transition.to }))
      const next = Object.assign(
        WorkflowSnapshot.make({
          definition: snapshot.definition,
          state: transition.to,
          steps: A.append(
            snapshot.steps,
            TakenStep.make({ event: event.name, from: snapshot.state, to: transition.to })
          )
        }),
        { definition: snapshot.definition }
      )
      const outcome = destination.value.ending
        ? Finished.make({ snapshot: next, actions: transition.actions })
        : Moved.make({ snapshot: next, actions: transition.actions })
      return Object.assign(outcome, { snapshot: next })
    }
  })
})
