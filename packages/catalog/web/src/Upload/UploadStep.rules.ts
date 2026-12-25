/**
 * What the first screen says and offers, from what was saved of an upload and the imports not confirmed yet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"
import type { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"

import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { ImportStep } from "../Import/values/ImportStep.value.ts"

/**
 * A file whose upload stopped with the page, and when its progress was saved.
 *
 * @category models
 */
export type Stopped = { readonly file: StoredFile; readonly savedAt: DateTime.Utc }

/**
 * The file whose upload stopped with the page, if what was saved stopped on Upload with a file.
 *
 * @category getters
 */
export const stoppedOf = (saved: O.Option<SavedProgress>): O.Option<Stopped> =>
  O.flatMap(saved, (progress) =>
    ImportStep.is.upload(progress.step)
      ? O.map(progress.file, (file) => ({ file, savedAt: progress.savedAt }))
      : O.none()
  )

/**
 * Whether Continue is offered for a stopped file: not once an import of it exists (a reload while the server was
 * preparing it still finished it, and it is in the list), not during an upload, and only to a reader who may import.
 *
 * @category predicates
 */
export const continueOffered = (input: {
  readonly stopped: O.Option<Stopped>
  readonly views: ReadonlyArray<{ readonly fileName: string; readonly createdAt: DateTime.Utc }>
  readonly busy: boolean
  readonly canImport: boolean
}): boolean => {
  const landed = O.exists(input.stopped, ({ file, savedAt }) =>
    A.some(
      input.views,
      (view) => view.fileName === file.name && DateTime.isGreaterThanOrEqualTo(view.createdAt, savedAt)
    )
  )
  return O.isSome(input.stopped) && !landed && !input.busy && input.canImport
}

/**
 * Whether an import can be removed: not once it has created items, since the server keeps it with what it wrote.
 *
 * @category predicates
 */
export const removeOffered = (view: Pick<ImportView, "createdRows">): boolean =>
  A.isReadonlyArrayEmpty(view.createdRows)

/**
 * The picker's reasons are codes (`file-type`, `too-many-files`), not the person's words: say what the file is not, or
 * that one file is taken at a time.
 *
 * @category formatting
 */
export const rejectedSentence = (input: {
  readonly fileName: string
  readonly reasons: ReadonlyArray<string>
}): string =>
  A.contains(input.reasons, "file-type")
    ? `"${input.fileName}" is not a spreadsheet. Choose a .csv or .xlsx file.`
    : A.contains(input.reasons, "too-many-files")
      ? `Choose one file at a time: "${input.fileName}" was not taken.`
      : `"${input.fileName}" could not be taken. Choose a .csv or .xlsx file.`

/**
 * How many older files the list leaves out, and what makes them show.
 *
 * @category formatting
 */
export const olderSentence = (input: { readonly count: number; readonly canImport: boolean }): string => {
  const shows = input.canImport
    ? `Remove or import one above to see ${input.count === 1 ? "it" : "them"}.`
    : `${input.count === 1 ? "It appears" : "They appear"} once an editor removes or imports one above.`
  return `${wholeNumber.format(input.count)} older ${input.count === 1 ? "file is" : "files are"} not shown. ${shows}`
}
