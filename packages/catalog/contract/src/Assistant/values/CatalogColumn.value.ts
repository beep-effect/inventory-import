/**
 * One column of a table as the table assistant may use it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ColumnId } from "./ColumnId.value.ts"
import { ColumnType } from "./ColumnType.value.ts"
import { ViewOperator } from "./ViewOperator.value.ts"

/** One column of a table as the assistant may use it: what it is called, what it holds and what it allows. */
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
  }).annotate({ identifier: "CatalogColumn", description: "One column of a table as the assistant may use it" })
) {}

/** The encoded value of `CatalogColumn`, written out. */
export declare namespace CatalogColumn {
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
