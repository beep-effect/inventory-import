/**
 * The sentence for a field the table could not type: where it is, what it holds, and what to do about it.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"

import { defaultLabel } from "../table/Label.rules.ts"
import type { UntypedField } from "../table/UntypedField.schema.ts"
import { UntypedReason } from "../table/UntypedField.schema.ts"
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

/**
 * One line of the "Could not type" note, in a person's words: the field, why no column shows it, and what to do.
 *
 * @category formatting
 * @since 0.0.0
 */
export const untypedFieldSentence = (field: UntypedField): string => {
  const label = fieldLabel(field.path)
  const why = UntypedReason.match(field.reason, {
    UnknownDeclaration: ({ identifier }) =>
      O.match(identifier, {
        onNone: () => "a kind of value the table does not know. Name it with a value type, or leave it out.",
        onSome: (name) => `a kind of value the table does not know (${name}). Name it with a value type, or leave it out.`
      }),
    MixedUnion: ({ members }) =>
      `one of ${members} different shapes, and a column shows one kind of value. Leave it out of the table by name.`,
    NonStringLiterals: () => "a choice of numbers or yes and no, and a column offers only text choices. Leave it out.",
    Tuple: () => "a fixed list of different values, which no column shows. Leave it out.",
    IndexSignature: () => "a record whose keys are not known in advance, which no column shows. Leave it out.",
    Recursive: () => "a value that holds values of its own kind, a tree, which no column shows. Leave it out.",
    NoTableType: ({ astTag }) => `nothing a column can show (${astTag}). Leave it out.`,
    ValueTypeDisagrees: ({ identity, declared, found }) =>
      `named ${identity}, which is ${cellWords.kinds[declared]}, but it holds ${cellWords.kinds[found]}. Fix the name or the value type.`,
    NotAPrimaryKey: ({ found }) => `${cellWords.kinds[found]}, which cannot identify a row. Choose another primary key.`,
    NotARow: () => "not a row of named fields. Give the row's own schema."
  })
  return `${label}: ${why}`
}
