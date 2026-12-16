/**
 * The runner on the saga engine's in-memory test layer. A failed action is journaled: resume replays the stored exit,
 * the effect runs once, and the run does not succeed.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Workflow from "effect/workflow/Workflow"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import { InMemory } from "@alchemy.run/domain"

import { CatalogName } from "@beep/workflow/CatalogName"
import { StepOutcome } from "@beep/workflow/StepOutcome"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { Transition, WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import {
  CatalogMiss,
  DefinitionNotFound,
  DefinitionRefused,
  EventRejected,
  RunNotFound,
  VersionTaken
} from "@beep/workflow/WorkflowErrors"
import { CustomerRun, WorkflowRunner } from "@beep/workflow/WorkflowRunner"

class ActionDied extends S.TaggedError<ActionDied, { readonly brand: unique symbol }>()("ActionDied", {}) {}

const allow = CatalogName.make("allow")
const record = CatalogName.make("record")

const approval = WorkflowDefinition.make({
  id: "order-approval",
  version: 1,
  states: [
    WorkflowState.make({ name: "Draft", ending: false }),
    WorkflowState.make({ name: "Approved", ending: true })
  ],
  initial: "Draft",
  transitions: [Transition.make({ from: "Draft", event: "submit", guards: [allow], actions: [record], to: "Approved" })]
})

let recorded = 0
let failOnce = false

const catalogue = WorkflowCatalog.layerMemory({
  guards: [{ name: allow, passes: (event) => event.name === "submit" }],
  actions: [
    {
      name: record,
      run: () =>
        Effect.sync(() => {
          recorded = recorded + 1
        }).pipe(
          Effect.andThen(
            Effect.suspend(() => (failOnce && recorded === 1 ? Effect.die(ActionDied.make({})) : Effect.void))
          )
        )
    }
  ],
  events: [
    {
      name: "submit",
      decode: (payload) =>
        S.decodeUnknownEffect(S.Json)(payload).pipe(Effect.mapError(() => EventRejected.make({ event: "submit" })))
    }
  ]
})

const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))

const engine = WorkflowRunner.layerEngine.pipe(
  Layer.provide(catalogue),
  Layer.provideMerge(definitions),
  Layer.provideMerge(InMemory)
)

type RunnerError = DefinitionRefused | VersionTaken | DefinitionNotFound | RunNotFound | EventRejected | CatalogMiss

const awaitComplete = (id: string) =>
  CustomerRun.poll(id).pipe(
    Effect.flatMap((result) =>
      O.match(result, {
        onNone: () => Effect.fail("still running"),
        onSome: (value) => (S.is(Workflow.Suspended)(value) ? Effect.fail("still running") : Effect.succeed(value))
      })
    ),
    Effect.retry({ schedule: Schedule.spaced("20 millis"), times: 100 })
  )

describe("WorkflowRunner on the saga engine", () => {
  it.layer(engine, { excludeTestServices: true, buildPerTest: true })((it) => {
    it.effect(
      "runs a catalogue action once and finishes the workflow",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunnerError, WorkflowDefinitions | WorkflowRunner> {
        recorded = 0
        failOnce = false
        const stored = yield* WorkflowDefinitions
        const runner = yield* WorkflowRunner
        yield* stored.save(approval)
        const run = yield* runner.start(approval.id, approval.version)
        const outcome = yield* runner.send(run, "submit", {})
        expect(StepOutcome.guards.Finished(outcome)).toBe(true)
        expect(recorded).toBe(1)
        const snapshot = yield* runner.read(run)
        expect(snapshot.state).toBe("Approved")
      })
    )

    it.effect(
      "resubmission after an action defect keeps its journal even when another event was rejected",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunnerError, WorkflowDefinitions | WorkflowRunner> {
        recorded = 0
        failOnce = true
        const stored = yield* WorkflowDefinitions
        const runner = yield* WorkflowRunner
        yield* stored.save(approval)
        const run = yield* runner.start(approval.id, approval.version)
        const first = yield* runner.send(run, "submit", {}).pipe(Effect.exit)
        const rejected = yield* runner.send(run, "unknown", {}).pipe(Effect.result)
        assertFailure(rejected, EventRejected.make({ event: "unknown" }))
        const again = yield* runner.send(run, "submit", {}).pipe(Effect.exit)
        expect([Exit.isFailure(first), Exit.isFailure(again), recorded]).toEqual([true, true, 1])
        expect((yield* runner.read(run)).steps).toEqual([])
      })
    )

    it.effect(
      "journals a failed action: resume replays the stored exit, the effect runs once, and the run does not succeed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RunnerError | string,
        WorkflowDefinitions | WorkflowRunner | WorkflowEngine.WorkflowEngine
      > {
        recorded = 0
        failOnce = true
        const stored = yield* WorkflowDefinitions
        const runner = yield* WorkflowRunner
        yield* stored.save(approval)
        const run = yield* runner.start(approval.id, approval.version)
        const id = yield* CustomerRun.execute({ run, event: "submit", payload: {}, step: 0 }, { discard: true })
        const first = yield* awaitComplete(id)
        yield* CustomerRun.resume(id)
        const again = yield* awaitComplete(id)
        expect({
          recorded,
          firstFailed: Exit.isFailure(first.exit),
          stayedFailed: Exit.isFailure(again.exit)
        }).toEqual({
          recorded: 1,
          firstFailed: true,
          stayedFailed: true
        })
      })
    )
  })
})
