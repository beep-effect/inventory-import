/**
 * The save-time check of a workflow definition. It reports every problem it finds and changes nothing. A definition
 * it accepts has one name per state, a start that is one of those states, transitions whose ends exist, one
 * transition per state and event, one state that ends the workflow, every state reachable from the start, and only
 * catalogue names on the transitions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"

import type { CatalogName } from "./CatalogName.schema.ts"
import {
  DefinitionProblem,
  DuplicateStateName,
  DuplicateTransition,
  NoEndingState,
  UnknownFrom,
  UnknownInitial,
  UnknownName,
  UnknownTo,
  UnreachableState
} from "./DefinitionProblem.schema.ts"
import type { Transition, WorkflowDefinition } from "./WorkflowDefinition.schema.ts"

const knownNames = (definition: WorkflowDefinition): HashSet.HashSet<string> =>
  A.reduce(definition.states, HashSet.empty<string>(), (names, state) =>
    HashSet.has(names, state.name) ? names : HashSet.add(names, state.name)
  )

const reachableFrom: {
  (
    initial: string,
    known: HashSet.HashSet<string>
  ): (transitions: ReadonlyArray<Pick<Transition, "from" | "to">>) => HashSet.HashSet<string>
  (
    transitions: ReadonlyArray<Pick<Transition, "from" | "to">>,
    initial: string,
    known: HashSet.HashSet<string>
  ): HashSet.HashSet<string>
} = dual(
  3,
  (
    transitions: ReadonlyArray<Pick<Transition, "from" | "to">>,
    initial: string,
    known: HashSet.HashSet<string>
  ): HashSet.HashSet<string> => {
    if (!HashSet.has(known, initial)) return HashSet.empty()
    const queue = [initial]
    let seen = HashSet.make(initial)
    for (const current of queue) {
      for (const transition of transitions) {
        if (transition.from !== current || !HashSet.has(known, transition.to) || HashSet.has(seen, transition.to))
          continue
        seen = HashSet.add(seen, transition.to)
        queue.push(transition.to)
      }
    }
    return seen
  }
)

const nextCount: {
  (event: string): (events: MutableHashMap.MutableHashMap<string, number>) => number
  (events: MutableHashMap.MutableHashMap<string, number>, event: string): number
} = dual(2, (events: MutableHashMap.MutableHashMap<string, number>, event: string): number => {
  let count = 1
  if (MutableHashMap.has(events, event)) {
    MutableHashMap.modify(events, event, (held: number) => {
      count = held + 1
      return count
    })
  } else {
    MutableHashMap.set(events, event, count)
  }
  return count
})

const eventsOf: {
  (
    from: string
  ): (
    counts: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, number>>
  ) => MutableHashMap.MutableHashMap<string, number>
  (
    counts: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, number>>,
    from: string
  ): MutableHashMap.MutableHashMap<string, number>
} = dual(
  2,
  (
    counts: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, number>>,
    from: string
  ): MutableHashMap.MutableHashMap<string, number> => {
    let events = MutableHashMap.empty<string, number>()
    if (MutableHashMap.has(counts, from)) {
      MutableHashMap.modify(counts, from, (held: MutableHashMap.MutableHashMap<string, number>) => {
        events = held
        return held
      })
    } else {
      MutableHashMap.set(counts, from, events)
    }
    return events
  }
)

/** Each state name given a second time, in the order the states are listed. */
const repeatedStates = (definition: WorkflowDefinition): ReadonlyArray<DefinitionProblem> => {
  const problems: Array<DefinitionProblem> = []
  const seen = MutableHashSet.empty<string>()
  for (const state of definition.states) {
    if (MutableHashSet.has(seen, state.name)) problems.push(DuplicateStateName.make({ name: state.name }))
    else MutableHashSet.add(seen, state.name)
  }
  return problems
}

/** The start, when no state has its name. */
const unknownStart = (definition: WorkflowDefinition): ReadonlyArray<DefinitionProblem> =>
  HashSet.has(knownNames(definition), definition.initial) ? [] : [UnknownInitial.make({ state: definition.initial })]

