/**
 * A row id as text: the key a draft holds each row's decision under. The one thing not to break: a key of any
 * other form than a row id's names no row.
 *
 * @packageDocumentation
 */

import { rowIdText } from "../../values/RowId.id.ts"

/**
 * A row id as text: the key a draft has always held, checked against the row id's form (`RowId`). A key of any other
 * form names no row, so a record drops it and a list refuses it.
 *
 * **Details**
 *
 * A row id as text.
 *
 * @see {@link RowKey.Encoded} for the row key supplied as a string
 * @category models
 */
export const RowKey = rowIdText
export type RowKey = typeof RowKey.Type
export declare namespace RowKey {
  /**
   * `RowKey` on the wire.
   *
   * @see {@link RowKey} for the schema that checks the row key supplied as a string
   * @category models
   */
  export type Encoded = string
}
