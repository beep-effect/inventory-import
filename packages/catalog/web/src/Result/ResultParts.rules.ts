/**
 * The parts of what a confirmed import did not import, and the sum that shows every row of the file is accounted for,
 * each counted from the stored rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { countNotImportedParts } from "@inventory/catalog-contract/Import/values/NotImportedPart.value"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"

import { importWords } from "../Import/ImportWords.data.ts"
import { rowCount } from "./ResultWords.rules.ts"

/** A part with its words and count. */
type Part = readonly [string, number]

const said = (parts: ReadonlyArray<Part>): ReadonlyArray<string> =>
  A.map(
    A.filter(parts, ([, n]) => n > 0),
    ([words, n]) => `${words} ${n}`
  )

/**
 * The named parts of the rows not imported, each with its count, leaving out a part with none: Needs a decision,
 * Cannot import and Left out in the review's words, then a row changed before it was written, then the rows of an
 * earlier confirm that cannot be split.
 *
 * @category getters
 */
export const notImportedParts = (result: ImportResult): ReadonlyArray<string> => {
  const counted = countNotImportedParts(result.rows)
  return said([
    [defaultReviewWords.needs, counted.Decision],
    [defaultReviewWords.cannot, counted.Cannot],
    [defaultReviewWords.out, counted.Out],
    [importWords.changedAtWrite, counted.Changed],
    [importWords.unsplit, counted.Unsplit]
  ])
}

/**
 * "Not imported 43: Needs a decision 22 · Cannot import 21", or nothing when every row came in or was already there.
 *
 * @category formatting
 */
export const notImportedSentence = (result: ImportResult): string =>
  result.notImported === 0
    ? ""
    : `${importWords.NotImported} ${result.notImported}: ${A.join(notImportedParts(result), " · ")}`

/**
 * The outcomes that hold rows, added up to the rows of the file: "Imported 11 + Already there 154 + Not imported 43 =
 * 208 rows in items.csv".
 *
 * @category formatting
 */
export const sumSentence = (input: { readonly result: ImportResult; readonly fileName: string }): string => {
  const { result } = input
  const parts = said([
    [importWords.Created, result.created],
    [importWords.Updated, result.updated],
    [importWords.Already, result.already],
    [importWords.NotImported, result.notImported],
    [importWords.TakenBack, result.takenBack]
  ])
  return `${A.join(parts, " + ")} = ${rowCount(result.rows.length)} in ${input.fileName}`
}

/**
 * Whether some rows not imported were confirmed before a confirm kept their outcome, so the screen says why they are
 * counted together.
 *
 * @category predicates
 */
export const someUnsplit = (result: ImportResult): boolean => countNotImportedParts(result.rows).Unsplit > 0
