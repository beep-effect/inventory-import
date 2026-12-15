/**
 * The attribution laws: in a composed pipeline no entity is used before it was generated, every output is attributed
 * to the activity that minted it, and a failed step is recorded in its log.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, notDeepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { ActivityRecord, ActivityRecordInvalid } from "@beep/jsonc/ActivityRecord"
import { ActivityOutcome, verifyActivityRecord } from "@beep/jsonc/ActivityRecord"
import { ActivityPin } from "@beep/jsonc/ActivityStart"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import {
  ActivityFacts,
  ActivityFloor,
  ActivityLogReducer,
  CurrentActivity,
  Logged,
  LoggedFailure,
  composeLogged,
  withActivity
} from "@beep/nlp-processing/Activity"
import type { ContentHash } from "@beep/schema/ContentHash"

import type { ComposeSteps, Entities, LoggedStep, StepError } from "./support/PipelineDescriptor.ts"
import {
  ClockScript,
  PipelineDescriptor,
  Step,
  StepFailure,
  composeAtStepTerm,
  foldPipeline,
  loggedStep,
  mintInputs,
  scriptedClock,
  stepEdition,
  stepTerm
} from "./support/PipelineDescriptor.ts"
import { fcRuns } from "./support/fcRuns.ts"

type LawError =
  | StepError
  | ActivityRecordInvalid
  | LoggedFailure<StepError>
  | LoggedFailure<PreimageMintError>
  | Logged<Entities>

const editionOf = (record: ActivityRecord): string =>
  ActivityPin.match(record.start.pin, { Engine: (pin) => pin.edition, Model: (pin) => pin.version })

const startedSteps = (steps: ReadonlyArray<Step>): number =>
  O.match(
    A.findFirstIndex(steps, (step) => step.fail),
    {
      onNone: () => A.length(steps),
      onSome: (index) => index + 1
    }
  )

const runPipeline = Effect.fnUntraced(function* (run: {
  readonly pipeline: LoggedStep
  readonly inputs: Entities
  readonly script: ClockScript
}): Effect.fn.Return<Result.Result<Logged<Entities>, LoggedFailure<StepError>>, never, Digest.Digest> {
  return yield* Effect.result(run.pipeline.run(run.inputs)).pipe(
    Effect.provideService(Clock.Clock, scriptedClock(run.script))
  )
})

const logOf = (
  result: Result.Result<
    { readonly activities: HashSet.HashSet<ActivityRecord> },
    { readonly activities: HashSet.HashSet<ActivityRecord> }
  >
): ReadonlyArray<ActivityRecord> =>
  result.pipe(
    Result.match({ onFailure: (failure) => failure.activities, onSuccess: (success) => success.activities }),
    A.fromIterable
  )

const usedBeforeGenerated = (records: ReadonlyArray<ActivityRecord>): boolean =>
  A.some(records, (producer) =>
    A.some(
      records,
      (consumer) =>
        producer.generated.pipe(HashSet.intersection(consumer.start.used), HashSet.size) > 0 &&
        DateTime.isGreaterThan(producer.ended, consumer.start.started)
    )
  )

const descending: ClockScript = [10_000, ...A.makeBy(400, (offset) => 9_990 - offset * 20)]

const unflooredCompose: ComposeSteps = ([f, g]) => ({
  name: stepTerm,
  run: (input) =>
    Effect.flatMap(f.run(input), (first) =>
      Effect.mapBoth(g.run(first.value), {
        onFailure: (failure) => ({
          ...failure,
          activities: ActivityLogReducer.combine(first.activities, failure.activities)
        }),
        onSuccess: (second) => ({
          value: second.value,
          activities: ActivityLogReducer.combine(first.activities, second.activities)
        })
      })
    )
})

const successOnly = (step: LoggedStep): LoggedStep => ({
  name: step.name,
  run: (input) =>
    Effect.mapError(step.run(input), (failure) => ({
      ...failure,
      activities: HashSet.filter(failure.activities, (record) => ActivityOutcome.is.Completed(record.outcome))
    }))
})

const twoSteps = (second: { readonly fanOut: number; readonly fail: boolean }): readonly [Step, Step] => [
  Step.make({ fanOut: 2, fail: false }),
  Step.make(second)
]

describe("Activity", () => {
  it.layer(Digest.layerWebCrypto)("attributed pipelines", (it) => {
    it.effect.prop(
      "L5-3 generated is never earlier than used and every output is attributed",
      [Arbitrary.schema(PipelineDescriptor), Arbitrary.schema(ClockScript)],
      Effect.fnUntraced(function* ([pipeline, script]): Effect.fn.Return<void, LawError, Digest.Digest> {
        const inputs = yield* mintInputs(pipeline.inputs)
        const result = yield* runPipeline({
          pipeline: foldPipeline({ steps: pipeline.steps, compose: composeAtStepTerm }),
          inputs,
          script
        })
        const records = logOf(result)
        const generated = A.reduce(records, HashSet.empty<ContentHash>(), (all, record) =>
          HashSet.union(all, record.generated)
        )
        for (const record of records) {
          const verified = yield* verifyActivityRecord(record)
          strictEqual(verified, record)
          assertTrue(record.start.started.pipe(DateTime.isLessThanOrEqualTo(record.ended)))
          const fromOthers = A.reduce(
            A.filter(records, (other) => other !== record),
            HashSet.empty<ContentHash>(),
            (all, other) => HashSet.union(all, other.generated)
          )
          assertTrue(record.start.used.pipe(HashSet.difference(inputs), HashSet.isSubset(fromOthers)))
        }
        assertFalse(usedBeforeGenerated(records))
        strictEqual(A.length(records), startedSteps(pipeline.steps))
        Result.match(result, {
          onFailure: (failure) => {
            const failed = A.filter(records, (record) => ActivityOutcome.is.Failed(record.outcome))
            const failedStep = startedSteps(pipeline.steps) - 1
            deepStrictEqual(failure.error, StepFailure.make({ step: failedStep }))
            deepStrictEqual(A.map(failed, editionOf), [stepEdition(failedStep)])
          },
          onSuccess: (success) => {
            assertTrue(success.value.pipe(HashSet.isSubset(generated)))
            assertTrue(A.every(records, (record) => ActivityOutcome.is.Completed(record.outcome)))
          }
        })
      }),
      { arbitrary: fcRuns(100) }
    )

    it.effect(
      "L5-3 composing without the floor uses an entity before it was generated",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LawError, Digest.Digest> {
        const steps: readonly [Step, Step] = [
          Step.make({ fanOut: 1, fail: false }),
          Step.make({ fanOut: 1, fail: false })
        ]
        const inputs = yield* mintInputs([1])
        const floored = yield* runPipeline({
          pipeline: foldPipeline({ steps, compose: composeAtStepTerm }),
          inputs,
          script: descending
        })
        const unfloored = yield* runPipeline({
          pipeline: foldPipeline({ steps, compose: unflooredCompose }),
          inputs,
          script: descending
        })
        assertFalse(floored.pipe(logOf, usedBeforeGenerated))
        assertTrue(unfloored.pipe(logOf, usedBeforeGenerated))
      })
    )

    it.effect(
      "L5-3 a run that records only on success loses the failed activity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LawError, Digest.Digest> {
        const [first, second] = twoSteps({ fanOut: 1, fail: true })
        const inputs = yield* mintInputs([2])
        const pipeline = unflooredCompose([loggedStep(0)(first), successOnly(loggedStep(1)(second))])
        const result = yield* runPipeline({ pipeline, inputs, script: [5] })
        notDeepStrictEqual(result.pipe(logOf, A.length), startedSteps([first, second]))
      })
    )

    it.effect(
      "a failure of the facts carries an empty log",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LawError, Digest.Digest> {
        const refused = withActivity<Entities, Entities, StepFailure>({
          facts: () => Effect.fail(StepFailure.make({ step: 9 })),
          generated: (output) => output
        })({ name: stepTerm, run: Effect.succeed })
        const inputs = yield* mintInputs([3])
        const failure = yield* Effect.flip(refused.run(inputs))
        deepStrictEqual(failure.error, StepFailure.make({ step: 9 }))
        strictEqual(HashSet.size(failure.activities), 0)
      })
    )

    it.effect(
      "a run starts no earlier than the floor and stamps inside its activity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LawError, Digest.Digest> {
        const stamping = withActivity<Entities, DateTime.Utc>({
          facts: (used) =>
            Effect.succeed(
              ActivityFacts.make({
                pin: ActivityPin.cases.Engine.make({ engine: "l5-3-pipeline", edition: "stamp" }),
                promptDigest: O.none(),
                used
              })
            ),
          generated: () => []
        })({
          name: stepTerm,
          run: Effect.fnUntraced(function* (): Effect.fn.Return<DateTime.Utc, never, CurrentActivity> {
            const activity = yield* CurrentActivity
            return yield* activity.stamp
          })
        })
        const inputs = yield* mintInputs([4])
        const logged = yield* stamping
          .run(inputs)
          .pipe(
            Effect.provideService(ActivityFloor, O.some(DateTime.makeUnsafe(7_000))),
            Effect.provideService(Clock.Clock, scriptedClock([5]))
          )
        strictEqual(DateTime.toEpochMillis(logged.value), 7_000)
        deepStrictEqual(
          logged.activities.pipe(
            A.fromIterable,
            A.map((record) => [DateTime.toEpochMillis(record.start.started), DateTime.toEpochMillis(record.ended)])
          ),
          [[7_000, 7_000]]
        )
      })
    )

    it.effect(
      "composing after an unlogged arrow keeps the current floor",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LawError, Digest.Digest> {
        const unlogged: LoggedStep = {
          name: stepTerm,
          run: (input) => Effect.succeed({ value: input, activities: HashSet.empty() })
        }
        const inputs = yield* mintInputs([5])
        const pipeline = composeLogged(loggedStep(0)(Step.make({ fanOut: 1, fail: false })), stepTerm)(unlogged)
        const logged = yield* runPipeline({ pipeline, inputs, script: [5] })
        strictEqual(logged.pipe(logOf, A.length), 1)
      })
    )
  })

  it("describes a logged value and a logged failure by schema", () => {
    const failure = LoggedFailure(S.String)
    assertTrue(S.is(Logged(S.Finite))({ value: 1, activities: HashSet.empty() }))
    assertTrue(S.is(failure)(failure.make({ error: "refused", activities: HashSet.empty() })))
  })
})
