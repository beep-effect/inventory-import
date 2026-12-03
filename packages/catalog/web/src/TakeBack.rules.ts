/**
 * What one match took back, said once: how many decisions of which kind, and on which rows. The lines above the
 * review and the Match notices both end their sentence with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"

/** How many rows of one take-back are named by number before the rest are counted. */
const rowsNamedInLine = 10

/**
 * Name a match's affected rows and count, after the words that say what the match did.
 *
 * @example takenPartsSentence({ lead: "Marcus matched SKU again", kind: "stored", count: 2, rows: ["row-4", "row-9"] })
 * // "Marcus matched SKU again: 2 keep-or-replace answers were taken back, on rows 4 and 9."
 */
export const takenPartsSentence = (taken: {
  readonly lead: string
  readonly kind: TakenBackKind
  readonly count: number
  readonly rows: ReadonlyArray<string>
}): string => {
  const one = taken.count === 1
  const kinds: Record<TakenBackKind, string> = {
    Accept: one ? "accepted proposal was" : "accepted proposals were",
    Stored: one ? "keep-or-replace answer was" : "keep-or-replace answers were",
    Twin: one ? "row kept over its twin was" : "rows kept over their twins were",
    undo: one ? "undone fix was" : "undone fixes were"
  }
  const numbers = A.map(A.take(taken.rows, rowsNamedInLine), (id) => Str.replace(/^row-/, "")(id))
  const more = taken.count - numbers.length
  const listed = A.match(numbers, {
    onEmpty: () => "",
    onNonEmpty: (numbers) =>
      more > 0
        ? `${A.join(numbers, ", ")} and ${more} more`
        : numbers.length === 1
          ? A.join(numbers, "")
          : `${A.join(A.take(numbers, numbers.length - 1), ", ")} and ${A.lastNonEmpty(numbers)}`
  })
  const where = A.isReadonlyArrayEmpty(numbers) ? "" : `, on ${one ? "row" : "rows"} ${listed}`
  return `${taken.lead}: ${taken.count} ${kinds[taken.kind]} taken back${where}.`
}
