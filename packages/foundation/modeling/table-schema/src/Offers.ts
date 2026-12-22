/**
 * What a column offers besides its cell: the filter inputs a person may use on it, and the metrics and groupings an
 * aggregation may take of it. Each is bounded by the port's policy row for the column's data type.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as R from "effect/Record"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { GroupByKind, PropertyMetricKind } from "./Aggregation.ts"
import type { PropertyTypeKind } from "./DataTypeValues.ts"
import type { OperatorOf, PropertyOperator } from "./FilterPolicy.ts"
import { allowedOperators } from "./FilterPolicy.ts"
import { $I } from "./internal/identity.ts"

/**
 * A control that writes filter leaves for one column.
 *
 * **Details**
 *
 * {@link inputOperators} lists the operators each control can write.
 *
 * @see {@link FilterInput.Encoded} for the input alternatives including `"Exact"` and `"Contains"`
 * @category models
 */
export const FilterInput = LiteralKit([
  "Facet",
  "Range",
  "DateRange",
  "Toggle",
  "Blank",
  "Contains",
  "Text",
  "Exact"
]).pipe($I.annotate("FilterInput", { description: "A control that writes filter leaves for one column." }))

export type FilterInput = typeof FilterInput.Type

export declare namespace FilterInput {
  /**
   * `FilterInput` on the wire.
   *
   * @see {@link FilterInput} for the schema that distinguishes the cases including `"Exact"` and `"Contains"`
   * @category models
   */
  export type Encoded = "Exact" | "Contains" | "Text" | "Blank" | "Facet" | "Range" | "DateRange" | "Toggle"
}

/**
 * The leaves each filter input writes: "is" and "is not" write `Eq` (`Exact`), today's day comparisons the four bounds
 * (`DateRange`), the text comparisons the three text leaves (`Text`; "does not contain" is a `Not` of one). An input
 * is offered on a data type only when the type allows every one.
 *
 * @category constants
 */
export const inputOperators = {
  Facet: ["Eq", "In"],
  Range: ["Lt", "Gt", "Lte", "Gte"],
  DateRange: ["Lt", "Gt", "Lte", "Gte"],
  Toggle: ["Eq"],
  Blank: ["IsNull"],
  Contains: ["Contains"],
  Text: ["ContainsText", "StartsWith", "EndsWith"],
  Exact: ["Eq"]
} as const satisfies R.ReadonlyRecord<FilterInput, A.NonEmptyReadonlyArray<PropertyOperator>>

/**
 * The filter inputs whose every leaf the data type allows: a `Contains` input on an `Integer` is a compile error.
 *
 * @category models
 */
export type FilterInputOf<T extends PropertyTypeKind> = {
  readonly [I in FilterInput]: (typeof inputOperators)[I][number] extends OperatorOf<T> ? I : never
}[FilterInput]

/**
 * The filter inputs a data type allows, at run time: the value-level twin of {@link FilterInputOf}.
 *
 * **Example** (List the inputs of two data types)
 *
 * ```ts
 * import { filterInputsFor } from "@beep/table-schema/Offers"
 *
 * const inputs = [filterInputsFor("Boolean"), filterInputsFor("Array"), filterInputsFor("String")]
 * inputs // => [["Facet", "Toggle", "Blank", "Exact"], ["Blank", "Contains"], ["Facet", "Range", "DateRange", "Toggle", "Blank", "Text", "Exact"]]
 * ```
 *
 * @category getters
 */
export const filterInputsFor = (tag: PropertyTypeKind): ReadonlyArray<FilterInput> => {
  const allowed: ReadonlyArray<PropertyOperator> = allowedOperators[tag]
  return A.filter(FilterInput.literals, (input) =>
    A.every(inputOperators[input], (leaf: PropertyOperator) => A.contains(allowed, leaf))
  )
}

/**
 * What one level of the match offers, widened to every name: the primitives read it as a plain value.
 *
 * @category models
 */
export interface Offers {
  readonly filters: ReadonlyArray<FilterInput>
  readonly metrics: ReadonlyArray<PropertyMetricKind>
  readonly groupings: ReadonlyArray<GroupByKind>
}
