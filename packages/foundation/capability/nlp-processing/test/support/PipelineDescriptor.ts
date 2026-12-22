/**
 * Attributed pipelines described as data: each step mints its outputs from the entities it used, or fails, and runs
 * under an activity of its own; a scripted clock makes the clock go backwards on demand.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { ActivityPin } from "@beep/jsonc/ActivityStart"
import type { JsoncCanonicalizeError } from "@beep/jsonc/JsoncFingerprint"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { mintContentHash } from "@beep/jsonc/Mint"
import type { Logged, LoggedFailure } from "@beep/nlp-processing/Activity"
import { ActivityFacts, composeLogged, withActivity } from "@beep/nlp-processing/Activity"
import type { Operation } from "@beep/nlp-processing/Operation"
import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"
import type { ContentHash } from "@beep/schema/ContentHash"
import { DomainTag } from "@beep/schema/ContentHash"

import { $T } from "./identity.ts"

/**
 * One step of a pipeline: how many entities it mints, or whether it fails
 *
 * @see {@link Step.Encoded} for the `fanOut` and `fail` fields
 * @category models
 */
export class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({ fanOut: S.Int.check(S.isBetween({ minimum: 1, maximum: 3 })), fail: S.Boolean }).pipe(
    $T.annotate("Step", { description: "One step of a pipeline: how many entities it mints, or whether it fails" })
  )
) {}

export declare namespace Step {
  /**
   * `Step` as it is encoded.
   *
   * @see {@link Step} for the schema that checks the `fanOut` and `fail` fields
   * @category models
   */
  export interface Encoded {
    readonly fanOut: number
    readonly fail: boolean
  }
}

/**
 * A pipeline of steps and the inputs it starts from
 *
 * **Details**
 *
 * The fixture generates between one and five steps.
 *
 * @see {@link PipelineDescriptor.Encoded} for the `steps` and `inputs` fields
 * @see {@link Step} for the operations in the pipeline
 * @category models
 */
export class PipelineDescriptor extends S.Opaque<PipelineDescriptor, { readonly brand: unique symbol }>()(
  S.Struct({
    steps: S.NonEmptyArray(Step).check(S.isMaxLength(5)),
    inputs: S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 50 }))).check(S.isMaxLength(3))
  }).pipe($T.annotate("PipelineDescriptor", { description: "A pipeline of steps and the inputs it starts from" }))
) {}

export declare namespace PipelineDescriptor {
  /**
   * `PipelineDescriptor` as it is encoded.
   *
   * @see {@link PipelineDescriptor} for the schema that checks the `steps` and `inputs` fields
   * @category models
   */
  export interface Encoded {
    readonly steps: A.NonEmptyReadonlyArray<Step.Encoded>
    readonly inputs: ReadonlyArray<number>
  }
}

/**
 * The millisecond readings a scripted clock answers in turn
 *
 * **Details**
 *
 * After the final reading, the clock starts again at the first.
 *
 * @see {@link ClockScript.Encoded} for a nonempty sequence of clock readings
 * @category models
 */
export const ClockScript = S.NonEmptyArray(S.Int.check(S.isBetween({ minimum: 0, maximum: 10_000 })))
  .check(S.isMaxLength(8))
  .pipe($T.annotate("ClockScript", { description: "The millisecond readings a scripted clock answers in turn" }))

export type ClockScript = typeof ClockScript.Type

export declare namespace ClockScript {
  /**
   * `ClockScript` as it is encoded.
   *
   * @see {@link ClockScript} for the schema that checks a nonempty sequence of clock readings
   * @category models
   */
  export type Encoded = A.NonEmptyReadonlyArray<number>
}

/**
 * The typed failure of a failing step: its index in the pipeline
 *
 * @see {@link StepFailure.Encoded} for the `_tag` and `step` fields
 * @see {@link PipelineDescriptor} for how the pipeline orders its steps
 * @category models
 */
export class StepFailure extends S.Opaque<StepFailure, { readonly brand: unique symbol }>()(
  S.TaggedStruct("StepFailure", { step: S.Int }).pipe(
    $T.annotate("StepFailure", { description: "The typed failure of a failing step: its index in the pipeline" })
  )
) {}

