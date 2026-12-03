/**
 * The decision returned for each row, including a removed decision.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

/** The decision returned for each row, including a removed decision. */
export const ReturnedRows = S.Record(S.String, S.Option(RowDecision))
/** The decoded row map. */
export type ReturnedRows = typeof ReturnedRows.Type
/** The row map on the wire. */
export declare namespace ReturnedRows {
  export type Encoded = Readonly<Record<string, O.Option<RowDecision.Encoded>>>
}
