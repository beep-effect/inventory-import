/**
 * Every column of one table the table assistant may use: what a request carries and every answer is checked against.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CatalogColumn } from "./CatalogColumn.value.ts"

/**
 * Each column is named once: with one id twice the assistant would read the first entry, so reordering the entries
 * would change what it allows for the same column.
 *
 * @category predicates
 */
export const namesEachColumnOnce = S.makeFilter(
  (columns: ReadonlyArray<{ readonly id: string }>) =>
    A.length(A.dedupe(A.map(columns, (column) => column.id))) === A.length(columns),
  {
    title: "Each column once",
    description: "No two columns of a catalog have the same id.",
    expected: "every column id once"
  }
)

/**
 * Every column of the table the assistant may use
 *
 * **Details**
 *
 * Every column of one table the assistant may use. A second table adopts the assistant by giving its own.
 *
 * @see {@link ColumnCatalog.Encoded} for the list of catalog columns
 * @category models
 */
export const ColumnCatalog = S.Array(CatalogColumn)
  .check(S.isMinLength(1), S.isMaxLength(40), namesEachColumnOnce)
  .pipe(
    $I.annotate("ColumnCatalog", { description: "Every column of the table the assistant may use" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema)
    }))
  )
export type ColumnCatalog = typeof ColumnCatalog.Type
export declare namespace ColumnCatalog {
  /**
   * The encoded value of `ColumnCatalog`, written out.
   *
   * @see {@link ColumnCatalog} for the schema that checks the list of catalog columns
   * @category models
   */
  export type Encoded = ReadonlyArray<CatalogColumn.Encoded>
}
