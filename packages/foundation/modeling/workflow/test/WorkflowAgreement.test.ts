/**
 * Saving, stepping and running a workflow agree on which states a submission can reach.
 * Both runners must let a corrected submission through after a refusal without recording an extra step.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { InMemory } from "@alchemy.run/domain"

import { firstDivergence } from "@beep/layer-tests/FirstDivergence"
import { providedBy } from "@beep/layer-tests/ProvidedBy"
import { CatalogName } from "@beep/workflow/CatalogName"
import { checkDefinition } from "@beep/workflow/CheckDefinition"
import { UnreachableState } from "@beep/workflow/DefinitionProblem"
import { step } from "@beep/workflow/Step"
import type { StepOutcome } from "@beep/workflow/StepOutcome"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { Transition, WorkflowDefinition, WorkflowEvent, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import type {
  CatalogMiss,
  DefinitionNotFound,
  DefinitionRefused,
  RunNotFound,
  VersionTaken
} from "@beep/workflow/WorkflowErrors"
import { EventRejected } from "@beep/workflow/WorkflowErrors"
import { WorkflowRunner } from "@beep/workflow/WorkflowRunner"
import { TakenStep, WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"

const draft = WorkflowState.make({ name: "Draft", ending: false })
const approved = WorkflowState.make({ name: "Approved", ending: true })
const submit = Transition.make({ from: "Draft", event: "submit", to: "Approved" })
const allow = CatalogName.make("allow")
const record = CatalogName.make("record")
const approval = WorkflowDefinition.make({
  id: "order-approval",
  version: 1,
  states: [draft, approved],
  initial: "Draft",
  transitions: [Transition.make({ from: "Draft", event: "submit", guards: [allow], actions: [record], to: "Approved" })]
})

describe("Definition and runtime agreement", () => {
  it("reports a state reachable only by leaving an ending state", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved, WorkflowState.make({ name: "Held", ending: false })],
      initial: "Draft",
      transitions: [submit, Transition.make({ from: "Approved", event: "hold", to: "Held" })]
    })
    const start = WorkflowSnapshot.make({ definition, state: "Draft" })
    const first = step(start, WorkflowEvent.make({ name: "submit", payload: {} }), [])
    const second = step(first.snapshot, WorkflowEvent.make({ name: "hold", payload: {} }), [])
    expect([first.kind, second.kind, second.snapshot.state]).toEqual(["Finished", "Refused", "Approved"])
    expect(checkDefinition(definition, [], [])).toEqual([UnreachableState.make({ name: "Held" })])
  })

  it("keeps the alternative route and records both transitions in order", () => {
    const definition = WorkflowDefinition.make({
      id: "order-approval",
      version: 1,
      states: [draft, approved, WorkflowState.make({ name: "Held", ending: false })],
      initial: "Draft",
      transitions: [
        submit,
        Transition.make({ from: "Approved", event: "hold", to: "Held" }),
        Transition.make({ from: "Draft", event: "hold", to: "Held" }),
        Transition.make({ from: "Held", event: "release", to: "Approved" })
      ]
    })
    expect(checkDefinition(definition, [], [])).toEqual([])
    const start = WorkflowSnapshot.make({ definition, state: "Draft" })
    const held = step(start, WorkflowEvent.make({ name: "hold", payload: {} }), [])
    const result = step(held.snapshot, WorkflowEvent.make({ name: "release", payload: {} }), [])
    expect(result.snapshot.steps).toEqual([
      TakenStep.make({ event: "hold", from: "Draft", to: "Held" }),
      TakenStep.make({ event: "release", from: "Held", to: "Approved" })
    ])
  })
})

type RunnerError = DefinitionRefused | VersionTaken | DefinitionNotFound | RunNotFound | EventRejected | CatalogMiss

type Submission = {
  readonly operation: string
  readonly observed: {
    readonly response: Result.Result<StepOutcome, RunNotFound | EventRejected | CatalogMiss>
    readonly snapshot: WorkflowSnapshot
    readonly actions: number
  }
}

const submissions = Effect.fnUntraced(function* (
  actions: Ref.Ref<number>
): Effect.fn.Return<A.NonEmptyReadonlyArray<Submission>, RunnerError, WorkflowDefinitions | WorkflowRunner> {
  const stored = yield* WorkflowDefinitions
  const runner = yield* WorkflowRunner
  yield* stored.save(approval)
  const run = yield* runner.start(approval.id, approval.version)
  const send = Effect.fnUntraced(function* ({
    operation,
    payload
  }: {
    readonly operation: string
    readonly payload: unknown
  }): Effect.fn.Return<Submission, RunNotFound> {
    const response = yield* runner.send(run, "submit", payload).pipe(Effect.result)
    const snapshot = yield* runner.read(run)
    return { operation, observed: { response, snapshot, actions: yield* Ref.get(actions) } }
  })
  return [
    yield* send({ operation: "guard refusal", payload: false }),
    yield* send({ operation: "failed decoding", payload: "invalid" }),
    yield* send({ operation: "corrected submission", payload: true }),
    yield* send({ operation: "repeated delivery", payload: true })
  ]
})

const trace = Effect.fnUntraced(function* (implementation: {
  readonly runner: Layer.Layer<WorkflowRunner, never, WorkflowCatalog | WorkflowDefinitions>
  readonly recordAction: (counter: Ref.Ref<number>) => Effect.Effect<void>
}): Effect.fn.Return<A.NonEmptyReadonlyArray<Submission>, RunnerError> {
  const actions = yield* Ref.make(0)
  const catalogue = WorkflowCatalog.layerMemory({
    guards: [{ name: allow, passes: (event) => event.payload === true }],
    actions: [{ name: record, run: () => implementation.recordAction(actions) }],
    events: [
      {
        name: "submit",
        decode: (payload) =>
          S.decodeUnknownEffect(S.Boolean)(payload).pipe(Effect.mapError(() => EventRejected.make({ event: "submit" })))
      }
    ]
  })
  const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))
  const layer = implementation.runner.pipe(Layer.provide(catalogue), Layer.provideMerge(definitions))
  return yield* submissions(actions).pipe(providedBy(layer))
})

const engine = WorkflowRunner.layerEngine.pipe(Layer.provide(InMemory))
const count = (counter: Ref.Ref<number>) => Ref.update(counter, Num.increment)
const memory = trace({ runner: WorkflowRunner.layerMemory, recordAction: count })

it.live(
  "memory and engine agree on each response, stored history and action count",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RunnerError> {
    const expected = yield* memory
    const actual = yield* trace({ runner: engine, recordAction: count })
    expect(firstDivergence({ expected, actual })).toEqual(O.none())
    const taken = TakenStep.make({ event: "submit", from: "Draft", to: "Approved" })
    expect(
      A.map(expected, ({ observed }) => [observed.snapshot.state, observed.snapshot.steps, observed.actions])
    ).toEqual([
      ["Draft", [], 0],
      ["Draft", [], 0],
      ["Approved", [taken], 1],
      ["Approved", [taken], 1]
    ])
    expect(A.map(expected, ({ observed }) => Result.map(observed.response, (outcome) => outcome.kind))).toEqual([
      Result.succeed("Refused"),
      Result.fail(EventRejected.make({ event: "submit" })),
      Result.succeed("Finished"),
      Result.succeed("Refused")
    ])
  })
)

it.live(
  "detects an action run twice at the corrected submission, before redelivery",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RunnerError> {
    const expected = yield* memory
    const actual = yield* trace({
      runner: engine,
      recordAction: (counter) => count(counter).pipe(Effect.andThen(count(counter)))
    })
    expect(firstDivergence({ expected, actual })).toMatchObject(
      O.some({ position: 3, actual: O.some({ operation: "corrected submission", observed: { actions: 2 } }) })
    )
  })
)

it.live(
  "locates a replayed refusal and a damaged stored history independently",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RunnerError> {
    const expected = yield* memory
    const actual = yield* trace({ runner: engine, recordAction: count })
    const refused = A.headNonEmpty(actual)
    const damaged = WorkflowSnapshot.make({
      definition: approval,
      state: "Approved",
      steps: [TakenStep.make({ event: "submit", from: "Approved", to: "Approved" })]
    })
    for (const defect of [{ response: refused.observed.response }, { snapshot: damaged }]) {
      const broken = A.map(actual, (entry) =>
        entry.operation === "corrected submission"
          ? { operation: entry.operation, observed: { ...entry.observed, ...defect } }
          : entry
      )
      expect(firstDivergence({ expected, actual: broken })).toMatchObject(
        O.some({ position: 3, actual: O.some({ operation: "corrected submission" }) })
      )
    }
  })
)

const decision = WorkflowDefinition.make({
  id: "order-decision",
  version: 1,
  states: [draft, approved, WorkflowState.make({ name: "Denied", ending: true })],
  initial: "Draft",
  transitions: [
    Transition.make({ from: "Draft", event: "approve", actions: [record], to: "Approved" }),
    Transition.make({ from: "Draft", event: "deny", actions: [record], to: "Denied" })
  ]
})

for (const { name, runner } of [
  { name: "memory", runner: WorkflowRunner.layerMemory },
  { name: "engine", runner: engine }
]) {
  for (const interrupt of [false, true]) {
    it.live(
      `${name} serializes duplicate and competing decisions ${interrupt ? "when the caller is interrupted" : "while another run finishes"}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunnerError | Cause.TimeoutError> {
        const entered = yield* Deferred.make<void>()
        const release = yield* Deferred.make<void>()
        const actions = yield* Ref.make<ReadonlyArray<string>>([])
        const catalogue = WorkflowCatalog.layerMemory({
          guards: [],
          events: A.map(["approve", "deny"], (event) => ({ name: event, decode: () => Effect.succeed(true) })),
          actions: [
            {
              name: record,
              run: (event) =>
                Ref.update(actions, A.append(event.name)).pipe(
                  Effect.andThen(
                    event.name === "approve"
                      ? Deferred.succeed(entered, undefined).pipe(Effect.andThen(Deferred.await(release)))
                      : Effect.void
                  )
                )
            }
          ]
        })
        const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))
        const layer = runner.pipe(Layer.provide(catalogue), Layer.provideMerge(definitions))
        yield* Effect.gen(function* () {
          const stored = yield* WorkflowDefinitions
          const service = yield* WorkflowRunner
          yield* stored.save(decision)
          const run = yield* service.start(decision.id, decision.version)
          const other = yield* service.start(decision.id, decision.version)
          const first = yield* service.send(run, "approve", true).pipe(Effect.forkChild({ startImmediately: true }))
          yield* Deferred.await(entered)
          if (interrupt) {
            yield* Fiber.interrupt(first).pipe(Effect.forkChild({ startImmediately: true }))
          }
          const duplicate = yield* service.send(run, "approve", true).pipe(Effect.forkChild({ startImmediately: true }))
          const competing = yield* service.send(run, "deny", true).pipe(Effect.forkChild({ startImmediately: true }))
          const independent = yield* service
            .send(other, "deny", true)
            .pipe(Effect.timeout("2 seconds"), Effect.ensuring(Deferred.succeed(release, undefined)))
          expect(independent.kind).toBe("Finished")
          if (interrupt) {
            const exit = yield* Fiber.await(first)
            expect(Exit.hasInterrupts(exit)).toBe(true)
          } else {
            expect((yield* Fiber.join(first)).kind).toBe("Finished")
          }
          expect((yield* Fiber.join(duplicate)).kind).toBe("Refused")
          expect((yield* Fiber.join(competing)).kind).toBe("Refused")
          const recorded = yield* Ref.get(actions)
          expect(recorded).toEqual(["approve", "deny"])
          expect((yield* service.read(run)).steps).toEqual([
            TakenStep.make({ event: "approve", from: "Draft", to: "Approved" })
          ])
          expect((yield* service.read(other)).state).toBe("Denied")
        }).pipe(providedBy(layer))
      })
    )
  }
}
