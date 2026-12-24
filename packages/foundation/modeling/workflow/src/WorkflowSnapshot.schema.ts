/**
 * Where a running workflow is. The snapshot keeps the definition it started on, so a later save of the same id does
 * not change the transitions this run follows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { WorkflowDefinition } from "./WorkflowDefinition.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One transition a run has taken
 *
 * @see {@link TakenStep.Encoded} for fields such as `event` and `from`
 * @category models
 */
export class TakenStep extends S.Class<TakenStep, { readonly brand: unique symbol }>($I.id("TakenStep"))(
  {
    event: S.NonEmptyString.pipe(S.annotateKey({ description: "The event that was taken" })),
    from: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the run left" })),
    to: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the run arrived in" }))
  },
  { description: "One transition a run has taken" }
) {}

export declare namespace TakenStep {
  /**
   * One taken transition as stored.
   *
   * @see {@link TakenStep} for the schema that checks fields such as `event` and `from`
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
 * @see {@link WorkflowSnapshot.Encoded} for fields such as `definition` and `state`
 * @category models
 */
export class WorkflowSnapshot extends S.Class<WorkflowSnapshot, { readonly brand: unique symbol }>(
  $I.id("WorkflowSnapshot")
)(
  {
    definition: WorkflowDefinition.pipe(S.annotateKey({ description: "The definition the run started on" })),
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "The state the run is in" })),
    steps: S.Array(TakenStep.pipe(S.annotateKey({ description: "One transition the run has taken" }))).pipe(
      S.annotateKey({ description: "The transitions the run has taken, in order" }),
      S.withConstructorDefault(emptySteps),
      S.withDecodingDefaultTypeKey(emptySteps)
    )
  },
  { description: "A running workflow on the definition it started on" }
) {
  static readonly decodeOption = S.decodeOption(this)
}

export declare namespace WorkflowSnapshot {
  /**
   * A running workflow as stored. The step list may be omitted, and is then empty.
   *
   * @see {@link WorkflowSnapshot} for the schema that checks fields such as `definition` and `state`
   * @category models
   */
  export interface Encoded {
    readonly definition: WorkflowDefinition.Encoded
    readonly state: string
    readonly steps?: ReadonlyArray<TakenStep.Encoded>
  }
}
