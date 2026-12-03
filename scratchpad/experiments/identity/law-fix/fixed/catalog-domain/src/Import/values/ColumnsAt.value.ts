/**
 * Which column filled each field at every matching of one import: the staging's columns, then each match's, as the
 * import's events say them (`ImportStaged.columns`, each `ColumnMatched`). What a match took back is read from two of
 * them side by side, the columns before it and after it, so no revision and no stored move is needed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { FieldColumns, columnRead } from "./FieldColumns.value.ts"

/**
 * **Details**
 *
 * One matching of an import: its number (0 as staged, one more at each match), the change that recorded it (0 for the
 * staging, which is no change) and what filled each field from then on.
 *
 * @category models
 * @since 0.0.0
 */
export class MatchingColumns extends S.Opaque<MatchingColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    matching: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's matching: 0 as staged, one more at each match" })
    ),
    change: Change.pipe(S.annotateKey({ description: "The change that recorded the match; 0 for the staging" })),
    columns: FieldColumns.pipe(S.annotateKey({ description: "What filled each field from this matching on" }))
  }).pipe($I.annotate("MatchingColumns", { description: "What filled each field from one matching of an import on" }))
) {}
/**
 * The encoded side of `MatchingColumns`: the same fields, the columns encoded.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace MatchingColumns {
  export interface Encoded {
    readonly matching: number
    readonly change: number
    readonly columns: FieldColumns.Encoded
  }
}

/**
 * **Details**
 *
 * Every matching of one import, oldest first: the staging's, then one a match.
 *
 * @category models
 * @since 0.0.0
 */
export const ColumnsAt = S.Array(MatchingColumns).pipe($I.annotate("ColumnsAt", {
  description: "What filled each field at every matching of one import, oldest first"
}))
/**
 * The decoded value of `ColumnsAt`.
 *
 * @category models
 * @since 0.0.0
 */
export type ColumnsAt = typeof ColumnsAt.Type
/**
 * The encoded side of `ColumnsAt`: each matching, encoded.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ColumnsAt {
  export type Encoded = ReadonlyArray<MatchingColumns.Encoded>
}

/**
 * The column a field read at a matching, in a file of `columnCount` columns: the columns of the last matching at or
 * before it, since columns change only at a match. None when the list has no such matching, as for a field that reads
 * no column.
 *
 * @example readAt(columnsAt, { matching: 1, columnCount: 12 })("sku") // O.some(2)
 * @category rules
 * @since 0.0.0
 */
export const readAt: {
  (at: {
    readonly matching: number
    readonly columnCount: number
  }): (columnsAt: ColumnsAt) => (field: Field) => O.Option<number>
  (
    columnsAt: ColumnsAt,
    at: { readonly matching: number; readonly columnCount: number }
  ): (field: Field) => O.Option<number>
} = dual(2, (columnsAt: ColumnsAt, at: { readonly matching: number; readonly columnCount: number }) => {
  const found = A.findLast(columnsAt, (entry) => entry.matching <= at.matching)
  return (field: Field): O.Option<number> =>
    O.flatMap(found, (entry) => columnRead(entry.columns, { field, columnCount: at.columnCount }))
})
