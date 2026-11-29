/**
 * A row id as text: the key a draft holds each row's decision under. The one thing not to break: a key of any
 * other form than a row id's names no row.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { rowIdPattern } from "../../values/RowId.id.ts"

/**
 * A row id as text: the key a draft has always held, checked against the row id's form (`RowId`). A key of any other
 * form names no row, so a record drops it and a list refuses it.
 */
export const RowKey = S.String.check(S.isPattern(rowIdPattern))
/** The decoded value of `RowKey`: a row id as text. */
export type RowKey = typeof RowKey.Type
/** `RowKey` on the wire. */
export declare namespace RowKey {
  export type Encoded = string
}
