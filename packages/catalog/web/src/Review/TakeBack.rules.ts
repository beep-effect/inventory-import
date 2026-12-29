/**
 * What one match took back, said once: how many decisions of which kind, and on which rows. The lines above the
 * review and the Match notices both end their sentence with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

import type { WordsShape } from "@beep/locale/Words"

import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/** How many rows of one sentence are named by number before the rest are counted. */
const rowsNamedInLine = 10

/**
 * Rows by their number in the file, as one part of a sentence: the first ten, then how many more there are.
 *
 * **Example** (Naming the rows a sentence is about)
 *
 * ```ts
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { rowsListed } from "@inventory/catalog-web/Review/TakeBack.rules"
 *
 * rowsListed({ rows: ["row-3", "row-4"], count: 2, words: englishWords }) // => "3 and 4"
 * rowsListed({ rows: ["row-3", "row-4"], count: 9, words: englishWords }) // => "3, 4 and 7 more"
 * ```
 *
 * @category formatting
 */
export const rowsListed = (named: {
  readonly rows: ReadonlyArray<string>
  readonly count: number
  readonly words: WordsShape
}): string => {
  const say = named.words.say(reviewScreen)
  const c = ReviewScreen.cases
  const numbers = A.map(A.take(named.rows, rowsNamedInLine), (id) => Str.replace(/^row-/, "")(id))
  const more = named.count - numbers.length
  return A.match(numbers, {
    onEmpty: () => "",
    onNonEmpty: (numbers) =>
      more > 0
        ? say(c.SideMore.make({ details: A.join(numbers, ", "), count: more }))
        : numbers.length === 1
          ? A.join(numbers, "")
          : say(
              c.JoinLast.make({
                first: A.join(A.take(numbers, numbers.length - 1), ", "),
                last: A.lastNonEmpty(numbers)
              })
            )
  })
}

/**
 * Name a match's affected rows and count, after the words that say what the match did.
 *
 * **Example** (Naming both rows whose answers were taken back)
 *
 * ```ts
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { takenPartsSentence } from "@inventory/catalog-web/Review/TakeBack.rules"
 *
 * takenPartsSentence({ lead: "Marcus matched SKU again", kind: "Stored", count: 2, rows: ["row-4", "row-9"], words: englishWords })
 * // => "Marcus matched SKU again: 2 keep-or-replace answers were taken back, on rows 4 and 9."
 * ```
 *
 * @category formatting
 */
export const takenPartsSentence = (taken: {
  readonly lead: string
  readonly kind: TakenBackKind
  readonly count: number
  readonly rows: ReadonlyArray<string>
  readonly words: WordsShape
}): string => {
  const { words } = taken
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  const kinds = {
    Accept: c.MatchTakenAccept,
    Stored: c.MatchTakenStored,
    Twin: c.MatchTakenTwin,
    Undo: c.MatchTakenUndo
  }
  const where = A.isReadonlyArrayEmpty(taken.rows)
    ? ""
    : say(c.MatchTakenWhere.make({ listed: rowsListed(taken), count: taken.count }))
  const action = say(kinds[taken.kind].make({ count: taken.count }))
  return say(c.MatchTakenLine.make({ lead: taken.lead, action, where }))
}
