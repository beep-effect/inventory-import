/**
 * Where a running workflow is. The snapshot keeps the definition it started on, so a later save of the same id does
 * not change the transitions this run follows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { WorkflowDefinition } from "./WorkflowDefinition.schema.ts"
import { $I, described } from "./internal/identity.ts"

/**
 * One transition a run has taken
 *
 * @category models
 */
export class TakenStep extends S.Opaque<TakenStep, { readonly brand: unique symbol }>()(
  S.Struct({
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event that was taken" })),
    from: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the run left" })),
    to: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the run arrived in" }))
  }).pipe($I.annotate("TakenStep", { description: "One transition a run has taken" }))
) {}

export declare namespace TakenStep {
  /**
   * One taken transition as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly event: string
    readonly from: string
    readonly to: string
  }
}

const emptySteps = Effect.succeed<ReadonlyArray<TakenStep>>([])

/**
 * A running workflow on the definition it started on
 *
 * **Details**
 *
 * It records the state it is in and the transitions it has taken.
 *
 * @category models
 */
export class WorkflowSnapshot extends S.Opaque<WorkflowSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    definition: described(WorkflowDefinition, "The definition the run started on"),
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the run is in" })),
    steps: S.Array(described(TakenStep, "One transition the run has taken")).pipe(
      S.annotateKey({ description: "The transitions the run has taken, in order" }),
      S.withConstructorDefault(emptySteps),
      S.withDecodingDefaultTypeKey(emptySteps)
    )
  }).pipe($I.annotate("WorkflowSnapshot", { description: "A running workflow on the definition it started on" }))
) {}

/** Keeps the definition object the caller passed. The struct constructor copies it, and a run follows that object. */
const keepCallerDefinition = (input: { readonly definition: WorkflowDefinition }): WorkflowSnapshot => {
  const parent = Object.getPrototypeOf(WorkflowSnapshot) as {
    readonly make: (value: { readonly definition: WorkflowDefinition }) => WorkflowSnapshot
  }
  return Object.assign(parent.make(input), { definition: input.definition })
}

Object.defineProperty(WorkflowSnapshot, "make", {
  value: keepCallerDefinition,
  writable: true,
  configurable: true,
  enumerable: true
})

export declare namespace WorkflowSnapshot {
  /**
   * A running workflow as stored. The step list may be omitted, and is then empty.
   *
   * @category models
   */
  export interface Encoded {
    readonly definition: WorkflowDefinition.Encoded
    readonly state: string
    readonly steps?: ReadonlyArray<TakenStep.Encoded>
  }
}
