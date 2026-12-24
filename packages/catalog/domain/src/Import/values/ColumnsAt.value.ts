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
 * What filled each field from one matching of an import on
 *
 * **Details**
 *
 * One matching of an import: its number (0 as staged, one more at each match), the change that recorded it (0 for the
 * staging, which is no change) and what filled each field from then on.
 *
 * @see {@link MatchingColumns.Encoded} for fields such as `matching` and `change`
 * @category models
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
export declare namespace MatchingColumns {
  /**
   * The `MatchingColumns` shape as it is encoded.
   *
   * @see {@link MatchingColumns} for the schema that checks fields such as `matching` and `change`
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
 * @see {@link ColumnsAt.Encoded} for the ordered list of column matches
 * @category models
 */
export const ColumnsAt = S.Array(MatchingColumns).pipe(
  $I.annotate("ColumnsAt", {
    description: "What filled each field at every matching of one import, oldest first"
  })
)
export type ColumnsAt = typeof ColumnsAt.Type
export declare namespace ColumnsAt {
  /**
   * The `ColumnsAt` shape as it is encoded.
   *
   * @see {@link ColumnsAt} for the schema that checks the ordered list of column matches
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
   * **Example** (Read the SKU column at the matching the act saw)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ColumnAt, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
   * import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
   * import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
   *
   * const columns = { ...fieldColumnsOf([]), sku: ColumnAt.make({ index: 2 }) }
   * const columnsAt = [
   *   MatchingColumns.make({ matching: 0, change: 0, columns: fieldColumnsOf([]) }),
   *   MatchingColumns.make({ matching: 1, change: 4, columns })
   * ]
   * const after = readAt({ matching: 1, columnCount: 12 })(columnsAt)
   *
   * const sku = after("sku")
   * O.isSome(sku) && sku.value // => 2
   * ```
   */
  (at: {
    readonly matching: number
    readonly columnCount: number
  }): (columnsAt: ColumnsAt) => (field: Field) => O.Option<number>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the SKU column at the matching the act saw)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ColumnAt, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
   * import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
   * import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
   *
   * const columns = { ...fieldColumnsOf([]), sku: ColumnAt.make({ index: 2 }) }
   * const columnsAt = [
   *   MatchingColumns.make({ matching: 0, change: 0, columns: fieldColumnsOf([]) }),
   *   MatchingColumns.make({ matching: 1, change: 4, columns })
   * ]
   * const after = readAt(columnsAt, { matching: 1, columnCount: 12 })
   *
   * const sku = after("sku")
   * O.isSome(sku) && sku.value // => 2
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
