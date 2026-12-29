/**
 * The rows, counts and history a person reads on the Result step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import type * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { Snapshot } from "@inventory/client/Model.runtime"
import { when, whenShort } from "@inventory/ui/Dates.rules"

import { importWords } from "../Import/ImportWords.data.ts"
import { notImportedColumn } from "../Import/ImportWords.rules.ts"
import { rowCount, theyWere } from "./ResultWords.rules.ts"
import { ResultFilter } from "./values/ResultFilter.value.ts"

/**
 * An item count as it appears in the history and the take-back confirmation.
 *
 * @category formatting
 */
export const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`

const takeBackFromSnapshot = (input: {
  readonly view: ImportView
  readonly state: ImportState.Open | ImportState.Imported | ImportState.TakenBack
}) => {
  const { view, state } = input
  const press = O.exists(view.press, ({ seen }) => seen === state.changes) ? "Ready" : "Refresh"
  // The import is taken back already, by another screen or an earlier press: a press of this one then answers with
  // what that take-back stored.
  if (state.standing === 0 && state.tookBackAt > 0) return press
  const confirm = A.last(view.takeBack.confirms)
  if (!O.exists(confirm, (id) => O.contains(state.confirmedPlan, id))) return "Refresh"
  return state.writtenAt === state.confirmedAt ? press : "Writing"
}

/**
 * Whether the Result has a current press for a finished confirm. The last confirm in force and the
 * model's plan share the confirm command id. Check both that id and the change named by the press:
 * a snapshot of the previous confirm can still say its writes finished.
 *
 * @category getters
 */
export const takeBackAvailability = (input: {
  readonly view: ImportView
  readonly status: AsyncResult.AsyncResult<Snapshot<ImportState.State>, unknown>
}) => {
  const { view, status } = input
  // Each snapshot from a live stream arrives while the atom is waiting for another. The snapshot's
  // own confirm and write markers decide whether this import has finished writing.
  return AsyncResult.match(status, {
    onInitial: () => "Checking" as const,
    onFailure: (failure) => (failure.waiting ? "Checking" : "Unavailable"),
    onSuccess: (success) => {
      const state = O.filter(O.fromNullOr(success.value.state), ImportState.isAnyOf(["Open", "Imported", "TakenBack"]))
      if (O.isNone(state)) return "Unavailable"
      return takeBackFromSnapshot({ view, state: state.value })
    }
  })
}

/** A confirm's line of the history: what it created and replaced, by whom and when. */
const importedLineSentence = (said: {
  readonly created: number
  readonly updated: number
  readonly by: string
  readonly at: DateTime.Utc
  readonly now: DateTime.Utc
}): string =>
  `Imported ${items(said.created)}${said.updated === 0 ? "" : `, updated ${said.updated}`}, ${said.by}, ${whenShort(said.at, said.now)}`

/** A take-back's line of the history: what it removed, put back and kept, who and when. */
const tookBackLineSentence = (said: {
  readonly removed: number
  readonly restored: number
  readonly kept: number
  readonly by: string
  readonly at: DateTime.Utc
  readonly now: DateTime.Utc
}): string =>
  `Took back ${items(said.removed)}${said.restored === 0 ? "" : `, restored ${said.restored}`}${said.kept === 0 ? "" : `, kept ${said.kept}`}, ${said.by}, ${whenShort(said.at, said.now)}`

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>

/**
 * One entry of an import's history as the member's client reads it: a confirm's or a take-back's line, or the press
 * the model keeps before one.
 *
 * @category models
 */
export type HistoryEntry = Effect.Success<ReturnType<MemberClient["ImportHistory"]["list"]>>["entries"][number]["event"]

/**
 * One line of an import's history as the Result step lists it: its words, and a key that tells it from the others.
 *
 * @category models
 */
export type HistoryLine = { readonly key: string; readonly text: string }

/**
 * One line of the import's history from the model's stream; none for a press. The name is the one carried on the
 * entry, and the numbers are the entry's: nothing is looked up or counted here.
 */
const historyLine = (now: DateTime.Utc): ((entry: HistoryEntry) => O.Option<HistoryLine>) =>
  Match.type<HistoryEntry>().pipe(
    Match.withReturnType<O.Option<HistoryLine>>(),
    Match.tagsExhaustive({
      ImportHistoryConfirmPressed: () => O.none(),
      ImportHistoryConfirmed: (line) =>
        O.some({
          key: `confirm:${line.plan}`,
          text: importedLineSentence({
            created: line.created,
            updated: line.updated,
            by: line.byName,
            at: line.at,
            now
          })
        }),
      ImportHistoryTakeBackPressed: () => O.none(),
      ImportHistoryTakenBack: (line) =>
        O.some({
          key: `take-back:${line.change}`,
          text: tookBackLineSentence({
            removed: line.removed,
            restored: line.restored,
            kept: line.kept,
            by: line.byName,
            at: line.at,
            now
          })
        })
    })
  )

/**
 * The lines of an import's history, oldest first, from the entries its stream holds
 *
 * **Details**
 *
 * Each line has the words the history has always had. The name is the one carried on the entry, and the numbers are
 * the entry's: nothing is looked up or counted here. A press the model keeps before a line gives none.
 *
 * @category formatting
 */
export const historyLines = (input: {
  readonly entries: ReadonlyArray<HistoryEntry>
  readonly now: DateTime.Utc
}): ReadonlyArray<HistoryLine> => A.filterMap(input.entries, Filter.fromPredicateOption(historyLine(input.now)))

/**
 * Whether the history is drawn: an import confirmed once and nothing more says it in its header already.
 *
 * @category predicates
 */
export const historyShown = (lines: ReadonlyArray<HistoryLine>): boolean => lines.length >= 2

/**
 * Whether a take-back of the import was pressed and its numbers are not stored yet.
 *
 * **Details**
 *
 * The import stands taken back while the last line of its history is something else. An earlier take-back, from before
 * a reopen, says nothing of the one that is running.
 *
 * @category predicates
 */
export const beingTakenBack = (view: ImportView): boolean =>
  ImportStatus.is.TakenBack(view.status) && O.exists(A.last(view.history), P.not(ImportEvent.guards.TakenBack))

/**
 * Whether the import stands taken back with its numbers stored: what the title "Took back" says.
 *
 * @category predicates
 */
export const tookBack = (view: ImportView): boolean => ImportStatus.is.TakenBack(view.status) && !beingTakenBack(view)

/**
 * The view's own result, where its counts and not the model's stand under the title that `view` gives: the two tell
 * of different sides of a take-back. None where the model's counts may stand.
 *
 * **Details**
 *
 * The title comes from the import's view and the counts from the model, two reads that end moments apart. A take-back
 * that ends between them would show "Took back" over the counts of before it, or "Imported" over the counts of after
 * it. The view holds its own counts, read with its title.
 *
 * @category getters
 */
export const resultUnderTitle = (input: {
  readonly view: ImportView
  readonly counted: ImportResult
}): O.Option<ImportResult> => O.filter(input.view.result, () => tookBack(input.view) !== input.counted.takenBack > 0)

/**
 * What the step says of an import that is being taken back, in its header line and its toast.
 *
 * @category formatting
 */
export const beingTakenBackSentence = (view: ImportView): string =>
  `${view.fileName} is being taken back. The numbers show here when that is done.`

/**
 * The step's title: what was done with the file last, or that it is being taken back.
 *
 * @category formatting
 */
export const resultTitle = (view: ImportView): string => {
  if (beingTakenBack(view)) return `Taking back ${view.fileName}`
  return ImportStatus.is.TakenBack(view.status) ? `Took back ${view.fileName}` : `Imported ${view.fileName}`
}

/**
 * The view a finished press of Take back puts the step on. While the take-back is running it is none: the step then
 * opens on a view of its own, and moves to Taken back once the numbers are there.
 *
 * @category getters
 */
export const filterAfterTakeBack = (done: ImportView): O.Option<ResultFilter> =>
  beingTakenBack(done) ? O.none() : O.some(ResultFilter.Enum.TakenBack)

/**
 * The view the result opens on until the person picks one: what was taken back, once that is done, else what was left
 * out, else all.
 *
 * @category getters
 */
export const filterOf = (input: {
  readonly view: ImportView
  readonly result: ImportResult
  readonly chosen: O.Option<ResultFilter>
}): ResultFilter =>
  O.match(input.chosen, {
    onSome: (chosen) => chosen,
    onNone: () =>
      tookBack(input.view)
        ? ResultFilter.Enum.TakenBack
        : input.result.notImported > 0
          ? ResultFilter.Enum.NotImported
          : ResultFilter.Enum.All
  })

/**
 * The rows that belong to the chosen view, in their import order.
 *
 * @category getters
 */
export const shownRows = (input: { readonly result: ImportResult; readonly filter: ResultFilter }) =>
  A.filter(input.result.rows, (row) => ResultFilter.is.All(input.filter) || row.outcome === input.filter)

/**
 * Whether the reader is offered Take back: the import is not taken back and its stored preview still affects items.
 *
 * @category predicates
 */
export const takeBackOffered = (input: { readonly view: ImportView; readonly canImport: boolean }): boolean => {
  const { removable, restorable, confirms } = input.view.takeBack
  if (!input.canImport || ImportStatus.is.TakenBack(input.view.status)) return false
  return A.isReadonlyArrayNonEmpty(confirms) && (removable > 0 || restorable > 0)
}

/**
 * Whether an import is confirmed and no result of it is stored yet: its confirm is still being written.
 *
 * @category predicates
 */
export const unwritten = (view: ImportView): boolean => ImportStatus.is.Imported(view.status) && O.isNone(view.result)

// How long the items may take to be written before the step says that the wait is a problem on our side.
// decision: 2026-12-26-an-import-unfinished-for-an-hour-says-it-is-our-problem
const writingLongAfter = { hours: 1 } as const

/**
 * Whether the items of a confirm are being written for an hour or more.
 *
 * @category predicates
 */
export const writingTakesLong = (input: { readonly confirmedAt: DateTime.Utc; readonly now: DateTime.Utc }): boolean =>
  DateTime.isGreaterThanOrEqualTo(input.now, DateTime.add(input.confirmedAt, writingLongAfter))

/**
 * Whether every item the import created or replaced has been changed since, so it can no longer be taken back.
 *
 * @category predicates
 */
export const noLongerTakenBack = (view: ImportView): boolean => {
  const { removable, restorable, changedCount, confirms } = view.takeBack
  if (ImportStatus.is.TakenBack(view.status) || !A.isReadonlyArrayNonEmpty(confirms)) return false
  return removable === 0 && restorable === 0 && changedCount > 0
}

/**
 * The views a person can pick, each with its words and count. Taken back and Updated show only when they hold rows or
 * are the one shown.
 *
 * @category getters
 */
export const resultViews = (input: {
  readonly result: ImportResult
  readonly filter: ResultFilter
}): ReadonlyArray<readonly [ResultFilter, string, number]> => {
  const { result, filter } = input
  const takenBack = result.takenBack > 0 || filter === "TakenBack"
  // Rows that replaced a stored item, as the person chose in the review: shown only when there are any.
  const updated = result.updated > 0 || filter === "Updated"
  return [
    ...(takenBack ? [["TakenBack", importWords.TakenBack, result.takenBack] as const] : []),
    ["NotImported", importWords.NotImported, result.notImported],
    ["Created", importWords.Created, result.created],
    ...(updated ? [["Updated", importWords.Updated, result.updated] as const] : []),
    ["Already", importWords.Already, result.already],
    ["All", importWords.all, result.rows.length]
  ]
}

/**
 * What a take-back does now: removes the items the import created and puts back the ones it replaced.
 *
 * @category formatting
 */
export const undoesSentence = (view: ImportView): string => {
  const { removable, restorable } = view.takeBack
  return A.join(
    [
      ...(removable === 0 ? [] : [`removes the ${items(removable)} that ${view.fileName} created`]),
      ...(restorable === 0 ? [] : [`puts back the ${items(restorable)} it replaced as ${theyWere(restorable)} before`])
    ],
    " and "
  )
}

/**
 * The muted lines under the header: what a take-back would put back, then each column of the file no field read.
 *
 * @category formatting
 */
export const omittedSentence = (input: { readonly view: ImportView; readonly result: ImportResult }): string => {
  const replaced = input.result.updated
  const putsBack =
    replaced > 0 && !ImportStatus.is.TakenBack(input.view.status)
      ? [
          `A take-back puts back the ${items(replaced)} this import replaced as ${theyWere(replaced)} before, unless changed since.`
        ]
      : []
  return A.join([...putsBack, ...A.map(input.view.unusedColumns, notImportedColumn)], " · ")
}

const importedLine = (result: ImportResult) => {
  const { cells, rows } = result.fixed
  const fixed = cells === 0 ? "" : ` · ${cells} values fixed for you in ${rowCount(rows)}`
  return `${result.importedBy} · ${when(result.importedAt)}${fixed}`
}

/**
 * The grey line under the title: who took the import back, when and what it did, or that it is being taken back, else
 * who imported it and when.
 *
 * @category formatting
 */
export const headerLineSentence = (input: { readonly view: ImportView; readonly result: ImportResult }): string =>
  beingTakenBack(input.view)
    ? beingTakenBackSentence(input.view)
    : A.findLast(input.view.history, ImportEvent.guards.TakenBack).pipe(
        O.filter(() => ImportStatus.is.TakenBack(input.view.status)),
        O.match({
          onSome: (event) =>
            `${event.by} · ${when(event.at)} · removed ${items(event.removed)}${event.restored > 0 ? ` · restored ${event.restored}` : ""}`,
          onNone: () => importedLine(input.result)
        })
      )

/**
 * What the Result step says of a take-back that finished more than a minute after it was pressed
 *
 * **When to use**
 *
 * Above the Result step's other notices, while the import stands taken back.
 *
 * **Details**
 *
 * The import's last take-back, when it was finished late (`finishedLate`), in one sentence with the counts the
 * history reads ("The take-back of items_messy.csv took longer than usual and has now finished: removed 155 items.");
 * none for a take-back finished in time, none while a later one is running, and none once the import is open again.
 *
 * @category formatting
 */
export const finishedLateSentence = (view: ImportView): O.Option<string> =>
  A.findLast(view.history, ImportEvent.guards.TakenBack).pipe(
    O.filter((event) => event.finishedLate && tookBack(view)),
    O.map(
      (event) =>
        `The take-back of ${view.fileName} took longer than usual and has now finished: removed ${items(event.removed)}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}.`
    )
  )

/**
 * The import's last confirm, when the server finished it late (`finishedLate`), in one sentence with the counts it
 * stored: the press answered nothing, so this is where the person learns the import went in. None for a confirm
 * finished in time, and none once the import is taken back or open again.
 *
 * @category formatting
 */
export const importFinishedLateSentence = (view: ImportView): O.Option<string> =>
  A.findLast(view.history, ImportEvent.guards.Confirmed).pipe(
    O.filter((event) => event.finishedLate && ImportStatus.is.Imported(view.status)),
    O.map(
      (event) =>
        `The import of ${view.fileName} took longer than usual and has now finished: created ${items(event.created)}${event.updated === 0 ? "" : `, replaced ${event.updated}`}.`
    )
  )

/**
 * The toast after a take-back: the whole take-back's numbers, over every confirm it undid, or that it is running. None
 * where another press had already taken the import back: the page shows it taken back, by whom and when.
 *
 * @category formatting
 */
// decision: 2026-12-26-a-second-take-back-says-nothing-on-the-result-step
export const tookBackSentence = (done: ImportView): O.Option<string> => {
  if (done.alreadyTakenBack) return O.none()
  return A.last(done.history).pipe(
    O.filter(ImportEvent.guards.TakenBack),
    O.match({
      onSome: (event) =>
        `Took back ${items(event.removed)} from ${done.fileName}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}`,
      onNone: () =>
        beingTakenBack(done) ? beingTakenBackSentence(done) : `${done.fileName} has nothing left to take back`
    }),
    O.some
  )
}