export declare namespace StepFailure {
  /**
   * `StepFailure` as it is encoded.
   *
   * @see {@link StepFailure} for the schema that checks the `_tag` and `step` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StepFailure"
    readonly step: number
  }
}

/**
 * What a step can fail with: its own failure, or a failure to mint an id.
 *
 * @category models
 */
export type StepError = StepFailure | JsoncCanonicalizeError | PreimageMintError

/**
 * The entities a step uses and generates.
 *
 * @category models
 */
export type Entities = HashSet.HashSet<ContentHash>

/**
 * A step that runs under its own activity.
 *
 * @category models
 */
export type LoggedStep = Operation<Entities, Logged<Entities>, LoggedFailure<StepError>, Digest.Digest>

const testDomain = DomainTag.make("l5-3-test/v1")

/**
 * The operation term every step runs under.
 *
 * @category constants
 */
export const stepTerm = TermIri.make(iri("operation:Extract"))

/**
 * The edition a step's activity pins: its index in the pipeline.
 *
 * @category constructors
 */
export const stepEdition = (index: number): string => `step-${index}`

/**
 * Mints one input entity for each number.
 *
 * @category constructors
 */
export const mintInputs = (
  inputs: ReadonlyArray<number>
): Effect.Effect<Entities, JsoncCanonicalizeError, Digest.Digest> =>
  Effect.map(
    Effect.forEach(inputs, (input) => mintContentHash(testDomain, ["input", input]), { concurrency: 1 }),
    HashSet.fromIterable
  )

const sortedIds = (ids: Entities): ReadonlyArray<string> => ids.pipe(A.fromIterable, A.sort(Order.String))

const stepOperation = (at: {
  readonly index: number
  readonly step: Step
}): Operation<Entities, Entities, StepFailure | JsoncCanonicalizeError, Digest.Digest> => ({
  name: stepTerm,
  run: Effect.fnUntraced(function* (
    used: Entities
  ): Effect.fn.Return<Entities, StepFailure | JsoncCanonicalizeError, Digest.Digest> {
    if (at.step.fail) return yield* Effect.fail(StepFailure.make({ step: at.index }))
    const minted = yield* Effect.forEach(
      A.range(0, at.step.fanOut - 1),
      (fan) => mintContentHash(testDomain, ["output", at.index, fan, ...sortedIds(used)]),
      { concurrency: 1 }
    )
    return HashSet.fromIterable(minted)
  })
})

/**
 * The step at an index, run under an activity that pins the index as its edition.
 *
 * @category constructors
 */
export const loggedStep =
  (index: number) =>
  (step: Step): LoggedStep =>
    withActivity<Entities, Entities>({
      facts: (used) =>
        Effect.succeed(
          ActivityFacts.make({
            pin: ActivityPin.cases.Engine.make({ engine: "l5-3-pipeline", edition: stepEdition(index) }),
            promptDigest: O.none(),
            used
          })
        ),
      generated: (output) => output
    })(stepOperation({ index, step }))

/**
 * Composes two logged steps into one.
 *
 * @category models
 */
export type ComposeSteps = (steps: readonly [LoggedStep, LoggedStep]) => LoggedStep

/**
 * Composes two logged steps with the activity floor, under the step term.
 *
 * @category combinators
 */
export const composeAtStepTerm: ComposeSteps = ([f, g]) => composeLogged(f, g, stepTerm)

/**
 * Folds a pipeline's steps, left to right, into one logged step.
 *
 * @category combinators
 */
export const foldPipeline = (pipeline: {
  readonly steps: PipelineDescriptor["steps"]
  readonly compose: ComposeSteps
}): LoggedStep =>
  A.reduce(A.tailNonEmpty(pipeline.steps), loggedStep(0)(A.headNonEmpty(pipeline.steps)), (folded, step, offset) =>
    pipeline.compose([folded, loggedStep(offset + 1)(step)])
  )

/**
 * A clock that answers the script's readings in turn, starting again from the first after the last.
 *
 * @category constructors
 */
export const scriptedClock = (script: ClockScript): Clock.Clock => {
  const queue = MutableRef.make<A.NonEmptyReadonlyArray<number>>(script)
  const next = (): number => {
    const readings = MutableRef.get(queue)
    const reading = A.headNonEmpty(readings)
    MutableRef.set(queue, A.append(A.tailNonEmpty(readings), reading))
    return reading
  }
  const nanos = (): bigint => BigInt(next()) * 1_000_000n
  return {
    currentTimeMillisUnsafe: next,
    currentTimeMillis: Effect.sync(next),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: nanos,
    monotonicTimeNanos: Effect.sync(nanos),
    sleep: () => Effect.void
  }
}
