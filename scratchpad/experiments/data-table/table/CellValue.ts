/**
 * A raw value of a run-time table, read by its property's data type: the tagged union code that is not a cell
 * matches on.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { PropertyDefinition } from "../core/Property/Property.model.ts"
import type { DecodedValue } from "../core/Value/Value.behavior.ts"
import { isValue } from "../core/Value/Value.behavior.ts"

/**
 * One value tagged by its data type. The union is correlated: an `Integer` holds a number, never a string.
 *
 * @category models
 */
export type CellValue = {
  readonly [T in PropertyTypeKind]: { readonly _tag: T; readonly value: DecodedValue[T] }
}[PropertyTypeKind]

const CellCase = Data.taggedEnum<CellValue>()

const tagged =
  <T extends PropertyTypeKind>({
    tag,
    construct
  }: {
    readonly tag: T
    readonly construct: (fields: { readonly value: DecodedValue[T] }) => CellValue
  }) =>
  (value: unknown): O.Option<CellValue> =>
    isValue[tag](value) ? O.some(construct({ value })) : O.none()

const toCellValue: { readonly [T in PropertyTypeKind]: (value: unknown) => O.Option<CellValue> } = {
  Boolean: tagged({ tag: "Boolean", construct: CellCase.Boolean }),
  Byte: tagged({ tag: "Byte", construct: CellCase.Byte }),
  Short: tagged({ tag: "Short", construct: CellCase.Short }),
  Integer: tagged({ tag: "Integer", construct: CellCase.Integer }),
  Long: tagged({ tag: "Long", construct: CellCase.Long }),
  Float: tagged({ tag: "Float", construct: CellCase.Float }),
  Double: tagged({ tag: "Double", construct: CellCase.Double }),
  Decimal: tagged({ tag: "Decimal", construct: CellCase.Decimal }),
  String: tagged({ tag: "String", construct: CellCase.String }),
  Date: tagged({ tag: "Date", construct: CellCase.Date }),
  Timestamp: tagged({ tag: "Timestamp", construct: CellCase.Timestamp }),
  Array: tagged({ tag: "Array", construct: CellCase.Array }),
  Struct: tagged({ tag: "Struct", construct: CellCase.Struct })
}

/**
 * Reads a raw value as its property's data type says, or `None` when it is not what the type says.
 *
 * @category constructors
 */
export const cellValue: {
  (value: unknown): (definition: PropertyDefinition) => O.Option<CellValue>
  (definition: PropertyDefinition, value: unknown): O.Option<CellValue>
} = dual(2, (definition: PropertyDefinition, value: unknown): O.Option<CellValue> =>
  toCellValue[definition.dataType.type](value)
)
