/**
 * `SavedDecisions`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

/**
 * The person's decisions by row id, as plain data
 *
 * **Details**
 *
 * The person's decisions as plain data: safe to keep in a draft and hand back as `savedDecisions`.
 *
 * @category models
 */
export const SavedDecisions = S.Record(RowKey, ReviewDecision).pipe(
  $I.annotate("SavedDecisions", { description: "The person's decisions by row id, as plain data" })
)

/** The decoded value of `SavedDecisions`. */
export type SavedDecisions = typeof SavedDecisions.Type
export declare namespace SavedDecisions {
  /**
   * `SavedDecisions` as it is encoded.
   *
   * @category models
   */
  export type Encoded = { readonly [row: string]: ReviewDecision.Encoded }
}
