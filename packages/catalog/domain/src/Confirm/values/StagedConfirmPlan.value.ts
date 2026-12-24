/**
 * A confirm plan kept under its press's command id for the batch that consumes it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { Digest } from "../../Import/values/Digest.value.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ConfirmPlan } from "../../values/ConfirmPlan.value.ts"
import { StagedReplacement } from "./StagedReplacement.value.ts"

/**
 * The press and its plan as first staged, with the stored revisions and item versions it would replace
 *
 * **Details**
 *
 * The immutable first plan for a press. The import id is held in `plan.draft`.
 *
 * @see {@link StagedConfirmPlan.Encoded} for fields such as `commandId` and `seen`
 * @category models
 */
export class StagedConfirmPlan extends S.Opaque<StagedConfirmPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: ConfirmId,
    seen: Change,
    shown: Digest,
    planAt: Change,
    digest: Digest,
    plan: ConfirmPlan,
    replacements: S.Array(StagedReplacement)
  }).pipe(
    $I.annotate("StagedConfirmPlan", {
      description:
        "The press and its plan as first staged, with the stored revisions and item versions it would replace"
    })
  )
) {}

export declare namespace StagedConfirmPlan {
  /**
   * The `StagedConfirmPlan` shape as it is encoded.
   *
   * @see {@link StagedConfirmPlan} for the schema that checks fields such as `commandId` and `seen`
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly seen: Change.Encoded
    readonly shown: Digest.Encoded
    readonly planAt: Change.Encoded
    readonly digest: Digest.Encoded
    readonly plan: ConfirmPlan.Encoded
    readonly replacements: ReadonlyArray<StagedReplacement.Encoded>
  }
}
