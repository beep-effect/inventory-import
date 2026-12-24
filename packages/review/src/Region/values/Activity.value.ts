/**
 * Collects an import run's ordered steps, permissions and labeled facts for the activity panel.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ActivityStep } from "./ActivityStep.value.ts"
import { Fact } from "./Fact.value.ts"

/**
 * What the run did and was allowed to do
 *
 * **Details**
 *
 * What the run did and was allowed to do, for the Activity drawer.
 *
 * @see {@link Activity.Encoded} for fields such as `steps` and `allowed`
 * @category models
 */
export class Activity extends S.Opaque<Activity, { readonly brand: unique symbol }>()(
  S.Struct({
    steps: S.Array(ActivityStep).pipe(S.annotateKey({ description: "The steps of the run, in order" })),
    allowed: S.Array(S.String).pipe(
      S.annotateKey({ description: "What the run was allowed to do, one short line each." })
    ),
    facts: S.Array(Fact).pipe(
      S.annotateKey({ description: "Facts as label and value: model, calls, cost, file, uploader." })
    )
  }).pipe($I.annotate("Activity", { description: "What the run did and was allowed to do" }))
) {}

export declare namespace Activity {
  /**
   * The encoded value of `Activity`, written out.
   *
   * @see {@link Activity} for the schema that checks fields such as `steps` and `allowed`
   * @category models
   */
  export interface Encoded {
    readonly steps: ReadonlyArray<ActivityStep.Encoded>
    readonly allowed: ReadonlyArray<string>
    readonly facts: ReadonlyArray<Fact.Encoded>
  }
}
