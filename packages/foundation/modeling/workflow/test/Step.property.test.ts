/**
 * `step` stays inside the definition it was given, refuses a finished workflow, and keeps the version the run
 * started on. A reducer that ignores a guard is shown to move where the real one refuses.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { CatalogName } from "@beep/workflow/CatalogName"
import { step } from "@beep/workflow/Step"
import { StepOutcome, StepRefusal } from "@beep/workflow/StepOutcome"
import { Transition, WorkflowDefinition, WorkflowEvent, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"

const stateName = LiteralKit(["A", "B", "C"])
const allow = CatalogName.make("allow")
const names = HashSet.make("A", "B", "C")

const events = S.Array(
  S.Struct({
    name: LiteralKit(["Go", "Stop", "Other"]),
    pass: S.Boolean
  })
).check(S.isMaxLength(6))

const stepIgnoringGuards = (input: {
  readonly snapshot: WorkflowSnapshot
  readonly event: WorkflowEvent
  readonly answers: ReadonlyArray<{ readonly name: CatalogName; readonly passed: boolean }>
}): StepOutcome =>
  step(
    input.snapshot,
    input.event,
    A.map(input.answers, (answer) => ({ name: answer.name, passed: true }))
  )

const order = (input: { readonly version: number; readonly to: string }): WorkflowDefinition =>
  WorkflowDefinition.make({
    id: "order-approval",
    version: input.version,
    states: [
      WorkflowState.make({ name: "Draft", ending: false }),
      WorkflowState.make({ name: input.to, ending: true })
    ],
    initial: "Draft",
    transitions: [Transition.make({ from: "Draft", event: "submit", to: input.to })]
  })

describe("step", () => {
  it.prop(
    "never leaves a state the definition does not hold, and refuses every event after it finishes",
    [
      S.Struct({
        start: stateName,
        endingA: S.Boolean,
        endingB: S.Boolean,
        endingC: S.Boolean,
        transitions: S.Array(
          S.Struct({
            from: stateName,
            event: LiteralKit(["Go", "Stop"]),
            to: stateName
          })
        ).check(S.isMaxLength(5)),
        events
      })
    ],
    ([sample]) => {
      const definition = WorkflowDefinition.make({
        id: "sample",
        version: 1,
        states: [
          WorkflowState.make({ name: "A", ending: sample.endingA }),
          WorkflowState.make({ name: "B", ending: sample.endingB }),
          WorkflowState.make({ name: "C", ending: sample.endingC })
        ],
        initial: sample.start,
        transitions: A.map(sample.transitions, (transition) =>
          Transition.make({ from: transition.from, event: transition.event, to: transition.to, guards: [allow] })
        )
      })
      let snapshot = WorkflowSnapshot.make({ definition, state: sample.start })
      let finished = false
      for (const event of sample.events) {
        const before = snapshot
        const outcome = step(snapshot, WorkflowEvent.make({ name: event.name, payload: {} }), [
          { name: allow, passed: event.pass }
        ])
        StepOutcome.match(outcome, {
          Refused: (refused) => {
            expect(refused.snapshot).toBe(before)
            if (finished) expect(StepRefusal.guards.AlreadyFinished(refused.refusal)).toBe(true)
          },
          Moved: (moved) => {
            expect(finished).toBe(false)
            expect(HashSet.has(names, moved.snapshot.state)).toBe(true)
            expect(moved.snapshot.definition).toBe(definition)
            snapshot = moved.snapshot
          },
          Finished: (done) => {
            expect(finished).toBe(false)
            expect(HashSet.has(names, done.snapshot.state)).toBe(true)
            expect(done.snapshot.definition).toBe(definition)
            snapshot = done.snapshot
            finished = true
          }
        })
      }
    },
    { arbitrary: { runs: 40 } }
  )

  it.prop(
    "refuses every event once the snapshot is already in an ending state",
    [stateName, events],
    ([start, events]) => {
      const definition = WorkflowDefinition.make({
        id: "sample",
        version: 1,
        states: [
          WorkflowState.make({ name: "A", ending: true }),
          WorkflowState.make({ name: "B", ending: true }),
          WorkflowState.make({ name: "C", ending: true })
        ],
        initial: start
      })
      const snapshot = WorkflowSnapshot.make({ definition, state: start })
      for (const event of events) {
        const outcome = step(snapshot, WorkflowEvent.make({ name: event.name, payload: {} }), [])
        expect(StepOutcome.guards.Refused(outcome)).toBe(true)
        StepOutcome.match(outcome, {
          Refused: (refused) => {
            expect(StepRefusal.guards.AlreadyFinished(refused.refusal)).toBe(true)
            expect(refused.snapshot).toBe(snapshot)
          },
          Moved: () => expect(StepOutcome.guards.Refused(outcome)).toBe(true),
          Finished: () => expect(StepOutcome.guards.Refused(outcome)).toBe(true)
        })
      }
    },
    { arbitrary: { runs: 20 } }
  )

  it("keeps the definition the snapshot started on when a later version would go elsewhere", () => {
    const started = order({ version: 1, to: "Approved" })
    const later = order({ version: 2, to: "Held" })
    const event = WorkflowEvent.make({ name: "submit", payload: {} })
    const onFirst = step(WorkflowSnapshot.make({ definition: started, state: "Draft" }), event, [])
    const onLater = step(WorkflowSnapshot.make({ definition: later, state: "Draft" }), event, [])
    StepOutcome.match(onFirst, {
      Finished: (done) => {
        expect(done.snapshot.state).toBe("Approved")
        expect(done.snapshot.definition).toBe(started)
        expect(done.snapshot.definition.version).toBe(1)
      },
      Moved: () => expect(StepOutcome.guards.Finished(onFirst)).toBe(true),
      Refused: () => expect(StepOutcome.guards.Finished(onFirst)).toBe(true)
    })
    StepOutcome.match(onLater, {
      Finished: (done) => {
        expect(done.snapshot.state).toBe("Held")
        expect(done.snapshot.definition.version).toBe(2)
      },
      Moved: () => expect(StepOutcome.guards.Finished(onLater)).toBe(true),
      Refused: () => expect(StepOutcome.guards.Finished(onLater)).toBe(true)
    })
  })

  it("a reducer that ignores a guard moves when the guard did not pass", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [
        WorkflowState.make({ name: "Draft", ending: false }),
        WorkflowState.make({ name: "Review", ending: false })
      ],
      initial: "Draft",
      transitions: [Transition.make({ from: "Draft", event: "submit", to: "Review", guards: [allow] })]
    })
    const snapshot = WorkflowSnapshot.make({ definition, state: "Draft" })
    const event = WorkflowEvent.make({ name: "submit", payload: {} })
    const answers = [{ name: allow, passed: false }]
    const refused = step(snapshot, event, answers)
    expect(StepOutcome.guards.Refused(refused)).toBe(true)
    StepOutcome.match(refused, {
      Refused: (outcome) => expect(StepRefusal.guards.GuardRefused(outcome.refusal)).toBe(true),
      Moved: () => expect(StepOutcome.guards.Refused(refused)).toBe(true),
      Finished: () => expect(StepOutcome.guards.Refused(refused)).toBe(true)
    })
    expect(StepOutcome.guards.Moved(stepIgnoringGuards({ snapshot, event, answers }))).toBe(true)
  })
})
