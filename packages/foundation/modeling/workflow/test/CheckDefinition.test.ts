/**
 * `checkDefinition` names each problem a save must show, and none for a definition a catalogue can run. A check that
 * drops reachability is shown to miss the state the real check names.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { CatalogName } from "@beep/workflow/CatalogName"
import { checkDefinition } from "@beep/workflow/CheckDefinition"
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
} from "@beep/workflow/DefinitionProblem"
import { Transition, WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"

const allow = CatalogName.make("allow")
const record = CatalogName.make("record")
const draft = WorkflowState.make({ name: "Draft", ending: false })
const approved = WorkflowState.make({ name: "Approved", ending: true })
const held = WorkflowState.make({ name: "Held", ending: false })

const checkSkippingReachability = (definition: WorkflowDefinition): ReadonlyArray<DefinitionProblem> =>
  A.filter(checkDefinition(definition, [], []), (problem) => !DefinitionProblem.guards.UnreachableState(problem))

describe("checkDefinition", () => {
  it("accepts a definition whose states connect and whose names are in the catalogue", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved],
      initial: "Draft",
      transitions: [
        Transition.make({ from: "Draft", event: "submit", guards: [allow], actions: [record], to: "Approved" })
      ]
    })
    expect(checkDefinition(definition, [allow], [record])).toEqual([])
  })

  it("names an unreachable state", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved],
      initial: "Draft"
    })
    expect(checkDefinition(definition, [], [])).toEqual([UnreachableState.make({ name: "Approved" })])
  })

  it("names an unknown guard and an unknown action", () => {
    const missing = CatalogName.make("no-such")
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved],
      initial: "Draft",
      transitions: [
        Transition.make({ from: "Draft", event: "submit", guards: [missing], actions: [missing], to: "Approved" })
      ]
    })
    expect(checkDefinition(definition, [allow], [record])).toEqual([
      UnknownName.make({ role: "Guard", name: missing }),
      UnknownName.make({ role: "Action", name: missing })
    ])
  })

  it("names a definition with no ending state", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, held],
      initial: "Draft",
      transitions: [Transition.make({ from: "Draft", event: "hold", to: "Held" })]
    })
    expect(checkDefinition(definition, [], [])).toEqual([NoEndingState.make({})])
  })

  it("names two transitions on one state and event", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved],
      initial: "Draft",
      transitions: [
        Transition.make({ from: "Draft", event: "submit", to: "Approved" }),
        Transition.make({ from: "Draft", event: "submit", to: "Draft" })
      ]
    })
    expect(checkDefinition(definition, [], [])).toEqual([DuplicateTransition.make({ from: "Draft", event: "submit" })])
  })

  it("names a repeated state, an unknown start and unknown transition ends", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, WorkflowState.make({ name: "Draft", ending: true })],
      initial: "Missing",
      transitions: [Transition.make({ from: "Ghost", event: "submit", to: "Nowhere" })]
    })
    expect(checkDefinition(definition, [], [])).toEqual([
      DuplicateStateName.make({ name: "Draft" }),
      UnknownInitial.make({ state: "Missing" }),
      UnknownFrom.make({ state: "Ghost", event: "submit" }),
      UnknownTo.make({ state: "Nowhere", event: "submit" }),
      NoEndingState.make({}),
      UnreachableState.make({ name: "Draft" })
    ])
  })

  it("a check that skips reachability misses an unreachable state", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved],
      initial: "Draft"
    })
    expect(A.some(checkDefinition(definition, [], []), DefinitionProblem.guards.UnreachableState)).toBe(true)
    expect(A.some(checkSkippingReachability(definition), DefinitionProblem.guards.UnreachableState)).toBe(false)
  })
})
