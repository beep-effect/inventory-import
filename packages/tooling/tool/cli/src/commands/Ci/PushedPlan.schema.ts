/**
 * CI's plan as the pushed branch's own CLI prints it, read by the push hook, which may run another version of the
 * CLI: a partition this version has no name for is set aside by its name, and everything else is read as strictly as
 * the plan's own schema reads it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Allocation, CiPlan, LeftOut, PartitionId, PlanEvent } from "../Check/CiPartition.schema.ts"

/** A partition as a plan names it, whether this version knows it or not. */
const partition = S.NonEmptyString.pipe(S.annotateKey({ description: "The partition, as the plan names it" }))

/** The plan with any partition name: each entry's other fields are those of `Allocation` and `LeftOut`. */
const AnyNames = S.fromJsonString(
  S.Struct({
    event: PlanEvent,
    allocated: S.Array(S.Struct({ ...Allocation.fields, partition })),
    leftOut: S.Array(S.Struct({ ...LeftOut.fields, partition }))
  })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))

const isPartition = S.is(PartitionId)

/**
 * The plan of a pushed branch, and the partitions of it this version of the CLI has no name for
 *
 * **Details**
 *
 * `plan` holds the entries whose partition this version knows. `unnamed` holds the name of every other partition, as
 * a branch that adds one plans it.
 *
 * **Gotchas**
 *
 * Only a partition's name may be new. Any other fault of the plan fails the read, beside a new name too.
 *
 * @see {@link PushedPlan.Encoded} for the `plan` and `unnamed` fields
 * @category models
 */
export class PushedPlan extends S.Opaque<PushedPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    plan: CiPlan,
    unnamed: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The partitions this version has no name for" })
    )
  }).pipe(
    $I.annotate("PushedPlan", {
      description: "The plan of a pushed branch, and the partitions of it this version of the CLI has no name for"
    })
  )
) {
  /** The plan a pushed branch printed as JSON. */
  static readonly fromJson = (json: string): Effect.Effect<PushedPlan, S.SchemaError> =>
    Effect.map(AnyNames.decodeEffect(json), ({ event, allocated, leftOut }) =>
      PushedPlan.make({
        plan: CiPlan.make({
          event,
          allocated: A.flatMap(allocated, (entry) =>
            isPartition(entry.partition) ? [Allocation.make({ ...entry, partition: entry.partition })] : []
          ),
          leftOut: A.flatMap(leftOut, (entry) =>
            isPartition(entry.partition) ? [LeftOut.make({ ...entry, partition: entry.partition })] : []
          )
        }),
        unnamed: A.filter(
          A.map([...allocated, ...leftOut], (entry) => entry.partition),
          (name) => !isPartition(name)
        )
      })
    )
}

export declare namespace PushedPlan {
  /**
   * The encoded value of `PushedPlan`, written out.
   *
   * @see {@link PushedPlan} for the schema that checks the `plan` and `unnamed` fields
   * @category models
   */
  export interface Encoded {
    readonly plan: CiPlan.Encoded
    readonly unnamed: ReadonlyArray<string>
  }
}
