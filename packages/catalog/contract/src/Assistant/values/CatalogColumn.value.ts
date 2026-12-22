/**
 * One column of a table as the table assistant may use it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ColumnId } from "./ColumnId.value.ts"
import { ColumnType } from "./ColumnType.value.ts"
import { ViewOperator } from "./ViewOperator.value.ts"

/**
 * The closed set of comparisons per type of column. A catalog may allow fewer for a column, never more: a boolean is
 * only ever "is yes" or "is no", and a list column is compared only with its own values.
 *
 * @category constants
 */
export const operatorsFor: R.ReadonlyRecord<ColumnType, ReadonlyArray<ViewOperator>> = {
  Text: ["iLike", "notILike", "eq", "ne"],
  Number: ["eq", "ne", "lt", "lte", "gt", "gte", "isEmpty", "isNotEmpty"],
  Boolean: ["eq"],
  Select: ["inArray", "notInArray"]
}

/**
 * Checks every offered comparison against the column type. A boolean column offering a greater-than filter would
 * let the assistant construct a request the server must refuse.
 *
 * **Details**
 *
 * decision: 2026-12-01-schemas-admitting-impossible-states-tightened-stored-data-read-leniently
 *
 * @category predicates
 */
export const offersWhatItsTypeAllows = S.makeFilter(
  (column: { readonly type: ColumnType; readonly operators: ReadonlyArray<ViewOperator> }) =>
    A.every(column.operators, (operator) => A.contains(operatorsFor[column.type], operator)),
  {
    title: "Comparisons its type allows",
    description: "A column's comparisons are among those its type allows (`operatorsFor`).",
    expected:
      "only comparisons the column's type allows: text iLike, notILike, eq, ne; number eq, ne, lt, lte, gt, gte, isEmpty, isNotEmpty; boolean eq; select inArray, notInArray"
  }
)

/**
 * Only a select column has values to choose from: any other column sends `values: []`.
 *
 * @category predicates
 */
export const valuesOnlyOnSelect = S.makeFilter(
  (column: { readonly type: ColumnType; readonly values: ReadonlyArray<string> }) =>
    ColumnType.is.Select(column.type) || A.isReadonlyArrayEmpty(column.values),
  {
    title: "Values only on a select column",
    description: "Only a select column lists the values it can hold; any other column's list is empty.",
    expected: "an empty values list on a text, number or boolean column"
  }
)

/**
 * One column of a table as the assistant may use it
 *
 * **Details**
 *
 * One column of a table as the assistant may use it: what it is called, what it holds and what it allows.
 *
 * @see {@link CatalogColumn.Encoded} for fields such as `id` and `label`
 * @category models
 */
export class CatalogColumn extends S.Opaque<CatalogColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ColumnId,
    label: S.String.check(S.isMinLength(1), S.isMaxLength(80)).annotateKey({
      description: "The column's heading as the person reads it"
    }),
    type: ColumnType,
    sortable: S.Boolean.annotateKey({ description: "The table can be ordered by this column" }),
    hideable: S.Boolean.annotateKey({ description: "The person may hide this column" }),
    operators: S.Array(ViewOperator).check(S.isMaxLength(12)).annotateKey({
      description: "The comparisons a filter on this column may use; empty when it cannot be filtered"
    }),
    values: S.Array(S.String.check(S.isMaxLength(80)))
      .check(S.isMaxLength(100))
      .annotateKey({ description: "For a select column, every value it can hold; empty otherwise" })
  })
    .check(offersWhatItsTypeAllows, valuesOnlyOnSelect)
    .pipe($I.annotate("CatalogColumn", { description: "One column of a table as the assistant may use it" }))
) {}

export declare namespace CatalogColumn {
  /**
   * The encoded value of `CatalogColumn`, written out.
   *
   * @see {@link CatalogColumn} for the schema that checks fields such as `id` and `label`
   * @category models
   */
  export interface Encoded {
    readonly id: ColumnId.Encoded
    readonly label: string
    readonly type: ColumnType.Encoded
    readonly sortable: boolean
    readonly hideable: boolean
    readonly operators: ReadonlyArray<ViewOperator.Encoded>
    readonly values: ReadonlyArray<string>
  }
}
