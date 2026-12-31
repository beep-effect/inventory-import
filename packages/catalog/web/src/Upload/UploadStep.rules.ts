/**
 * What the first screen says and offers, from what was saved of an upload and the imports not confirmed yet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import type { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"
import type { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"

import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { ImportStep } from "../Import/values/ImportStep.value.ts"
import { RemovalNote } from "./RemovalNote.catalog.ts"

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
  readonly lines: ReadonlyArray<{ readonly fileName: string; readonly createdAt: DateTime.Utc }>
  readonly busy: boolean
  readonly canImport: boolean
}): boolean => {
  const landed = O.exists(input.stopped, ({ file, savedAt }) =>
    A.some(
      input.lines,
      (line) => line.fileName === file.name && DateTime.isGreaterThanOrEqualTo(line.createdAt, savedAt)
    )
  )
  return O.isSome(input.stopped) && !landed && !input.busy && input.canImport
}

const wroteItems = (event: OpenImportLine["history"][number]): boolean =>
  ImportEvent.guards.Confirmed(event) && event.created + event.updated > 0

/**
 * Whether an import can be removed: not while it has items it created, or a confirm that wrote and was not taken back
 * since, as the server keeps it with what it wrote. A confirm that created and replaced nothing leaves nothing to keep.
 *
 * @category predicates
 */
export const removeOffered = ({ itemsStored, history }: Pick<OpenImportLine, "itemsStored" | "history">): boolean => {
  const sinceTakenBack = A.takeWhile(A.reverse(history), (event) => !ImportEvent.guards.TakenBack(event))
  return !itemsStored && !A.some(sinceTakenBack, wroteItems)
}

/**
 * What a person is told of a file they are about to remove: whether anything was imported from it, read from its
 * confirms and take-backs, oldest first.
 *
 * **Details**
 *
 * What a take-back kept had changed since the import, and removing the file leaves it alone. A confirm that wrote
 * nothing changes nothing of this. When a confirm that wrote was not taken back, the note claims nothing of it: the
 * server decides whether that file can go.
 *
 * @category getters
 */
export const removalNote = (history: OpenImportLine["history"]): RemovalNote => {
  if (!A.some(history, wroteItems)) return RemovalNote.cases.NothingImported.make({})
  const told = A.filter(history, (event) => ImportEvent.guards.TakenBack(event) || wroteItems(event))
  if (!O.exists(A.last(told), ImportEvent.guards.TakenBack)) return RemovalNote.cases.StillImported.make({})
  return A.some(history, (event) => ImportEvent.guards.TakenBack(event) && event.kept > 0)
    ? RemovalNote.cases.TakenBackInPart.make({})
    : RemovalNote.cases.TakenBack.make({})
}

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
