/**
 * The sentences of an import that are built from its numbers: what is left to decide on an open import, why a
 * confirm imported nothing, and a column of the file no field reads. The status words they share are `importWords`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"

/** Whole counts in the person’s number format. */
export const wholeNumber = new Intl.NumberFormat()

/**
 * What is left to do on an open import, for its card on the Upload step: the rows that wait for a decision and the
 * rows that cannot be imported as written, each under its own name and with the number the review shows for it.
 * They were once one number called "need a decision", which the review then showed as two.
 *
 * @example leftToDecide({ decision: 24, cannot: 21, rows: 200 }) // "24 of 200 rows need a decision, 21 cannot be imported"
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
 * @example heldBackSentence({ why: { read: true, apart: 1, accepts: [], said: O.none() }, accepts: "" }) // "Nothing was imported: 1 row is decided otherwise since you pressed Import. …"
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
}): string => {
  const { why, accepts } = input
  if (O.isSome(why.said)) return why.said.value
  if (!why.read) {
    return "Nothing was imported: the import changed while you were reviewing. Its newer version is being read; import again once it is shown."
  }
  const rows =
    why.apart === 0
      ? "the import changed while you were reviewing."
      : why.apart === 1
        ? "1 row is decided otherwise since you pressed Import."
        : `${why.apart} rows are decided otherwise since you pressed Import.`
  const one = why.accepts.length === 1
  const taken = A.isReadonlyArrayEmpty(why.accepts)
    ? ""
    : A.every(why.accepts, (taken) => TakenBackKind.is.Accept(taken.kind))
      ? ` A column was matched again after you accepted its proposal, so ${one ? "that accept was" : "those accepts were"} taken back: ${accepts}.`
      : ` A column was matched again after you decided, so ${one ? "that decision was" : "those decisions were"} taken back: ${accepts}.`
  return `Nothing was imported: ${rows}${taken} The review and its totals below show the import as it is now. Check them, then import again.`
}

/**
 * A column of the file no field of an item reads, said the same on every step: it is not imported, and how many rows
 * hold a value in it.
 *
 * @example notImportedColumn({ label: "Internal Notes", filled: 20 }) // "“Internal Notes” is not imported (20 rows have a value)"
 */
export const notImportedColumn = (column: { readonly label: string; readonly filled: number }): string =>
  `“${column.label}” is not imported (${column.filled} ${column.filled === 1 ? "row has" : "rows have"} a value)`
