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
 * @category models
 */
export const StoredSeveral = StoredDecision.pipe(
  S.Array,
  $I.annotate("StoredSeveral", { description: "Several decisions for one row as the browser keeps them" })
)
/** The decoded value of `StoredSeveral`. */
export type StoredSeveral = typeof StoredSeveral.Type
export declare namespace StoredSeveral {
  export type Encoded = ReadonlyArray<StoredDecision.Encoded>
}
