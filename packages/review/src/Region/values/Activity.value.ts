/**
 * `Activity`, as `internal/schema/activity.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { ActivityStep } from "./ActivityStep.value.ts"
import { Fact } from "./Fact.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** What the run did and was allowed to do, for the Activity drawer. */
export class Activity extends S.Opaque<Activity, { readonly brand: unique symbol }>()(
  S.Struct({
    steps: S.Array(ActivityStep).pipe(S.annotateKey({ description: "The steps of the run, in order" })),
    allowed: S.Array(S.String).pipe(
      S.annotateKey({ description: "What the run was allowed to do, one short line each." })
    ),
    facts: S.Array(Fact).pipe(
      S.annotateKey({ description: "Facts as label and value: model, calls, cost, file, uploader." })
    )
  }).pipe($I.annoteSchema("Activity", { description: "What the run did and was allowed to do" }))
) {}

/** The encoded value of `Activity`, written out. */
export declare namespace Activity {
  export interface Encoded {
    readonly steps: ReadonlyArray<ActivityStep.Encoded>
    readonly allowed: ReadonlyArray<string>
    readonly facts: ReadonlyArray<Fact.Encoded>
  }
}
