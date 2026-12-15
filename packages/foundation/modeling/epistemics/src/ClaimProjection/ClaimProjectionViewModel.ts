/**
 * The read model of a claim log: claim counts by lifecycle state and the admitted claims' keys.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { IdentityConfig, SchemaIdentity } from "../Factory/FactoryModel.ts"

/**
 * Builds the schema of claim counts by lifecycle state, named with the caller's `identity`.
 *
 * **Details**
 *
 * The field names `shape_valid` and `consistency_checked` are the stored read model's keys and keep their spelling.
 *
 * **Example** (Naming the counts for one binding)
 *
 * ```ts
 * import { makeClaimStateCounts } from "@beep/epistemics/ClaimProjection/ClaimProjectionViewModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 *
 * const { ClaimStateCountsSchema } = makeClaimStateCounts({ identity: Identity.make("@beep/scratch") })
 *
 * R.keys(ClaimStateCountsSchema.fields) // => ["candidate", "shape_valid", "consistency_checked", "admitted"]
 * ```
 *
 * @category constructors
 */
export const makeClaimStateCounts = (config: IdentityConfig) => ({
  ClaimStateCountsSchema: S.Struct({
    candidate: S.Natural.annotateKey({ description: "Number of candidate claims." }),
    shape_valid: S.Natural.annotateKey({ description: "Number of shape-valid claims." }),
    consistency_checked: S.Natural.annotateKey({ description: "Number of consistency-checked claims." }),
    admitted: S.Natural.annotateKey({ description: "Number of admitted claims." })
  }).pipe(
    config.identity.annotate("ClaimStateCounts", {
      description: "Count of claims in each lifecycle state."
    })
  )
})

/**
 * Builds the claim projection view schema over caller-supplied counts and claim reference schemas.
 *
 * **Details**
 *
 * The view holds the total claim count, the counts by lifecycle state and the admitted claims' keys in a
 * deterministic order.
 *
 * **Example** (Binding a projection view)
 *
 * ```ts
 * import {
 *   makeClaimProjectionView,
 *   makeClaimStateCounts
 * } from "@beep/epistemics/ClaimProjection/ClaimProjectionViewModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ClaimStateCountsSchema } = makeClaimStateCounts({ identity })
 * const { ClaimProjectionViewSchema } = makeClaimProjectionView({
 *   identity,
 *   ClaimStateCounts: ClaimStateCountsSchema,
 *   claimRef: S.String
 * })
 *
 * R.keys(ClaimProjectionViewSchema.fields) // => ["total", "counts", "admittedKeys"]
 * ```
 *
 * @category constructors
 */
export const makeClaimProjectionView = <Counts extends S.Top, ClaimRef extends S.Top>(config: {
  readonly identity: SchemaIdentity
  readonly ClaimStateCounts: Counts
  readonly claimRef: ClaimRef
}) => ({
  ClaimProjectionViewSchema: S.Struct({
    total: S.Natural.annotateKey({ description: "Total claim count represented by the projection." }),
    counts: config.ClaimStateCounts.annotateKey({ description: "Claim counts by lifecycle state." }),
    admittedKeys: S.Array(config.claimRef).annotateKey({
      description: "Stable fixture keys for admitted claims, sorted deterministically."
    })
  }).pipe(
    config.identity.annotate("ClaimProjectionView", {
      description: "Deterministic in-memory read model folded from a single-owner authority array."
    })
  )
})
