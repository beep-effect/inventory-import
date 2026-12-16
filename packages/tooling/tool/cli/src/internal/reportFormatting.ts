/**
 * The columns and resource measurements printed by the CLI's reports.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

/**
 * A whole number with a comma between each three digits: 1840 is "1,840".
 *
 * @category formatting
 */
export const groupedCount = (whole: number): string => Str.replace(/\B(?=(\d{3})+(?!\d))/g, ",")(`${Math.round(whole)}`)

/**
 * CPU time in a report: one decimal under ten seconds, whole and grouped above.
 *
 * @category formatting
 */
export const cpuSecondsText = (time: Duration.Duration): string => {
  const seconds = Duration.toSeconds(time)
  return seconds < 10 ? `${Num.round(seconds, 1)} s` : `${groupedCount(seconds)} s`
}

/**
 * A size in a report: 9.4 GiB.
 *
 * @category formatting
 */
export const byteSizeText = (size: ByteSize.ByteSize): string => ByteSize.format(size, { precision: 1 })

/**
 * Rows of cells as lines, each column as wide as its widest cell, two spaces between.
 *
 * @category formatting
 */
export const alignedRows = (rows: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> => {
  const widths = A.head(rows).pipe(
    O.getOrElse(() => A.empty<string>()),
    A.map((_, column) =>
      A.reduce(rows, 0, (most, row) => Math.max(most, A.get(row, column).pipe(O.getOrElse(() => "")).length))
    )
  )
  return A.map(rows, (row) =>
    Str.trimEnd(
      A.join(
        A.map(row, (cell, column) => Str.padEnd(A.get(widths, column).pipe(O.getOrElse(() => 0)))(cell)),
        "  "
      )
    )
  )
}

/**
 * A count with its noun, singular for one and plural for every other number, nought included.
 *
 * @category formatting
 */
export const plural: {
  /**
   * Data-last: the nouns first, for a pipe.
   *
   * **Example** (Naming a count in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { plural } from "./reportFormatting.ts"
   *
   * pipe(0, plural("file", "files"))
   * // => "0 files"
   * ```
   */
  (one: string, many: string): (count: number) => string
  /**
   * Data-first: the count and both nouns.
   *
   * **Example** (Naming one file)
   *
   * ```ts
   * import { plural } from "./reportFormatting.ts"
   *
   * plural(1, "file", "files")
   * // => "1 file"
   * ```
   */
  (count: number, one: string, many: string): string
} = dual(3, (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`)

/**
 * Names in a sentence: `a`, `a and b`, `a, b and c`.
 *
 * **Example** (Naming three files)
 *
 * ```ts
 * import { namesSaid } from "./reportFormatting.ts"
 *
 * namesSaid(["a.md", "b.md", "c.md"])
 * // => "a.md, b.md and c.md"
 * ```
 *
 * @category formatting
 */
export const namesSaid = (names: A.NonEmptyReadonlyArray<string>): string =>
  names.length === 1 ? A.headNonEmpty(names) : `${A.join(A.initNonEmpty(names), ", ")} and ${A.lastNonEmpty(names)}`

/**
 * How many times each string occurs, sorted most first and then by name.
 *
 * **Example** (Counting the kinds of three changes)
 *
 * ```ts
 * import { counted } from "./reportFormatting.ts"
 *
 * counted(["fix", "feat", "fix"])
 * // => [["fix", 2], ["feat", 1]]
 * ```
 *
 * @category getters
 */
export const counted = (values: ReadonlyArray<string>): ReadonlyArray<readonly [string, number]> =>
  A.sort(
    A.map(A.dedupe(values), (value): readonly [string, number] => [
      value,
      A.length(A.filter(values, (one) => one === value))
    ]),
    Order.combine(
      Order.mapInput(Order.flip(Order.Number), ([, count]: readonly [string, number]) => count),
      Order.mapInput(Order.String, ([value]: readonly [string, number]) => value)
    )
  )
