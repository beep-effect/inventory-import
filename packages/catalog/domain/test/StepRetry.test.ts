/**
 * The retry schedule of the platform's sagas (`stepSchedule`) and the step that runs it (`retriedStep`). The schedule
 * is read on the test clock: four more tries, 10 s, 30 s, 90 s and 270 s apart, the last two waits above Effect's
 * in-memory threshold of 60 s. The step runs on the saga engine's in-memory layer: a step that is not ready twice is
 * tried again and succeeds on its third try, a finished run resumed does not try again, and a step whose tries are
 * spent fails the run.
 *
 * The one thing not to break: a step that found the platform not ready is tried again, never failed at the first try,
 * and a try that finished is never run twice.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as TestClock from "effect/testing/TestClock"
import * as Workflow from "effect/workflow/Workflow"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { retriedStep, stepSchedule } from "../src/internal/stepRetry.ts"

describe("stepSchedule", () => {
  it.effect(
    "tries four more times, 10 s, 30 s, 90 s and 270 s after the try before, then gives up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const at = yield* Ref.make<ReadonlyArray<number>>([])
      const notReady = Clock.currentTimeMillis.pipe(
        Effect.flatMap((now) => Ref.update(at, A.append(now))),
        Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
      )
      const fiber = yield* Effect.forkChild(notReady.pipe(Effect.retry(stepSchedule), Effect.exit))
      yield* TestClock.adjust("400 seconds")
      const exit = yield* Fiber.join(fiber)
      const tries = yield* Ref.get(at)
      expect(Exit.isFailure(exit)).toBe(true)
      expect(tries).toEqual([0, 10_000, 40_000, 130_000, 400_000])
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

const probe = Probe.toLayer(
  Effect.fnUntraced(function* ({
    failures
  }): Effect.fn.Return<number, never, WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> {
    return yield* retriedStep({
      name: "StepRetryProbe.step",
      success: S.Int,
      execute: Effect.suspend(() => {
        tries = tries + 1
        return tries <= failures ? Effect.fail(StorageUnavailable.make({ during: "Read" })) : Effect.succeed(tries)
      }),
      why: "the probe's store was not reached",
      schedule: quick
    })
  })
).pipe(Layer.provideMerge(Domain.InMemory))

/** What a finished run returned, if it succeeded. */
const succeeded = <A, E>(exit: Exit.Exit<A, E>): O.Option<A> => (Exit.isSuccess(exit) ? O.some(exit.value) : O.none())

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
        expect({ first: succeeded(first.exit), again: succeeded(again.exit), tries }).toEqual({
          first: O.some(3),
          again: O.some(3),
          tries: 3
        })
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
