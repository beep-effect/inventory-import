/**
 * A raw value of a run-time table, read by its property's data type: the tagged union code that is not a cell
 * matches on.
 *
 * @packageDocumentation
 */
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as P from "effect/Predicate"

import type { PropertyTypeKind } from "@beep/table-schema/DataType.values"
import type { PropertyDefinition } from "@beep/table-schema/Property.model"
import type { DecodedValue } from "@beep/table-schema/Value.behavior"
import { isValue } from "@beep/table-schema/Value.behavior"

/**
 * One value tagged by its data type. The union is correlated: an `Integer` holds a number, never a string.
 *
 * @category models
 */
export type CellValue = {
  readonly [T in PropertyTypeKind]: { readonly _tag: T; readonly value: DecodedValue[T] }
}[PropertyTypeKind]

const tagged =
  <T extends PropertyTypeKind>(tag: T) =>
  (value: unknown): O.Option<{ readonly _tag: T; readonly value: DecodedValue[T] }> => {
    const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
    return guard(value) ? O.some({ _tag: tag, value }) : O.none()
  }

const toCellValue: { readonly [T in PropertyTypeKind]: (value: unknown) => O.Option<CellValue> } = {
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
  (value: unknown): (definition: PropertyDefinition) => O.Option<CellValue>
  (definition: PropertyDefinition, value: unknown): O.Option<CellValue>
} = dual(
  2,
  (definition: PropertyDefinition, value: unknown): O.Option<CellValue> =>
    toCellValue[definition.dataType.type](value)
)
