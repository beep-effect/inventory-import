/**
 * The two date fields of an item: a cell of either reads as a day.
 *
 * @packageDocumentation
 */

import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"

/**
 * The fields of an item that read as calendar dates.
 *
 * **Details**
 *
 * The two date fields: a cell of either reads as a day, written year-month-day once it is stored.
 *
 * @category models
 */
// literal-case: These members mirror the stored item field names.
export const DateField = Field.pick(["firstReceivedOn", "discontinuedOn"]).pipe(
  $I.annotate("DateField", { description: "The fields of an item that read as calendar dates." })
)
export type DateField = typeof DateField.Type
export declare namespace DateField {
  /**
   * The `DateField` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "firstReceivedOn" | "discontinuedOn"
}
