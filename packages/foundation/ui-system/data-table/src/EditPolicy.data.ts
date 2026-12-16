/**
 * Which editor each data type is changed with.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"

import type { EditorKind } from "./values/EditorKind.value.ts"

/**
 * The editor of each data type. Boolean, Integer, Decimal, String and Date edit; every other type is `None`. A type
 * added later takes its row here (Byte, Short and Long as Whole, Float and Double as Fraction, a list as Words).
 *
 * @category constants
 */
export const editorKind = {
  Boolean: "Choice",
  Byte: "None",
  Short: "None",
  Integer: "Whole",
  Long: "None",
  Float: "None",
  Double: "None",
  Decimal: "Exact",
  String: "Text",
  Date: "Day",
  Timestamp: "None",
  Array: "None",
  Struct: "None"
} as const satisfies R.ReadonlyRecord<PropertyTypeKind, EditorKind>
