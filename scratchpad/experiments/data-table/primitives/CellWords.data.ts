/**
 * The words a cell shows: yes and no, a count of items, and what each data type holds, for a value a column could
 * not show.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"

/**
 * The cells' words, each set once.
 *
 * @category data
 * @since 0.0.0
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
  }
} as const satisfies {
  readonly yes: string
  readonly no: string
  readonly item: string
  readonly items: string
  readonly notShown: string
  readonly missing: string
  readonly kinds: { readonly [T in PropertyTypeKind]: string }
}
