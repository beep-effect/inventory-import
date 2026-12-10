/**
 * The sentences for a field the table could not type: where it is, what it holds, and, for the person writing the
 * table, what to do about it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"
import { UntypedReason } from "@beep/table-schema/UntypedField.schema"

import { defaultLabel } from "../table/Label.rules.ts"
import { cellWords } from "./CellWords.data.ts"

// The field by its path: each part in sentence case, an array's element read as "each" ("Vendors › each › Unit
// cost"); the row itself when the path is empty.
const fieldLabel = (path: ReadonlyArray<string>): string =>
  A.isReadonlyArrayNonEmpty(path)
    ? pipe(
        path,
        A.map((part) => (part === "[]" ? "each" : defaultLabel(part))),
        A.join(" › ")
      )
    : "The row"

// What the field holds, said of the field, and what the person writing the table does about it.
const said = (reason: UntypedReason): { readonly holds: string; readonly todo: string } =>
  UntypedReason.match(reason, {
    UnknownDeclaration: ({ identifier }) => ({
      holds: O.match(identifier, {
        onNone: () => "a kind of value the table does not know",
        onSome: (name) => `a kind of value the table does not know (${name})`
      }),
      todo: "Name it with a value type, or leave it out."
    }),
    MixedUnion: ({ members }) => ({
      holds: `one of ${members} different shapes`,
      todo: "A column shows one kind of value: leave it out of the table by name."
    }),
    NonStringLiterals: () => ({
      holds: "a choice of numbers or yes and no",
      todo: "A column offers only text choices: leave it out."
    }),
    Tuple: () => ({ holds: "a fixed list of different values", todo: "No column shows one: leave it out." }),
    IndexSignature: () => ({
      holds: "a record whose keys are not known in advance",
      todo: "No column shows one: leave it out."
    }),
    Recursive: () => ({
      holds: "a value that holds values of its own kind, a tree",
      todo: "No column shows one: leave it out."
    }),
    NoTableType: ({ astTag }) => ({ holds: `nothing a column can show (${astTag})`, todo: "Leave it out." }),
    NestedAbsence: () => ({
      holds: "a value that may be missing inside a value that may be missing",
      todo: "A cell cannot tell the two apart: make one of them present."
    }),
    AbsentElement: () => ({
      holds: "a list whose items may be missing",
      todo: "A list has no empty places: make its items present, or leave it out."
    }),
    SymbolKey: ({ description }) => ({
      holds: O.match(description, {
        onNone: () => "a value keyed by a symbol",
        onSome: (name) => `a value keyed by the symbol ${name}`
      }),
      todo: "Key it by a name, or leave it out of the schema."
    }),
    NotAName: ({ name }) => ({ holds: `a value under the name "${name}", which is not a name`, todo: "Rename it." }),
    ValueTypeDisagrees: ({ identity, declared, found }) => ({
      holds: `${cellWords.kinds[found]}, named ${identity}, which is ${cellWords.kinds[declared]}`,
      todo: "Fix the name or the value type."
    }),
    NotAPrimaryKey: ({ found }) => ({
      holds: `${cellWords.kinds[found]}, which cannot identify a row`,
      todo: "Choose another primary key."
    }),
    NotAField: () => ({ holds: "not a field of the row", todo: "Name one of the row's fields." }),
    NotARow: () => ({ holds: "not a row of named fields", todo: "Give the row's own schema." })
  })

/**
 * One line of the "Could not type" note, for the person writing the table: the field, why no column shows it, and
 * what to do. Shown where the table itself could not be made.
 *
 * @category formatting
 */
export const untypedFieldSentence = (field: UntypedField): string => {
  const { holds, todo } = said(field.reason)
  return `${fieldLabel(field.path)}: ${holds}. ${todo}`
}

/**
 * One line of the note under a working table, for the person reading it: a field the table left out, and why, said
 * as what happened.
 *
 * @category formatting
 */
export const leftOutSentence = (field: UntypedField): string =>
  `${fieldLabel(field.path)} is not shown: it holds ${said(field.reason).holds}.`
