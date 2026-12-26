/**
 * The retry schedule of the platform's sagas (`stepSchedule`) and the step that runs it (`retriedStep`). The schedule
 * is read on the test clock over thirty days: tries ever further apart, at most an hour, without an end. The step runs
 * on the saga engine's in-memory layer: a step that is not ready twice is tried again and succeeds on its third try, a
 * finished run resumed does not try again, a step that is still not ready at its fifth try says so once in the log, and
 * on a schedule that ends a step whose tries are spent fails the run.
 *
 * The one thing not to break: a step that found the platform not ready is tried again, never failed at the first try,
 * and a try that finished is never run twice.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertExitSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as References from "effect/References"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as TestClock from "effect/testing/TestClock"
import * as Workflow from "effect/workflow/Workflow"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"

import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable, storageInBackground } from "@inventory/kernel/Storage"

import { retriedStep, stepSchedule } from "../src/internal/stepRetry.ts"

describe("stepSchedule", () => {
  it.effect(
    "tries 10 s, 30 s, 90 s and 270 s after the try before and so on, then once an hour, and never gives up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const at = yield* Ref.make<ReadonlyArray<number>>([])
      const notReady = Clock.currentTimeMillis.pipe(
        Effect.flatMap((now) => Ref.update(at, A.append(now))),
        Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
      )
      const fiber = yield* Effect.forkChild(notReady.pipe(Effect.retry(stepSchedule), Effect.exit))
      yield* TestClock.adjust("30 days")
      const tries = yield* Ref.get(at)
      expect(A.take(tries, 9)).toEqual([
        0, 10_000, 40_000, 130_000, 400_000, 1_210_000, 3_640_000, 7_240_000, 10_840_000
      ])
      expect(tries.length).toBeGreaterThan(700)
      expect(fiber.pollUnsafe()).toBeUndefined()
      yield* Fiber.interrupt(fiber)
    })
  )
})

/** One saga step under `retriedStep`, not ready for its first `failures` tries. */
const Probe = Workflow.make("StepRetryProbe", {
  payload: { failures: S.Int, run: S.String },
  success: S.Int,
  idempotencyKey: ({ run }) => run
})

/** Every try of the probe's step, counted by run. */
let tries = 0

/** A short schedule of the same kind, so the engine's real clock passes it in milliseconds: three more tries. */
const quick = Schedule.max([Schedule.spaced("10 millis"), Schedule.recurs(3)])

/** The same with seven more tries: past the fifth, which says it is late. */
const longer = Schedule.max([Schedule.spaced("10 millis"), Schedule.recurs(7)])

/** Every line the probe's runs logged. */
const said: Array<{ readonly level: string; readonly annotations: Readonly<Record<string, unknown>> }> = []

const keeping = Logger.make(({ fiber, logLevel }) => {
  said.push({ level: logLevel, annotations: { ...fiber.getRef(References.CurrentLogAnnotations) } })
})

const probe = Probe.toLayer(
  Effect.fnUntraced(function* ({
    failures,
    run
  }): Effect.fn.Return<number, never, WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> {
    return yield* retriedStep({
      name: "StepRetryProbe.step",
      success: S.Int,
      execute: Effect.suspend(() => {
        tries = tries + 1
        if (tries > failures) return Effect.succeed(tries)
        if (run === "invariant") return Effect.die(Invariant.make({ message: "Invalid command" }))
        if (run === "gate") return Effect.fail(StorageUnavailable.make({ during: "Write" })).pipe(storageInBackground)
        return Effect.fail(StorageUnavailable.make({ during: "Read" }))
      }),
      why: "the probe's store was not reached",
      schedule: run === "late" ? longer : quick
    })
  })
).pipe(Layer.provideMerge(Domain.InMemory), Layer.provideMerge(Logger.layer([keeping])))

const awaitComplete = (id: string) =>
  Probe.poll(id).pipe(
    Effect.flatMap((result) =>
      O.match(result, {
        onNone: () => Effect.fail("still running"),
        onSome: (value) => (S.is(Workflow.Suspended)(value) ? Effect.fail("still running") : Effect.succeed(value))
      })
    ),
    Effect.retry({ schedule: Schedule.spaced("20 millis"), times: 100 })
  )

describe("retriedStep on the saga engine", () => {
  it.layer(probe, { excludeTestServices: true, buildPerTest: true })((it) => {
    it.effect(
      "a step not ready twice is tried again and succeeds on its third try; a resume does not try it again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string, WorkflowEngine.WorkflowEngine> {
        tries = 0
        const id = yield* Probe.execute({ failures: 2, run: "twice" }, { discard: true })
        const first = yield* awaitComplete(id)
        yield* Probe.resume(id)
        const again = yield* awaitComplete(id)
        assertExitSuccess(first.exit, 3)
        assertExitSuccess(again.exit, 3)
        expect(tries).toBe(3)
      })
    )

    it.effect(
      "retries a storage defect from the aggregate gate and preserves an unrelated defect",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string, WorkflowEngine.WorkflowEngine> {
        tries = 0
        const gate = yield* Probe.execute({ failures: 1, run: "gate" }, { discard: true })
        const recovered = yield* awaitComplete(gate)
        assertExitSuccess(recovered.exit, 2)
        expect(tries).toBe(2)
        tries = 0
        const invalid = yield* Probe.execute({ failures: 1, run: "invariant" }, { discard: true })
        const stopped = yield* awaitComplete(invalid)
        expect({ failed: Exit.isFailure(stopped.exit), tries }).toEqual({ failed: true, tries: 1 })
      })
    )

    it.effect(
      "a step still not ready at its fifth try is one error in the log, and goes through when it is ready",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string, WorkflowEngine.WorkflowEngine> {
        tries = 0
        said.length = 0
        const id = yield* Probe.execute({ failures: 6, run: "late" }, { discard: true })
        const done = yield* awaitComplete(id)
        assertExitSuccess(done.exit, 7)
        expect(A.filter(said, ({ level }) => level === "Error")).toEqual([
          {
            level: "Error",
            annotations: {
              "app.saga": "StepRetryProbe",
              "app.saga.run": id,
              "app.step": "StepRetryProbe.step",
              "error.type": "StorageUnavailable"
            }
          }
        ])
      })
    )

    it.effect(
      "a step whose four tries are all not ready fails the run, and is tried no more",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string, WorkflowEngine.WorkflowEngine> {
        tries = 0
        const id = yield* Probe.execute({ failures: 10, run: "spent" }, { discard: true })
        const done = yield* awaitComplete(id)
        yield* Probe.resume(id)
        const again = yield* awaitComplete(id)
        expect({ failed: Exit.isFailure(done.exit), stayedFailed: Exit.isFailure(again.exit), tries }).toEqual({
          failed: true,
          stayedFailed: true,
          tries: 4
        })
      })
    )
  })
})
