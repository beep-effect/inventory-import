/**
 * Whitespace handling for monthly stock comparisons.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../../internal/identity.ts"

/**
 * Whitespace-insensitive comparison of a monthly stock cell
 *
 * **Details**
 *
 * Comparison text only: the reviewed cell keeps its original spelling in the row and its reason.
 *
 * @category models
 */
export const MonthComparison = S.Trim.pipe(
  $I.annotate("MonthComparison", {
    description: "Whitespace-insensitive comparison of a monthly stock cell"
  })
)

export type MonthComparison = typeof MonthComparison.Type

export declare namespace MonthComparison {
  /**
   * The original text of a monthly stock cell.
   *
   * @category models
   */
  export type Encoded = string
}
