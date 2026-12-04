/**
 * The identity of one staged plan, read without bringing its pieces to the sweep.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../../internal/identity.ts"

/**
 * A staged confirm plan's tenant, import, command, time and generation
 *
 * **Details**
 *
 * The metadata the sweep must match before removing one staged plan.
 *
 * @category models
 */
export class ExpiringConfirmPlan extends S.Opaque<ExpiringConfirmPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.annotateKey({ description: "The organization that owns the staged plan" }),
    commandId: ConfirmId,
    importId: ImportId,
    stagedAt: S.Natural.annotateKey({ description: "Unix milliseconds when this generation was staged" }),
    generation: S.NonEmptyString.annotateKey({ description: "The unique generation assigned by the plan store" })
  }).pipe(
    $I.annotate("ExpiringConfirmPlan", {
      description: "A staged confirm plan's tenant, import, command, time and generation"
    })
  )
) {}

export declare namespace ExpiringConfirmPlan {
  /**
   * The `ExpiringConfirmPlan` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly commandId: string
    readonly importId: string
    readonly stagedAt: number
    readonly generation: string
  }
}

/**
 * One page of staged confirm plans before an expiry cutoff
 *
 * **Details**
 *
 * One ordered page of staged plans older than the retention cutoff.
 *
 * @category models
 */
export class ConfirmPlanExpiryPage extends S.Opaque<ConfirmPlanExpiryPage, { readonly brand: unique symbol }>()(
  S.Struct({
    before: S.Natural.annotateKey({ description: "Exclusive expiry cutoff in Unix milliseconds" }),
    after: ExpiringConfirmPlan.pipe(S.OptionFromOptionalKey),
    take: S.Int.check(S.isBetween({ minimum: 1, maximum: 250 })).annotateKey({
      description: "The maximum number of candidates to read"
    })
  }).pipe(
    $I.annotate("ConfirmPlanExpiryPage", { description: "One page of staged confirm plans before an expiry cutoff" })
  )
) {}

export declare namespace ConfirmPlanExpiryPage {
  /**
   * The `ConfirmPlanExpiryPage` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly before: number
    readonly after?: ExpiringConfirmPlan.Encoded
    readonly take: number
  }
}
