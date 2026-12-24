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
 * Moves recorded by a match, stored as JSON text.
 *
 * **Details**
 *
 * Every field that began to read another column at a match, oldest first, read from its stored JSON text.
 *
 * @see {@link MovesJson.Encoded} for the moves json supplied as a string
 * @see {@link ColumnMove} for the fields of each decoded move
 * @category models
 */
export const MovesJson = ColumnMove.pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("MovesJson", { description: "Moves recorded by a match, stored as JSON text." })
)
export type MovesJson = typeof MovesJson.Type
export declare namespace MovesJson {
  /**
   * The `MovesJson` shape as it is encoded.
   *
   * @see {@link MovesJson} for the schema that checks the moves json supplied as a string
   * @category models
   */
  export type Encoded = string
}
