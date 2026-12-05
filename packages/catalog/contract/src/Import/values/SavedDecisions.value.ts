/**
 * Every row's decision by row id: the draft the server keeps while the person reviews, and the reader of one row's
 * decision in it. The one thing not to break: a row the draft does not name has decided nothing.
 *
 * @packageDocumentation
 */

import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { RowDecision } from "./RowDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

/** Every row's decision by row id (`row-56`). This is the draft the server keeps while the person reviews. */
export const SavedDecisions = S.Record(RowKey, RowDecision)
  .check(S.isMaxProperties(50000))
  .pipe(
    $I.annotate("SavedDecisions", { description: "Every row's decision by row id (`row-56`)" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
/** The decoded value of `SavedDecisions`: every row's decision by row id (`row-56`). */
export type SavedDecisions = typeof SavedDecisions.Type
/** `SavedDecisions` on the wire. */
export declare namespace SavedDecisions {
  export type Encoded = { readonly [rowId: string]: RowDecision.Encoded }
}

/**
 * A row's decision in a draft: a row the draft does not name has decided nothing. Said once here, so every reader of a
 * draft agrees what a missing row means.
 *
 * @example decisionOfRow({}, "row-7").place.kind // "open"
 */
export const decisionOfRow: {
  (rowId: string): (decisions: SavedDecisions) => RowDecision
  (decisions: SavedDecisions, rowId: string): RowDecision
} = dual(2, (decisions: SavedDecisions, rowId: string): RowDecision =>
  O.match(R.get(decisions, rowId), { onNone: () => RowDecision.empty, onSome: identity })
)