/** Each transition's unknown ends, and each state and event pair given a second time. */
const transitionProblems = (definition: WorkflowDefinition): ReadonlyArray<DefinitionProblem> => {
  const problems: Array<DefinitionProblem> = []
  const known = knownNames(definition)
  const pairCounts = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, number>>()
  for (const transition of definition.transitions) {
    if (!HashSet.has(known, transition.from)) {
      problems.push(UnknownFrom.make({ state: transition.from, event: transition.event }))
    }
    if (!HashSet.has(known, transition.to)) {
      problems.push(UnknownTo.make({ state: transition.to, event: transition.event }))
    }
    const count = pairCounts.pipe(eventsOf(transition.from), nextCount(transition.event))
    if (count === 2) problems.push(DuplicateTransition.make({ from: transition.from, event: transition.event }))
  }
  return problems
}

/** A definition with no ending state. */
const missingEnding = (definition: WorkflowDefinition): ReadonlyArray<DefinitionProblem> =>
  A.some(definition.states, (state) => state.ending) ? [] : [NoEndingState.make({})]

/** Each state the start cannot reach, said once. */
const unreachableStates = (definition: WorkflowDefinition): ReadonlyArray<DefinitionProblem> => {
  const problems: Array<DefinitionProblem> = []
  const reached = reachableFrom(definition.transitions, definition.initial, knownNames(definition))
  const reported = MutableHashSet.empty<string>()
  for (const state of definition.states) {
    if (HashSet.has(reached, state.name) || MutableHashSet.has(reported, state.name)) continue
    MutableHashSet.add(reported, state.name)
    problems.push(UnreachableState.make({ name: state.name }))
  }
  return problems
}

/** Each guard or action a transition names that the catalogue does not hold, in the order they are named. */
const unknownOf = (offered: {
  readonly role: UnknownName["role"]
  readonly catalogue: ReadonlyArray<CatalogName>
  readonly used: ReadonlyArray<CatalogName>
}): ReadonlyArray<DefinitionProblem> => {
  const names = HashSet.fromIterable(offered.catalogue)
  return A.map(
    A.filter(offered.used, (name) => !HashSet.has(names, name)),
    (name) => UnknownName.make({ role: offered.role, name })
  )
}

/**
 * The problems that stop a definition being saved, in a fixed order.
 *
 * **Details**
 *
 * Repeated state names come first, then an unknown start, then each transition's unknown ends and a repeated state
 * and event, then a missing ending state, then each unreachable state, then each unknown guard and each unknown
 * action. An ending state that cannot be reached is unreachable, and is not also reported as a missing ending.
 *
 * @category getters
 */
export const checkDefinition: {
  /**
   * Data-last. Capture the catalogue, then offer a definition.
   *
   * **Example** (Check one ending state)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { checkDefinition } from "@beep/workflow/CheckDefinition"
   * import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
   *
   * const definition = WorkflowDefinition.make({
   *   id: "order-approval",
   *   version: 1,
   *   states: [WorkflowState.make({ name: "Approved", ending: true })],
   *   initial: "Approved"
   * })
   *
   * pipe(definition, checkDefinition([], [])).length
   * // => 0
   * ```
   */
  (
    guards: ReadonlyArray<CatalogName>,
    actions: ReadonlyArray<CatalogName>
  ): (definition: WorkflowDefinition) => ReadonlyArray<DefinitionProblem>
  /**
   * Data-first. Offer the definition and the catalogue together.
   *
   * **Example** (Accept a definition that only ends)
   *
   * ```ts
   * import { checkDefinition } from "@beep/workflow/CheckDefinition"
   * import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
   *
   * const definition = WorkflowDefinition.make({
   *   id: "order-approval",
   *   version: 1,
   *   states: [WorkflowState.make({ name: "Approved", ending: true })],
   *   initial: "Approved"
   * })
   *
   * checkDefinition(definition, [], []).length
   * // => 0
   * ```
   */
  (
    definition: WorkflowDefinition,
    guards: ReadonlyArray<CatalogName>,
    actions: ReadonlyArray<CatalogName>
  ): ReadonlyArray<DefinitionProblem>
} = dual(
  3,
  (
    definition: WorkflowDefinition,
    guards: ReadonlyArray<CatalogName>,
    actions: ReadonlyArray<CatalogName>
  ): ReadonlyArray<DefinitionProblem> => [
    ...repeatedStates(definition),
    ...unknownStart(definition),
    ...transitionProblems(definition),
    ...missingEnding(definition),
    ...unreachableStates(definition),
    ...unknownOf({
      role: "Guard",
      catalogue: guards,
      used: A.flatMap(definition.transitions, (transition: Transition) => transition.guards)
    }),
    ...unknownOf({
      role: "Action",
      catalogue: actions,
      used: A.flatMap(definition.transitions, (transition: Transition) => transition.actions)
    })
  ]
)
