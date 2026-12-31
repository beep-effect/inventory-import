/**
 * What the page found of the work it kept, and the one thing to do about it. Three stores can disagree after a full
 * disk, a cleared browser or a stop halfway: the small record, the kept file and the database.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as O from "effect/Option"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import type { Draft, RefusedBecause, Request, UnopenedBecause } from "@inventory/catalog-local/Draft"
import { Command } from "@inventory/catalog-local/Draft"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"

import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import type { Prepared } from "./values/Prepared.value.ts"

export type Recovery = Data.TaggedEnum<{
  readonly Nothing: {}
  readonly Finish: { readonly draftId: string }
  readonly Open: { readonly draft: Draft }
  readonly Repair: { readonly draft: Draft }
  readonly ReadFile: { readonly draftId: string; readonly file: File }
  readonly FileGone: { readonly draftId: string }
  readonly Lost: { readonly lost: LostDraft }
  readonly Mismatch: {}
}>

/**
 * What an opened database, the record and the kept file say together.
 *
 * **Details**
 *
 * `Repair` is a draft that the record does not name. `Finish` is a copy let go on purpose whose page stopped before it
 * forgot the file. `Lost` is a draft the browser cleared, and only the person ends that state.
 *
 * @category constructors
 */
export const Recovery = Data.taggedEnum<Recovery>()

/**
 * A draft the browser cleared: which one, the name of its file, and the online import that has it where it was shared.
 *
 * @category models
 */
export interface LostDraft {
  readonly draftId: string
  readonly fileName: O.Option<string>
  readonly importId: O.Option<ImportId>
}

export type Question = Data.TaggedEnum<{
  readonly Sheet: SheetQuestion & { readonly draftId: string }
  readonly Lost: LostDraft
}>

/**
 * The sheets that hold rows, and the one the app would read. No suggestion where that one was refused.
 *
 * @category models
 */
export interface SheetQuestion {
  readonly fileName: string
  readonly sheets: ReadonlyArray<SheetSummary>
  readonly suggested: O.Option<string>
}

/**
 * What the page asks before there is a draft to show: which sheet to read, or to acknowledge a cleared draft.
 *
 * @category constructors
 */
export const Question = Data.taggedEnum<Question>()

interface Found {
  readonly row: Prepared
  readonly file: O.Option<File>
  readonly draft: O.Option<Draft>
}

const withDraft = ({ draft, row }: { readonly draft: Draft; readonly row: Prepared }): Recovery =>
  O.match(row.file, {
    onNone: () => Recovery.Repair({ draft }),
    // The record names another file, so neither may be touched.
    onSome: (id) => (id === draft.source.id ? Recovery.Open({ draft }) : Recovery.Mismatch())
  })

const withoutDraft = (input: Pick<Found, "file" | "row"> & { readonly draftId: string }): Recovery => {
  const { draftId, file, row } = input
  if (row.leaving) return Recovery.Finish({ draftId })
  if (O.isSome(row.revision)) {
    const importId = O.map(row.handover, (known) => known.importId)
    const fileName = O.orElse(row.fileName, () => O.map(file, ({ name }) => name))
    return Recovery.Lost({ lost: { draftId, fileName, importId } })
  }
  return O.match(file, {
    onNone: () => Recovery.FileGone({ draftId }),
    onSome: (kept) => Recovery.ReadFile({ draftId, file: kept })
  })
}

/**
 * One answer for every combination of the record, the kept file and an opened database.
 *
 * **Gotchas**
 *
 * Another tab may write between the reads of the three stores. Read the database once more, after the record, before
 * believing `Repair` or `Lost`.
 *
 * @category getters
 */
export const recover = ({ draft, file, row }: Found): Recovery => {
  if (O.isSome(draft)) return withDraft({ draft: draft.value, row })
  return O.match(row.file, {
    onNone: () => Recovery.Nothing(),
    onSome: (draftId) => withoutDraft({ draftId, file, row })
  })
}

/**
 * What the page says of a worker that could not open the saved work, or stopped serving it.
 *
 * @category getters
 */
export const whyUnopened = (because: UnopenedBecause): OfflineRefusal =>
  OfflineRefusal.make({ reason: because === "NotOpened" ? "Unopened" : because })

/**
 * What the page says of a command the worker refused. A change that was refused leaves the last save as it was.
 *
 * @category getters
 */
export const whyFailed = (input: {
  readonly because: RefusedBecause
  readonly command: Request["command"]
}): OfflineRefusal => {
  const { because, command } = input
  if (because === "Unreadable") return OfflineRefusal.make({ reason: "Unopened" })
  if (!Command.guards.Read(command)) return OfflineRefusal.make({ reason: "Save" })
  return OfflineRefusal.make({ reason: because === "Full" ? "Full" : "Unopened" })
}

const withRows = (sheets: ReadonlyArray<SheetSummary>) => A.filter(sheets, ({ rowCount }) => rowCount > 0)

/**
 * The question a workbook asks before any of its sheets becomes a draft. None for a CSV, and where only one sheet has
 * rows.
 *
 * @category getters
 */
export const sheetToAsk = ({ start, workbook }: LocalFile): O.Option<SheetQuestion> =>
  workbook.pipe(
    O.map(({ chosen, sheets }) => ({
      fileName: start.head.fileName,
      sheets: withRows(sheets),
      suggested: O.some(chosen.name)
    })),
    O.filter(({ sheets }) => sheets.length > 1)
  )

/**
 * The sheets that are left to choose from when one was refused. None where the whole file has to go.
 *
 * @category getters
 */
export const sheetInstead = ({ problem, sheets }: RefusedFile): O.Option<SheetQuestion> =>
  sheets.pipe(
    O.map((all) => ({ fileName: problem.fileName, sheets: withRows(all), suggested: O.none<string>() })),
    O.filter((left) => left.sheets.length > 1)
  )

/**
 * What the page says of a file it could not save, before or after its rows were read. Both ask for the file again, for
 * nothing of it stayed.
 *
 * @category getters
 */
export const notSaved = (input: { readonly fileName: string; readonly wasRead: boolean }) =>
  FileProblem.make({
    kind: "Incomplete",
    fileName: input.fileName,
    problem: input.wasRead
      ? `The rows of "${input.fileName}" were not saved on this device, and nothing half saved is left.`
      : `"${input.fileName}" was not kept on this device.`,
    todo: "Free some space, then choose the file again."
  })
