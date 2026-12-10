/**
 * The first vertical slice, in memory. A two-state workflow is saved, a second is refused for an unknown action, and
 * the first is stepped to its end. A later version does not move a run that has already started.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { CatalogName } from "@beep/workflow/CatalogName"
import { UnknownName } from "@beep/workflow/DefinitionProblem"
import { StepOutcome } from "@beep/workflow/StepOutcome"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { Transition, WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import {
  CatalogMiss,
  CheckBypassed,
  DefinitionNotFound,
  DefinitionRefused,
  EventRejected,
  RunNotFound,
  VersionTaken
} from "@beep/workflow/WorkflowErrors"
import { WorkflowRunner } from "@beep/workflow/WorkflowRunner"

const allow = CatalogName.make("allow")
const record = CatalogName.make("record")
const missing = CatalogName.make("no-such")
const draft = WorkflowState.make({ name: "Draft", ending: false })
const approved = WorkflowState.make({ name: "Approved", ending: true })
const held = WorkflowState.make({ name: "Held", ending: true })

const approval = WorkflowDefinition.make({
  id: "order-approval",
  version: 1,
  states: [draft, approved],
  initial: "Draft",
  transitions: [Transition.make({ from: "Draft", event: "submit", guards: [allow], actions: [record], to: "Approved" })]
})

const unknownAction = WorkflowDefinition.make({
  id: "order-review",
  version: 1,
  states: [draft, approved],
  initial: "Draft",
  transitions: [
    Transition.make({ from: "Draft", event: "submit", guards: [allow], actions: [missing], to: "Approved" })
  ]
})

const later = WorkflowDefinition.make({
  id: "order-approval",
  version: 2,
  states: [draft, held],
  initial: "Draft",
  transitions: [Transition.make({ from: "Draft", event: "submit", guards: [allow], actions: [record], to: "Held" })]
})

let recorded = 0

const catalogue = WorkflowCatalog.layerMemory({
  guards: [{ name: allow, passes: (event) => event.name === "submit" }],
  actions: [
    {
      name: record,
      run: (event) =>
        Effect.sync(() => {
          recorded = recorded + (event.name === "submit" ? 1 : 0)
        })
    }
  ],
  events: [
    {
      name: "submit",
      decode: (payload) =>
        S.decodeUnknownEffect(S.Json)(payload).pipe(Effect.mapError(() => EventRejected.make({ name: "submit" })))
    }
  ]
})

const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))

const memory = WorkflowRunner.layerMemory.pipe(
  Layer.provide(definitions),
  Layer.provide(catalogue),
  Layer.merge(definitions)
)

type StoryError = DefinitionRefused | VersionTaken | DefinitionNotFound | RunNotFound | EventRejected | CatalogMiss

const story = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  StoryError,
  WorkflowCatalog | WorkflowDefinitions | WorkflowRunner
> {
  recorded = 0
  const stored = yield* WorkflowDefinitions
  const runner = yield* WorkflowRunner
  const saved = yield* stored.save(approval)
  yield* stored.save(unknownAction).pipe(
    Effect.matchEffect({
      onFailure: (error) =>
        Effect.sync(() => {
          expect(S.is(DefinitionRefused)(error)).toBe(true)
          if (S.is(DefinitionRefused)(error)) {
            expect(error.problems).toEqual([UnknownName.make({ role: "Action", name: missing })])
          }
        }),
      onSuccess: () => Effect.die(CheckBypassed.make({ message: "an unknown action was saved" }))
    })
  )
  const started = yield* runner.start(saved.id, saved.version)
  yield* stored.save(later)
  const outcome = yield* runner.send(started, "submit", {})
  StepOutcome.match(outcome, {
    Finished: (done) => {
      expect(done.snapshot.state).toBe("Approved")
      expect(done.snapshot.definition.version).toBe(1)
      expect(done.snapshot.definition).toBe(saved)
    },
    Moved: () => expect(StepOutcome.guards.Finished(outcome)).toBe(true),
    Refused: () => expect(StepOutcome.guards.Finished(outcome)).toBe(true)
  })
  const snapshot = yield* runner.read(started)
  expect(snapshot.state).toBe("Approved")
  expect(snapshot.definition.version).toBe(1)
  expect(recorded).toBe(1)
  const next = yield* runner.start(later.id, later.version)
  const onLater = yield* runner.send(next, "submit", {})
  StepOutcome.match(onLater, {
    Finished: (done) => {
      expect(done.snapshot.state).toBe("Held")
      expect(done.snapshot.definition.version).toBe(2)
    },
    Moved: () => expect(StepOutcome.guards.Finished(onLater)).toBe(true),
    Refused: () => expect(StepOutcome.guards.Finished(onLater)).toBe(true)
  })
  expect(recorded).toBe(2)
})

describe("WorkflowRunner", () => {
  it.effect(
    "saves a two-state workflow, refuses an unknown action, and steps the first run to its end on the version it started on",
    story().pipe(Effect.provide(memory))
  )
})
