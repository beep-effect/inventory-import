/**
 * The words a cell shows: yes and no, a count of items, what each data type holds, for a value a column could
 * not show, and why a format could not print a value.
 *
 * @packageDocumentation
 */

import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { FormatRefusedReason } from "../core/ValueFormat/ValueFormat.behavior.ts"

/**
 * The cells' words, each set once.
 *
 * @category data
 */
export const cellWords = {
  yes: "Yes",
  no: "No",
  item: "item",
  items: "items",
  notShown: "not shown",
  missing: "Missing, and it is required",
  /** What a value of each data type is, as "Not <words>" reads it. */
  kinds: {
    Boolean: "yes or no",
    Byte: "a whole number",
    Short: "a whole number",
    Integer: "a whole number",
    Long: "a whole number",
    Float: "a number",
    Double: "a number",
    Decimal: "a decimal number",
    String: "text",
    Date: "a day",
    Timestamp: "a date and time",
    Array: "a list",
    Struct: "a group of fields"
  },
  /** Why a format could not print a value, said before the value as written: "Not a currency code: US$". */
  refused: {
    NotItsValue: "Not a value this format prints",
    NotACurrencyCode: "Not a currency code",
    NotAUnit: "Not a unit",
    NotAnInteger: "Not a whole number",
    NoLabel: "No label for",
    NoLookup: "Cannot be looked up",
    NotAZone: "Not a time zone",
    BadSettings: "The format's settings do not print"
  }
} as const satisfies {
  readonly yes: string
  readonly no: string
  readonly item: string
  readonly items: string
  readonly notShown: string
  readonly missing: string
  readonly kinds: { readonly [T in PropertyTypeKind]: string }
  readonly refused: { readonly [R in FormatRefusedReason]: string }
}
