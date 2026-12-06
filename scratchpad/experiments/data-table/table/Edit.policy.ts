/**
 * Which data types edit in a cell, and with which editor: one row a data type, as the port's other policies are
 * (`orderable`, `allowedMetrics`, `allowedGroupings`). Decision five-data-types-edit-in-the-first-editing-slice: the
 * five the Items table edits get an editor, and a column of any other type does not edit until a table needs it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { PropertyDefinition } from "../core/Property/Property.model.ts"
import { $I } from "../internal/identity.ts"

/**
 * Which editor a value is changed with: a list to pick from (a yes or no, a code of a fixed set), a whole number, a
 * fraction, an exact decimal, a text, a day, a list of words, or none: the type does not edit.
 *
 * @category models
 */
export const EditorKind = LiteralKit(["Choice", "Whole", "Fraction", "Exact", "Text", "Day", "Words", "None"]).pipe(
  $I.annotate("EditorKind", { description: "Which editor a data type's value is changed with." })
)

/**
 * Runtime type of {@link EditorKind}.
 *
 * @category models
 */
export type EditorKind = typeof EditorKind.Type

/**
 * Companion namespace for {@link EditorKind}.
 *
 * @category type-level
 */
export declare namespace EditorKind {
  /**
   * Encoded form of {@link EditorKind}.
   *
   * @category type-level
   */
  export type Encoded = "Choice" | "Whole" | "Fraction" | "Exact" | "Text" | "Day" | "Words" | "None"
}

/**
 * The editor of each data type. Boolean, Integer, Decimal, String and Date edit; every other type is `None`. A type
 * added later takes its row here (Byte, Short and Long as Whole, Float and Double as Fraction, a list as Words).
 *
 * @category policies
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
} as const satisfies { readonly [K in PropertyTypeKind]: EditorKind }

/**
 * The editor of one property: its data type's row, except that a text whose definition lists its values (a literal
 * union: a category, a unit) is picked from that list.
 *
 * @category policies
 */
export const editorOf = (definition: PropertyDefinition): EditorKind => {
  const kind = editorKind[definition.dataType.type]
  return EditorKind.is.Text(kind) && O.isSome(definition.options) ? EditorKind.Enum.Choice : kind
}
