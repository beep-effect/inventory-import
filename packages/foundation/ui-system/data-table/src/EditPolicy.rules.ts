/**
 * Which data types edit in a cell, and with which editor: one row a data type, as the port's other policies are
 * (`orderable`, `allowedMetrics`, `allowedGroupings`). Decision five-data-types-edit-in-the-first-editing-slice: the
 * five the Items table edits get an editor, and a column of any other type does not edit until a table needs it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { PropertyDefinition } from "@beep/table-schema/Property"

import { editorKind } from "./EditPolicy.data.ts"
import { EditorKind } from "./values/EditorKind.value.ts"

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
