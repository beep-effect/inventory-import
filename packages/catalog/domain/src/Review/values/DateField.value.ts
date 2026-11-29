/**
 * The two date fields of an item: a cell of either reads as a day.
 *
 * @packageDocumentation
 */

import { Field } from "@inventory/catalog-contract/values/Field.value"

/** The two date fields: a cell of either reads as a day, written year-month-day once it is stored. */
export const DateField = Field.pick(["firstReceivedOn", "discontinuedOn"])
/** The decoded value of `DateField`. */
export type DateField = typeof DateField.Type
