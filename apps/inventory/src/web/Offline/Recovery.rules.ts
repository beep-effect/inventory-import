/**
 * What the page found of the work it kept, and the one thing to do about it. Three stores can disagree after a full
 * disk, a cleared browser or a stop halfway: the small record, the kept file and the database.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import type { Draft, RefusedBecause, Request, UnopenedBecause } from "@inventory/catalog-local/Draft"
import { Command } from "@inventory/catalog-local/Draft"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"

import type { TakesFiles } from "./NextFile.rules.ts"
import { nextStep } from "./NextFile.rules.ts"
import { onlineSays } from "./SharedWords.data.ts"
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
 * `Repair` is a draft that the record does not name yet: it names none, or a file that was never saved as a draft. The
 * draft is the saved work, so it wins. `Mismatch` is a record that names another saved draft. `Finish` is a copy let go
 * on purpose whose page stopped before it forgot the file. `Lost` is a draft the browser cleared, and only the person
 * ends that state.
 *
 * @category constructors
 */
export const Recovery = Data.taggedEnum<Recovery>()

/**
 * A draft the browser cleared: which one, the name of its file, and the online import that has it where it was shared.
 * No import once it was `removed` online, for then the server has nothing of the work either.
 *
 * @category models
 */
export interface LostDraft {
  readonly draftId: string
  readonly fileName: O.Option<string>
  readonly importId: O.Option<ImportId>
  readonly removed: boolean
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

const withDraft = ({ draft, row }: { readonly draft: Draft; readonly row: Prepared }): Recovery => {
  if (O.contains(row.file, draft.source.id)) return Recovery.Open({ draft })
  // A revision is the mark of another saved draft, so neither may be touched.
  return O.isSome(row.file) && O.isSome(row.revision) ? Recovery.Mismatch() : Recovery.Repair({ draft })
}

const withoutDraft = (input: Pick<Found, "file" | "row"> & { readonly draftId: string }): Recovery => {
  const { draftId, file, row } = input
  if (row.leaving) return Recovery.Finish({ draftId })
  if (O.isSome(row.revision)) {
    const removed = O.exists(row.handover, (known) => known.removed)
    const importId = row.handover.pipe(
      O.filter(() => !removed),
      O.map((known) => known.importId)
    )
    const fileName = O.orElse(row.fileName, () => O.map(file, ({ name }) => name))
    return Recovery.Lost({ lost: { draftId, fileName, importId, removed } })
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
 * believing `Repair`, `Mismatch` or `Lost`: {@link isDoubtful} names them.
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
 * Whether an answer may only be the trace of another tab that wrote between two reads. Then the database is read again.
 *
 * @category predicates
 */
export const isDoubtful = Recovery.$match({
  Nothing: () => false,
  Finish: () => false,
  Open: () => false,
  Repair: () => true,
  ReadFile: () => false,
  FileGone: () => false,
  Lost: () => true,
  Mismatch: () => true
})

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

/**
 * How the page puts a question: its heading, and what a screen reader is told once it appears.
 *
 * @category formatting
 */
export const questionHeading: (asks: Question) => string = Question.$match({
  Sheet: () => "Which sheet has your items?",
  Lost: () => "Your browser cleared this draft"
})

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
 * What the page says of an unread file that gave way to the draft another tab saved first.
 *
 * @category formatting
 */
export const savedFirst = (input: { readonly dropped: O.Option<string>; readonly saved: string }): string => {
  const dropped = O.match(input.dropped, { onNone: () => "The other file", onSome: (name) => `“${name}”` })
  return `${dropped} was not kept, because “${input.saved}” was saved first.`
}

/**
 * What the page says of a file that is gone from the record, where another tab's draft is open now.
 *
 * **Details**
 *
 * `gaveWay` says whether the record tells that the draft was saved while the file was still there. The tab that put the
 * record right names that cause, and so does every other one. Without it either tab may have let the file go, so no
 * cause is named.
 *
 * @category formatting
 */
export const openedInstead = (input: {
  readonly dropped: string
  readonly gaveWay: boolean
  readonly opened: string
}): string =>
  input.gaveWay
    ? savedFirst({ dropped: O.some(input.dropped), saved: input.opened })
    : `“${input.dropped}” is no longer kept here. “${input.opened}” was saved in another tab and is open now.`

/**
 * What the page says of a pressed sheet, where another tab saved another sheet of the same workbook first.
 *
 * @category formatting
 */
export const sheetSavedFirst = (input: {
  readonly fileName: string
  readonly pressed: string
  readonly saved: string
}): string =>
  `Sheet “${input.pressed}” was not read, because sheet “${input.saved}” of “${input.fileName}” was saved first.`

/**
 * What the page says of a file that another tab let go while this one still read it.
 *
 * @category formatting
 */
export const letGoElsewhere = (fileName: string): string => `“${fileName}” was not kept: another tab let it go.`

/**
 * What the page says of a file it could not keep, because another tab had chosen one before.
 *
 * @category formatting
 */
export const chosenFirst = (fileName: string): string =>
  `“${fileName}” was not kept, because another tab had already chosen a file.`

const advise = ({ problem, todo }: { readonly problem: FileProblem; readonly todo: string }): FileProblem =>
  FileProblem.make(Struct.assign(problem, { todo }))

/**
 * The refusal of a file that is gone from this device. It always ends in choosing the file again. Where this browser
 * takes no new file, the online import takes the place of the reader's advice, which speaks of choosing.
 *
 * @category getters
 */
export const chooseAgain = (input: TakesFiles & { readonly problem: FileProblem }): FileProblem => {
  const { noNewFiles, problem } = input
  if (noNewFiles) return advise({ problem, todo: `${nextStep(input).again}${onlineSays}` })
  if (/choose/iu.test(problem.todo)) return problem
  return advise({ problem, todo: `${problem.todo} Then choose the file again.` })
}

/**
 * What the page says of a sheet that was refused, beside the other sheets of its workbook.
 *
 * @category formatting
 */
export const sheetRefused = (input: TakesFiles & { readonly problem: FileProblem }): string => {
  const { noNewFiles, problem } = input
  return noNewFiles
    ? `${problem.problem} Pick another sheet. With edit access, you can also mend the file and import it online.`
    : `${problem.problem} ${problem.todo}`
}

/**
 * What the page says of a file that was changed, moved or deleted after the person chose it.
 *
 * @category getters
 */
export const movedFile = (fileName: string) =>
  FileProblem.make({
    kind: "Incomplete",
    fileName,
    problem: `"${fileName}" was moved or changed since you chose it.`,
    todo: "Choose the file again."
  })

/**
 * What the page says of a first save whose end nobody could tell it. A file that was saved after all opens with the
 * next choice.
 *
 * @category getters
 */
export const unconfirmed = (input: TakesFiles & { readonly fileName: string }) =>
  FileProblem.make({
    kind: "Incomplete",
    fileName: input.fileName,
    problem: `This device did not finish in time, so it could not be confirmed that "${input.fileName}" was saved.`,
    todo: input.noNewFiles ? nextStep(input).again : "Choose the file again, or choose another."
  })

/**
 * What the page says of a file it could not save, before or after its rows were read. Both end in the next step for the
 * file, for nothing of it stayed.
 *
 * @category getters
 */
export const notSaved = (input: TakesFiles & { readonly fileName: string; readonly wasRead: boolean }) =>
  FileProblem.make({
    kind: "Incomplete",
    fileName: input.fileName,
    problem: input.wasRead
      ? `The rows of "${input.fileName}" were not saved on this device, and nothing half saved is left.`
      : `"${input.fileName}" was not kept on this device.`,
    todo: input.noNewFiles ? nextStep(input).again : "Free some space, then choose the file again."
  })
