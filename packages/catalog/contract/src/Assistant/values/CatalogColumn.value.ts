// One column of a table as the table assistant may use it.
import * as S from "effect/Schema"
import { ColumnId } from "./ColumnId.value.ts"
import { ColumnType } from "./ColumnType.value.ts"
import { ViewOperator } from "./ViewOperator.value.ts"

/** One column of a table as the assistant may use it: what it is called, what it holds and what it allows. */
export const CatalogColumn = S.Struct({
  id: ColumnId,
  label: S.String.check(S.isMinLength(1), S.isMaxLength(80)).annotateKey({
    description: "The column's heading as the person reads it"
  }),
  type: ColumnType,
  sortable: S.Boolean.annotateKey({ description: "The table can be ordered by this column" }),
  hideable: S.Boolean.annotateKey({ description: "The person may hide this column" }),
  operators: S.Array(ViewOperator)
    .check(S.isMaxLength(12))
    .annotateKey({ description: "The comparisons a filter on this column may use; empty when it cannot be filtered" }),
  values: S.Array(S.String.check(S.isMaxLength(80)))
    .check(S.isMaxLength(100))
    .annotateKey({ description: "For a select column, every value it can hold; empty otherwise" })
}).annotate({ identifier: "CatalogColumn", description: "One column of a table as the assistant may use it" })
/** The decoded value of `CatalogColumn`. */
export type CatalogColumn = typeof CatalogColumn.Type
