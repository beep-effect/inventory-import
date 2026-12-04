/**
 * The decision returned for each row, including a removed decision.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/**
 * Decisions returned by row, with an empty option for a removed decision
 *
 * @category models
 */
export const ReturnedRows = S.Record(S.String, S.Option(RowDecision)).pipe(
  $I.annotate("ReturnedRows", { description: "Decisions returned by row, with an empty option for a removed decision" })
)
/** The decoded row map. */
export type ReturnedRows = typeof ReturnedRows.Type
/** The row map on the wire. */
export declare namespace ReturnedRows {
  /**
   * A row map whose empty option clears that row's decision and whose present option carries its decision flags.
   *
   * @category models
   */
  export type Encoded = Readonly<Record<string, O.Option<RowDecision.Encoded>>>
}
