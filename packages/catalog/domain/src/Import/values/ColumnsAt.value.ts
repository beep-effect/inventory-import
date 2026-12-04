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

import { Change } from "../../values/Change.value.ts"
import { FieldColumns, columnRead } from "./FieldColumns.value.ts"

/**
 * What filled each field from one matching of an import on
 *
 * **Details**
 *
 * One matching of an import: its number (0 as staged, one more at each match), the change that recorded it (0 for the
 * staging, which is no change) and what filled each field from then on.
 *
 * @category models
 */
export class MatchingColumns extends S.Opaque<MatchingColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    matching: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's matching: 0 as staged, one more at each match" })
    ),
    change: Change.pipe(S.annotateKey({ description: "The change that recorded the match; 0 for the staging" })),
    columns: FieldColumns.pipe(S.annotateKey({ description: "What filled each field from this matching on" }))
  }).annotate({ description: "What filled each field from one matching of an import on" })
) {}
export declare namespace MatchingColumns {
  /**
   * The `MatchingColumns` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly matching: number
    readonly change: number
    readonly columns: FieldColumns.Encoded
  }
}

/**
 * What filled each field at every matching of one import, oldest first
 *
 * **Details**
 *
 * Every matching of one import, oldest first: the staging's, then one a match.
 *
 * @category models
 */
export const ColumnsAt = S.Array(MatchingColumns).annotate({
  description: "What filled each field at every matching of one import, oldest first"
})
export type ColumnsAt = typeof ColumnsAt.Type
export declare namespace ColumnsAt {
  /**
   * The `ColumnsAt` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = ReadonlyArray<MatchingColumns.Encoded>
}

/**
 * The column a field read at a matching, in a file of `columnCount` columns: the columns of the last matching at or
 * before it, since columns change only at a match. None when the list has no such matching, as for a field that reads
 * no column.
 *
 * **Details**
 *
 * `readAt(columnsAt, { matching: 1, columnCount: 12 })("sku")` gives `O.some(2)`.
 *
 * @category getters
 */
export const readAt: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
   *
   * const apply = (columnsAt: Parameters<typeof readAt>[0], at: Parameters<typeof readAt>[1]) => readAt(at)(columnsAt)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (at: {
    readonly matching: number
    readonly columnCount: number
  }): (columnsAt: ColumnsAt) => (field: Field) => O.Option<number>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
   *
   * const apply = (columnsAt: Parameters<typeof readAt>[0], at: Parameters<typeof readAt>[1]) => readAt(columnsAt, at)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    columnsAt: ColumnsAt,
    at: { readonly matching: number; readonly columnCount: number }
  ): (field: Field) => O.Option<number>
} = dual(2, (columnsAt: ColumnsAt, at: { readonly matching: number; readonly columnCount: number }) => {
  const found = A.findLast(columnsAt, (entry) => entry.matching <= at.matching)
  return (field: Field): O.Option<number> =>
    O.flatMap(found, (entry) => columnRead(entry.columns, { field, columnCount: at.columnCount }))
})
