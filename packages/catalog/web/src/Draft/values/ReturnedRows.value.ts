/**
 * The decision returned for each row, including a removed decision.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/**
 * Decisions returned by row, with an empty option for a removed decision
 *
 * **Details**
 *
 * Each row key maps to a {@link RowDecision} or an empty option that clears the previous decision.
 *
 * @see {@link ReturnedRows.Encoded} for the optional decisions indexed by row
 * @category models
 */
export const ReturnedRows = S.Record(S.String, S.Option(RowDecision)).pipe(
  $I.annotate("ReturnedRows", { description: "Decisions returned by row, with an empty option for a removed decision" })
)
export type ReturnedRows = typeof ReturnedRows.Type
export declare namespace ReturnedRows {
  /**
   * A row map whose empty option clears that row's decision and whose present option carries its decision flags.
   *
   * @see {@link ReturnedRows} for the schema that checks the optional decisions indexed by row
   * @category models
   */
  export type Encoded = R.ReadonlyRecord<string, O.Option<RowDecision.Encoded>>
}
