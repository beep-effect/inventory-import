/**
 * A raw value of a run-time table, read by its property's data type: the tagged union code that is not a cell
 * matches on.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as P from "effect/Predicate"
import type * as R from "effect/Record"

import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import type { PropertyDefinition } from "@beep/table-schema/Property"
import type { DecodedValue } from "@beep/table-schema/ValueBehavior"
import { isValue } from "@beep/table-schema/ValueBehavior"

/**
 * One value tagged by its data type. The union is correlated: an `Integer` holds a number, never a string.
 *
 * @category models
 */
export type CellValue = Data.TaggedEnum<{
  readonly [T in PropertyTypeKind]: { readonly value: DecodedValue[T] }
}>

// Each case's own constructor, keyed by its data type, so a tag read from a definition builds its own case.
const cases: { readonly [T in PropertyTypeKind]: (args: { readonly value: DecodedValue[T] }) => CellValue } =
  Data.taggedEnum<CellValue>()

const tagged =
  <T extends PropertyTypeKind>(tag: T) =>
  (value: unknown): O.Option<CellValue> => {
    const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
    const make = cases[tag]
    return guard(value) ? O.some(make({ value })) : O.none()
  }

const toCellValue: R.ReadonlyRecord<PropertyTypeKind, (value: unknown) => O.Option<CellValue>> = {
  Boolean: tagged("Boolean"),
  Byte: tagged("Byte"),
  Short: tagged("Short"),
  Integer: tagged("Integer"),
  Long: tagged("Long"),
  Float: tagged("Float"),
  Double: tagged("Double"),
  Decimal: tagged("Decimal"),
  String: tagged("String"),
  Date: tagged("Date"),
  Timestamp: tagged("Timestamp"),
  Array: tagged("Array"),
  Struct: tagged("Struct")
}

/**
 * Reads a raw value as its property's data type says, or `None` when it is not what the type says.
 *
 * @category constructors
 */
export const cellValue: {
  /**
   * Data-last: the raw value first, for a pipe from the definition.
   *
   * **Example** (A whole number read as one)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { cellValue } from "@inventory/data-table/CellValue.rules"
   *
   * const quantity = PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * pipe(quantity, cellValue(4), O.map((value) => value._tag)) // => O.some("Integer")
   * ```
   */
  (value: unknown): (definition: PropertyDefinition) => O.Option<CellValue>
  /**
   * Data-first: the definition and the raw value.
   *
   * **Example** (A fraction is not a whole number)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { cellValue } from "@inventory/data-table/CellValue.rules"
   *
   * const quantity = PropertyDefinition.make({ dataType: IntegerType.make({}) })
   * O.isNone(cellValue(quantity, 21.5)) // => true
   * ```
   */
  (definition: PropertyDefinition, value: unknown): O.Option<CellValue>
} = dual(2, (definition: PropertyDefinition, value: unknown): O.Option<CellValue> =>
  toCellValue[definition.dataType.type](value)
)
