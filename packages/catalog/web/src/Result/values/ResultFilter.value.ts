/**
 * The rows a reader can choose to see in the Result table.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"

import { $I } from "../../internal/identity.ts"

/**
 * The rows the result shows: all, or those of one outcome
 *
 * **Details**
 *
 * The rows the result shows: all of them, or those of one outcome.
 *
 * @category models
 */
export const ResultFilter = LiteralKit(["All", ...OutcomeKind.literals]).pipe(
  $I.annotate("ResultFilter", {
    description: "The rows the result shows: all, or those of one outcome"
  })
)
export type ResultFilter = typeof ResultFilter.Type
export declare namespace ResultFilter {
  /**
   * The filter as it is written.
   *
   * @category models
   */
  export type Encoded = "All" | OutcomeKind.Encoded
}
