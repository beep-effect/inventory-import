/**
 * The identity of one staged plan, read without bringing its pieces to the sweep.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../../internal/identity.ts"

const PlanInstant = S.Natural.pipe(
  S.decodeTo(S.DateTimeUtcFromMillis),
  S.check(
    S.makeIsBetween({ order: DateTime.Order })({
      minimum: DateTime.makeUnsafe(0),
      maximum: DateTime.makeUnsafe(8.64e15)
    })
  )
)

/**
 * A staged confirm plan's tenant, import, command, time and generation
 *
 * **Details**
 *
 * The metadata the sweep must match before removing one staged plan.
 *
 * @see {@link ExpiringConfirmPlan.Encoded} for fields such as `organizationId` and `commandId`
 * @category models
 */
export class ExpiringConfirmPlan extends S.Opaque<ExpiringConfirmPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.annotateKey({ description: "The organization that owns the staged plan" }),
    commandId: ConfirmId,
    importId: ImportId,
    stagedAt: PlanInstant.annotateKey({ description: "Unix milliseconds when this generation was staged" }),
    generation: S.NonEmptyString.annotateKey({ description: "The unique generation assigned by the plan store" })
  }).pipe(
    $I.annotate("ExpiringConfirmPlan", {
      description: "A staged confirm plan's tenant, import, command, time and generation"
    })
  )
) {
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace ExpiringConfirmPlan {
  /**
   * The `ExpiringConfirmPlan` shape as it is encoded.
   *
   * @see {@link ExpiringConfirmPlan} for the schema that checks fields such as `organizationId` and `commandId`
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
 * @see {@link ConfirmPlanExpiryPage.Encoded} for fields such as `before` and `after`
 * @category models
 */
export class ConfirmPlanExpiryPage extends S.Opaque<ConfirmPlanExpiryPage, { readonly brand: unique symbol }>()(
  S.Struct({
    before: PlanInstant.annotateKey({ description: "Exclusive expiry cutoff in Unix milliseconds" }),
    after: ExpiringConfirmPlan.pipe(S.OptionFromOptionalKey),
    take: S.Int.check(S.isBetween({ minimum: 1, maximum: 250 })).annotateKey({
      description: "The maximum number of candidates to read"
    })
  }).pipe(
    $I.annotate("ConfirmPlanExpiryPage", { description: "One page of staged confirm plans before an expiry cutoff" })
  )
) {
  /** A plan's UTC cutoff instant carried as Unix milliseconds. */
  static readonly Cutoff = this.fields.before.pipe(
    withStatics((schema) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace ConfirmPlanExpiryPage {
  /**
   * The `ConfirmPlanExpiryPage` shape as it is encoded.
   *
   * @see {@link ConfirmPlanExpiryPage} for the schema that checks fields such as `before` and `after`
   * @category models
   */
  export interface Encoded {
    readonly before: number
    readonly after?: ExpiringConfirmPlan.Encoded
    readonly take: number
  }
}
