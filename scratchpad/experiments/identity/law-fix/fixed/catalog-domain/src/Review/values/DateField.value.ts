/**
 * The two date fields of an item: a cell of either reads as a day.
 *
 * @packageDocumentation
 */

import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"

/** The two date fields: a cell of either reads as a day, written year-month-day once it is stored. */
export const DateField = Field.pick(["firstReceivedOn", "discontinuedOn"]).pipe($I.annotate("DateField", {
  description: "The fields of an item that read as calendar dates."
}))
/** The decoded value of `DateField`. */
export type DateField = typeof DateField.Type
/** `DateField` on the wire. */
export declare namespace DateField {
  export type Encoded = "firstReceivedOn" | "discontinuedOn"
}
