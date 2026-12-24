/**
 * Whitespace handling for monthly stock comparisons.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../internal/identity.ts"

/**
 * Whitespace-insensitive comparison of a monthly stock cell
 *
 * **Details**
 *
 * Comparison text only: the reviewed cell keeps its original spelling in the row and its reason.
 *
 * @see {@link MonthComparison.Encoded} for the stock cell text before trimming
 * @category models
 */
export const MonthComparison = S.Trim.pipe(
  $I.annotate("MonthComparison", {
    description: "Whitespace-insensitive comparison of a monthly stock cell"
  }),
  withStatics((schema) => {
    const decodeOption = S.decodeOption(schema)
    return {
      /** Whether the cell's comparison text begins with a minus sign. */
      hasNegativePrefix: (cell: string) => O.exists(decodeOption(cell), Str.startsWith("-"))
    }
  })
)

export type MonthComparison = typeof MonthComparison.Type

export declare namespace MonthComparison {
  /**
   * The original text of a monthly stock cell.
   *
   * @see {@link MonthComparison} for the schema that trims the stock cell text
   * @category models
   */
  export type Encoded = string
}
