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

import { maxStoredRows } from "../../Staging/Staged.read.ts"
import { $I } from "../../internal/identity.ts"
import { RowDecision } from "./RowDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

/**
 * Every row's decision by row id (`row-56`)
 *
 * **Details**
 *
 * Every row's decision by row id (`row-56`). This is the draft the server keeps while the person reviews.
 *
 * Each {@link RowKey} maps to the {@link RowDecision} for that row.
 *
 * @see {@link SavedDecisions.Encoded} for the decisions indexed by row
 * @category models
 */
export const SavedDecisions = S.Record(RowKey, RowDecision)
  .check(S.isMaxProperties(maxStoredRows))
  .pipe(
    $I.annotate("SavedDecisions", { description: "Every row's decision by row id (`row-56`)" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
export type SavedDecisions = typeof SavedDecisions.Type
export declare namespace SavedDecisions {
  /**
   * `SavedDecisions` on the wire.
   *
   * @see {@link SavedDecisions} for the schema that checks the decisions indexed by row
   * @category models
   */
  export type Encoded = { readonly [rowId: string]: RowDecision.Encoded }
}

/**
 * A row's decision in a draft: a row the draft does not name has decided nothing. Said once here, so every reader of a
 * draft agrees what a missing row means.
 *
 * **Example** (A row's decision in a draft: a row the draft does not name has decided nothing)
 *
 * ```ts
 * import { decisionOfRow } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
 *
 * decisionOfRow({}, "row-7").place.kind // => "Open"
 * ```
 *
 * @category getters
 */
export const decisionOfRow: {
  /**
   * Data-last. Choose the row to look up in a draft.
   *
   * **Example** (Looking up an absent row in an empty draft)
   *
   * ```ts
   * import { decisionOfRow } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
   *
   * decisionOfRow("row-7")({}).place.kind // => "Open"
   * ```
   */
  (rowId: string): (decisions: SavedDecisions) => RowDecision
  /**
   * Data-first. Read a row directly from its draft.
   *
   * **Example** (Reading the initial decision for an unknown row)
   *
   * ```ts
   * import { decisionOfRow } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
   *
   * decisionOfRow({}, "row-7").accepted // => []
   * ```
   */
  (decisions: SavedDecisions, rowId: string): RowDecision
} = dual(2, (decisions: SavedDecisions, rowId: string): RowDecision =>
  O.match(R.get(decisions, rowId), { onNone: () => RowDecision.empty, onSome: identity })
)
