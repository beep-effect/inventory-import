/**
 * One decision of a row, or none, as this browser keeps it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

/** One decision of a row, or none, as this browser keeps it: none is null. */
export const StoredDecision = S.OptionFromNullOr(RowDecision)
/** The decoded value of `StoredDecision`. */
export type StoredDecision = typeof StoredDecision.Type
export declare namespace StoredDecision {
  export type Encoded = RowDecision.Encoded | null
}
