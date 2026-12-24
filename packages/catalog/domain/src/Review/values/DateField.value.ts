/**
 * The two date fields of an item: a cell of either reads as a day.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"

/**
 * The fields of an item that read as calendar dates.
 *
 * **Details**
 *
 * The two date fields: a cell of either reads as a day, written year-month-day once it is stored.
 *
 * @see {@link DateField.Encoded} for the input alternatives `"firstReceivedOn"` and `"discontinuedOn"`
 * @category models
 */
// literal-case: These members mirror the stored item field names.
export const DateField = Field.pick(["firstReceivedOn", "discontinuedOn"]).pipe(
  $I.annotate("DateField", { description: "The fields of an item that read as calendar dates." }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type DateField = typeof DateField.Type
export declare namespace DateField {
  /**
   * The `DateField` shape as it is encoded.
   *
   * @see {@link DateField} for the schema that distinguishes the cases `"firstReceivedOn"` and `"discontinuedOn"`
   * @category models
   */
  export type Encoded = "firstReceivedOn" | "discontinuedOn"
}
