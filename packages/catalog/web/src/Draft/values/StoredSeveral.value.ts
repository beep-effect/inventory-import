/**
 * Several decisions of a row, as this browser keeps them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { StoredDecision } from "./StoredDecision.value.ts"

/**
 * Several decisions for one row as the browser keeps them
 *
 * @see {@link StoredSeveral.Encoded} for the list of saved decisions for one row
 * @category models
 */
export const StoredSeveral = StoredDecision.pipe(
  S.Array,
  $I.annotate("StoredSeveral", { description: "Several decisions for one row as the browser keeps them" })
)
export type StoredSeveral = typeof StoredSeveral.Type
export declare namespace StoredSeveral {
  /**
   * The encoded form accepted by the `StoredSeveral` schema.
   *
   * @see {@link StoredSeveral} for the schema that checks the list of saved decisions for one row
   * @category models
   */
  export type Encoded = ReadonlyArray<StoredDecision.Encoded>
}
