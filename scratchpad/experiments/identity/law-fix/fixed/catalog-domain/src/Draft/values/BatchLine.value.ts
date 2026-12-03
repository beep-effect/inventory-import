/**
 * A confirm's or take-back's line of Activity, as `ImportBatches` writes it, with the words of its title. The one thing
 * not to break: it is written once its event's batch is, under the name read from the member record then.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The titles of the lines `ImportBatches` writes.
 *
 * @category models
 * @since 0.0.0
 */
export const BatchAction = LiteralKit(["Imported items", "Took back an import"]).pipe($I.annotate("BatchAction", {
  description: "The title of a confirm's or a take-back's line in Activity"
}))
/**
 * The decoded value of `BatchAction`.
 *
 * @category models
 * @since 0.0.0
 */
export type BatchAction = typeof BatchAction.Type
/**
 * The encoded side of `BatchAction`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace BatchAction {
  export type Encoded = "Imported items" | "Took back an import"
}

/**
 * One line of Activity a confirm or a take-back writes: today's `activity` row.
 *
 * @category models
 * @since 0.0.0
 */
export class BatchLine extends S.Opaque<BatchLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.check(S.isUUID(4)).pipe(
      S.annotateKey({ description: "The line's id, worked out from the place of the event that wrote it, as a UUID" })
    ),
    organizationId: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The organization" })),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who acted" })),
    byName: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description: 'Their name, as the member record held it when the batch was written, or "A former member"'
      })
    ),
    action: BatchAction.pipe(S.annotateKey({ description: "The title shown in Activity" })),
    detail: S.String.pipe(S.annotateKey({ description: "What was done, counted from what is stored" })),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When what it says was stored" }))
  }).pipe($I.annotate("BatchLine", { description: "One line of Activity for a confirm or a take-back" }))
) {}
/**
 * The encoded side of `BatchLine`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace BatchLine {
  export interface Encoded {
    readonly id: string
    readonly organizationId: string
    readonly by: string
    readonly byName: string
    readonly action: BatchAction.Encoded
    readonly detail: string
    readonly at: DateTime.Utc
  }
}
