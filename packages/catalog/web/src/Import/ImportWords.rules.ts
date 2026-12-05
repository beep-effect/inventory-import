/**
 * The sentences of an import that are built from its numbers: what is left to decide on an open import, why a
 * confirm imported nothing, and a column of the file no field reads. The status words they share are `importWords`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { WordsShape } from "@beep/locale/Words"

import { DraftBusy, DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { reviewFailures } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import type { RefusalWords } from "@inventory/client/SayError.runtime"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"

/**
 * Render a missing import, changed draft or unfinished take-back refusal in the reader's language.
 *
 * @category formatting
 */
export const importRefusalFor =
  (reader: WordsShape) =>
  (error: unknown): O.Option<RefusalWords> => {
    const stillWriting = S.is(DraftBusy)(error) && reviewFailures.cases.guards.StillWriting(error.detail)
    if (!S.is(DraftMoved)(error) && !S.is(ImportNotFound)(error) && !stillWriting) return O.none()
    return O.some({
      title: reader.say(ReviewScreen.cases.ImportRefused.make({}), reviewScreen),
      sentence: reader.say(error.detail, reviewFailures)
    })
  }

/**
 * Whole counts in the person’s number format.
 *
 * @category constants
 */
export const wholeNumber = new Intl.NumberFormat()

/**
 * What is left to do on an open import, for its card on the Upload step: the rows that wait for a decision and the
 * rows that cannot be imported as written, each under its own name and with the number the review shows for it.
 * They were once one number called "need a decision", which the review then showed as two.
 *
 * **Example** (Summarizing unresolved and unimportable rows)
 *
 * ```ts
 * import { leftToDecide } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * leftToDecide({ decision: 24, cannot: 21, rows: 200 }) // => "24 of 200 rows need a decision, 21 cannot be imported"
 * ```
 *
 * @category getters
 */
export const leftToDecide = (progress: {
  readonly decision: number
  readonly cannot: number
  readonly rows: number
}): string => {
  const of = `of ${wholeNumber.format(progress.rows)} ${progress.rows === 1 ? "row" : "rows"}`
  const decision = wholeNumber.format(progress.decision)
  const cannot = wholeNumber.format(progress.cannot)
  if (progress.decision === 0 && progress.cannot === 0) return "Nothing left to decide"
  if (progress.decision === 0) return `${cannot} ${of} cannot be imported`
  const needs = `${decision} ${of} ${progress.decision === 1 ? "needs" : "need"} a decision`
  return progress.cannot === 0 ? needs : `${needs}, ${cannot} cannot be imported`
}

/**
 * What the Review step says when a confirm was not made: nothing was imported, and why. Until the newer picture is
 * read it says only that it is being read (the totals below are not the import's yet); then how many rows it decides
 * otherwise (none where only a column was matched) and the accepts taken back, named with `accepts`. It never says
 * where the change was made: the person's own match on this screen can be the cause. Where the import had not changed
 * but a stored item the confirm compares with had, it says the server's sentence, which names the item (`said`).
 *
 * **Example** (Preserving the reason supplied for a refused import)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { heldBackSentence } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * heldBackSentence({ why: { read: true, apart: 1, accepts: [], said: O.some("Refresh row 12.") }, accepts: "", words: englishWords })
 * // => "Refresh row 12."
 * ```
 *
 * @category formatting
 */
export const heldBackSentence = (input: {
  readonly why: {
    readonly read: boolean
    readonly apart: number
    readonly accepts: ReadonlyArray<{ readonly kind: TakenBackKind }>
    readonly said: O.Option<string>
  }
  /** The accepts taken back, in words. */
  readonly accepts: string
  readonly words: WordsShape
}): string => {
  const { why, accepts, words } = input
  if (O.isSome(why.said)) return why.said.value
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  if (!why.read) return say(c.HeldReading.make({}))
  const rows = why.apart > 0 ? say(c.HeldApart.make({ count: why.apart })) : say(c.HeldChanged.make({}))
  const taken = A.isReadonlyArrayEmpty(why.accepts)
    ? ""
    : say(
        (A.every(why.accepts, (taken) => TakenBackKind.is.Accept(taken.kind)) ? c.HeldAccepts : c.HeldDecisions).make({
          count: why.accepts.length,
          accepts
        })
      ) + " "
  return say(c.HeldReady.make({ why: rows, taken }))
}

/**
 * A column of the file no field of an item reads, said the same on every step: it is not imported, and how many rows
 * hold a value in it.
 *
 * **Example** (Explaining an unused column with values)
 *
 * ```ts
 * import { notImportedColumn } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * notImportedColumn({ label: "Internal Notes", filled: 20 }) // => "“Internal Notes” is not imported (20 rows have a value)"
 * ```
 *
 * @category formatting
 */
export const notImportedColumn = (column: { readonly label: string; readonly filled: number }): string =>
  `“${column.label}” is not imported (${column.filled} ${column.filled === 1 ? "row has" : "rows have"} a value)`
