/**
 * Every column of one table the table assistant may use: what a request carries and every answer is checked against.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { CatalogColumn } from "./CatalogColumn.value.ts"

/** Every column of one table the assistant may use. A second table adopts the assistant by giving its own. */
export const ColumnCatalog = S.Array(CatalogColumn)
  .check(S.isMinLength(1), S.isMaxLength(40))
  .annotate({ description: "Every column of the table the assistant may use" })
/** The decoded value of `ColumnCatalog`. */
export type ColumnCatalog = typeof ColumnCatalog.Type
/** The encoded value of `ColumnCatalog`, written out. */
export declare namespace ColumnCatalog {
  export type Encoded = ReadonlyArray<CatalogColumn.Encoded>
}
