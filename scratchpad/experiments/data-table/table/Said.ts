/**
 * What a column says of one value outside a cell, told apart: in its owner's words, or as written.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * What says a column's values: its owner's words for a value, where a level gives them (`ResolvedColumn.words`).
 *
 * @category models
 */
export interface Says {
  readonly words: O.Option<(value: unknown) => O.Option<string>>
}

/**
 * What a column says of one value, outside a cell (a quick filter's entry, a group's name, a box's choice, what the
 * search reads): its owner's words where a level gives words for it (a code reads "Each"), else the value as written
 * (a code its list does not hold, a value of another type). Either way it says a text; which one is told apart.
 *
 * @category models
 */
export type Said = Data.TaggedEnum<{
  /** The owner's words for the value. */
  readonly InWords: { readonly text: string }
  /** No level has words for the value: it is said as written. */
  readonly AsWritten: { readonly text: string }
}>

/**
 * Constructors and matchers of {@link Said}.
 *
 * @category constructors
 */
export const Said = Data.taggedEnum<Said>()

/**
 * What a column says of a value: in its owner's words (its `words`), else as written.
 *
 * @category rules
 */
export const saidOf: {
  (value: unknown): (column: Says) => Said
  (column: Says, value: unknown): Said
} = dual(2, (column: Says, value: unknown): Said =>
  column.words.pipe(
    O.flatMap((say) => say(value)),
    O.match({
      onNone: () => Said.AsWritten({ text: String(value) }),
      onSome: (text) => Said.InWords({ text })
    })
  )
)
