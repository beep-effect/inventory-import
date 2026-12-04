/**
 * What a column offers besides its cell: the filter inputs a person may use on it, and the metrics and groupings an
 * aggregation may take of it. Each is bounded by the port's policy row for the column's data type.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"

import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { GroupByKind, PropertyMetricKind } from "../core/Aggregation/Aggregation.model.ts"
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { OperatorOf, PropertyOperator } from "../core/Filter/Filter.policy.ts"
import { allowedOperators } from "../core/Filter/Filter.policy.ts"

const $I = $ScratchpadId.create("experiments/data-table/table/Offers")

// The text input (ContainsText, StartsWith, EndsWith) is not here: its three leaves come with the filter, in the
// port's Filter model, in the slice that builds filtering.
/**
 * A control that writes filter leaves for one column.
 *
 * @category models
 * @since 0.0.0
 */
export const FilterInput = LiteralKit(["Facet", "Range", "DateRange", "Toggle", "Blank", "Contains"]).pipe(
  $I.annoteSchema("FilterInput", { description: "A control that writes filter leaves for one column." })
)

/**
 * Runtime type of {@link FilterInput}.
 *
 * @category models
 * @since 0.0.0
 */
export type FilterInput = typeof FilterInput.Type

/**
 * Companion namespace for {@link FilterInput}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace FilterInput {
  /**
   * Encoded form of {@link FilterInput}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = typeof FilterInput.Encoded
}

/**
 * The leaves each filter input writes. An input is offered on a data type only when the type allows every one.
 *
 * @category policies
 * @since 0.0.0
 */
export const inputOperators = {
  Facet: ["Eq", "In"],
  Range: ["Lt", "Gt", "Lte", "Gte"],
  DateRange: ["Gte", "Lte"],
  Toggle: ["Eq"],
  Blank: ["IsNull"],
  Contains: ["Contains"]
} as const satisfies { readonly [I in FilterInput]: A.NonEmptyReadonlyArray<PropertyOperator> }

/**
 * The filter inputs whose every leaf the data type allows: a `Contains` input on an `Integer` is a compile error.
 *
 * @category type-level
 * @since 0.0.0
 */
export type FilterInputOf<T extends PropertyTypeKind> = {
  readonly [I in FilterInput]: (typeof inputOperators)[I][number] extends OperatorOf<T> ? I : never
}[FilterInput]

/**
 * The filter inputs a data type allows, at run time: the value-level twin of {@link FilterInputOf}.
 *
 * **Example** (List the inputs of two data types)
 *
 * ```ts import.meta.vitest name="List the inputs of two data types"
 * import { filterInputsFor } from "./Offers.ts"
 *
 * const inputs = [filterInputsFor("Boolean"), filterInputsFor("Array")]
 * inputs // => [["Facet", "Toggle", "Blank"], ["Blank", "Contains"]]
 * ```
 *
 * @category policies
 * @since 0.0.0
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
 * @since 0.0.0
 */
export interface Offers {
  readonly filters: ReadonlyArray<FilterInput>
  readonly metrics: ReadonlyArray<PropertyMetricKind>
  readonly groupings: ReadonlyArray<GroupByKind>
}
