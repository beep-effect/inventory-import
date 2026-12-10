/**
 * The workflow schemas decode a definition a customer could save and refuse one whose fields are not a definition.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as S from "effect/Schema"

import { CatalogName } from "@beep/workflow/CatalogName"
import { DefinitionProblem, NoEndingState, UnknownName } from "@beep/workflow/DefinitionProblem"
import { AlreadyFinished, Refused, StepOutcome } from "@beep/workflow/StepOutcome"
import { Transition, WorkflowDefinition, WorkflowEvent, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"

const draft = WorkflowState.make({ name: "Draft", ending: false })
const approved = WorkflowState.make({ name: "Approved", ending: true })
const submit = Transition.make({
  from: "Draft",
  event: "submit",
  guards: [CatalogName.make("has-approver")],
  actions: [CatalogName.make("record")],
  to: "Approved"
})
const definition = WorkflowDefinition.make({
  id: "order-approval",
  version: 1,
  states: [draft, approved],
  initial: "Draft",
  transitions: [submit]
})

const valid = {
  id: "order-approval",
  version: 1,
  states: [
    { name: "Draft", ending: false },
    { name: "Approved", ending: true }
  ],
  initial: "Draft",
  transitions: [{ from: "Draft", event: "submit", guards: ["has-approver"], actions: ["record"], to: "Approved" }]
}

describe("WorkflowDefinition", () => {
  it("decodes a valid definition", () => {
    assertSome(S.decodeUnknownOption(WorkflowDefinition)(valid), definition)
  })

  it("reads a missing transition list as empty", () => {
    assertSome(
      S.decodeUnknownOption(WorkflowDefinition)({
        id: "order-approval",
        version: 1,
        states: [{ name: "Approved", ending: true }],
        initial: "Approved"
      }),
      WorkflowDefinition.make({
        id: "order-approval",
        version: 1,
        states: [approved],
        initial: "Approved"
      })
    )
  })

  it("refuses a definition with no states", () => {
    assertNone(S.decodeUnknownOption(WorkflowDefinition)({ ...valid, states: [] }))
  })

  it("refuses a version below 1", () => {
    assertNone(S.decodeUnknownOption(WorkflowDefinition)({ ...valid, version: 0 }))
  })

  it("refuses an empty id", () => {
    assertNone(S.decodeUnknownOption(WorkflowDefinition)({ ...valid, id: "" }))
  })
})

describe("the other workflow schemas", () => {
  it("decodes a state, a transition, an event, a problem, a snapshot and an outcome", () => {
    assertSome(S.decodeUnknownOption(WorkflowState)({ name: "Draft", ending: false }), draft)
    assertSome(
      S.decodeUnknownOption(Transition)({ from: "Draft", event: "submit", to: "Approved" }),
      Transition.make({
        from: "Draft",
        event: "submit",
        to: "Approved"
      })
    )
    assertSome(
      S.decodeUnknownOption(WorkflowEvent)({ name: "submit", payload: {} }),
      WorkflowEvent.make({
        name: "submit",
        payload: {}
      })
    )
    assertSome(
      S.decodeUnknownOption(UnknownName)({ kind: "UnknownName", role: "Action", name: "record" }),
      UnknownName.make({ role: "Action", name: CatalogName.make("record") })
    )
    assertSome(S.decodeUnknownOption(DefinitionProblem)({ kind: "NoEndingState" }), NoEndingState.make({}))
    const snapshot = WorkflowSnapshot.make({ definition, state: "Draft" })
    assertSome(S.decodeUnknownOption(WorkflowSnapshot)({ definition, state: "Draft" }), snapshot)
    expect(snapshot.definition).toBe(definition)
    assertSome(
      S.decodeUnknownOption(StepOutcome)({
        kind: "Refused",
        refusal: { kind: "AlreadyFinished" },
        snapshot
      }),
      Refused.make({ refusal: AlreadyFinished.make({}), snapshot })
    )
  })

  it("refuses an empty catalogue name and an event with no payload", () => {
    assertNone(S.decodeUnknownOption(CatalogName)(""))
    assertNone(S.decodeUnknownOption(WorkflowEvent)({ name: "submit" }))
  })
})
