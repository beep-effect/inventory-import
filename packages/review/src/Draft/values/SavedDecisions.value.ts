/**
 * `SavedDecisions`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** The person's decisions as plain data: safe to keep in a draft and hand back as `savedDecisions`. */
export const SavedDecisions = S.Record(RowKey, ReviewDecision).pipe(
  $I.annoteSchema("SavedDecisions", { description: "The person's decisions by row id, as plain data" })
)

/** The decoded value of `SavedDecisions`. */
export type SavedDecisions = typeof SavedDecisions.Type
/** `SavedDecisions` as it is encoded. */
export declare namespace SavedDecisions {
  export type Encoded = { readonly [row: string]: ReviewDecision.Encoded }
}
