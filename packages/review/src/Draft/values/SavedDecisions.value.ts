/**
 * `SavedDecisions`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

/** The person's decisions as plain data: safe to keep in a draft and hand back as `savedDecisions`. */
export const SavedDecisions = S.Record(RowKey, ReviewDecision).pipe(
  $I.annotate("SavedDecisions", { description: "The person's decisions by row id, as plain data" }),
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((wire) => ({ decodeEffect: S.decodeEffect(wire), encodeEffect: S.encodeEffect(wire) }))
    )
  }))
)

/** The decoded value of `SavedDecisions`. */
export type SavedDecisions = typeof SavedDecisions.Type
/** `SavedDecisions` as it is encoded. */
export declare namespace SavedDecisions {
  export type Encoded = { readonly [row: string]: ReviewDecision.Encoded }
}
