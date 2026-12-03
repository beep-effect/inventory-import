/**
 * The column moves a draft keeps, as its `movesJson` column stores them. The one thing not to break: the text is the
 * JSON of the moves, oldest first, as every version of the app wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"

import { $I } from "../../internal/identity.ts"

/**
 * Every field that began to read another column at a match, oldest first, read from its stored JSON text.
 *
 * @category models
 * @since 0.0.0
 */
export const MovesJson = ColumnMove.pipe(S.Array, S.fromJsonString, $I.annotate("MovesJson", {
  description: "Moves recorded by a match, stored as JSON text."
}))
/**
 * The decoded value of `MovesJson`.
 *
 * @category models
 * @since 0.0.0
 */
export type MovesJson = typeof MovesJson.Type
/** `MovesJson` as stored: its JSON text. */
export declare namespace MovesJson {
  export type Encoded = string
}
