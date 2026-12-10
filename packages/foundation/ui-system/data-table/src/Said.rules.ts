/**
 * What a column says of one value outside a cell: its owner's words, else the value as written.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { Said } from "./values/Said.value.ts"

/**
 * What says a column's values: its owner's words for a value, where a level gives them (`ResolvedColumn.words`).
 *
 * @category models
 */
export interface Says {
  readonly words: O.Option<(value: unknown) => O.Option<string>>
}

/**
 * What a column says of a value: in its owner's words (its `words`), else as written.
 *
 * **Example** (Saying a code the list does not hold)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { saidOf } from "@inventory/data-table/Said.rules"
 *
 * saidOf({ words: O.none() }, 12).text // => "12"
 * ```
 *
 * @category getters
 */
export const saidOf: {
  /**
   * Data-last: the value first, for a pipe from the column.
   *
   * **Example** (A column with no words says the value as written)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { saidOf } from "@inventory/data-table/Said.rules"
   *
   * pipe({ words: O.none() }, saidOf("M8")).text // => "M8"
   * ```
   */
  (value: unknown): (column: Says) => Said
  /**
   * Data-first: the column and the value.
   *
   * **Example** (A number as written)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { saidOf } from "@inventory/data-table/Said.rules"
   *
   * saidOf({ words: O.none() }, 40).text // => "40"
   * ```
   */
  (column: Says, value: unknown): Said
} = dual(2, (column: Says, value: unknown): Said =>
  column.words.pipe(
    O.flatMap((say) => say(value)),
    O.match({
      onNone: () => Said.cases.AsWritten.make({ text: String(value) }),
      onSome: (text) => Said.cases.InWords.make({ text })
    })
  )
)
