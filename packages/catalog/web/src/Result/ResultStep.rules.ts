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
import { notTakenBackYetSentence, rowCount, theyWere } from "./ResultWords.rules.ts"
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
  // The model can accept the take-back before D1 finishes. A fresh Result that still has batches
  // in force can retry the D1 write through the existing handler's NotImported branch.
  if (state.standing === 0 && state.tookBackAt > 0) return press
  const confirm = A.last(view.takeBack.confirms)
  if (!O.exists(confirm, (id) => O.contains(state.confirmedPlan, id))) return "Refresh"
  return state.writtenAt === state.confirmedAt ? press : "Writing"
}

/**
 * Whether the Result has a current press for a finished confirm. The last standing D1 batch and
 * model plan share the confirm command id. Check both that id and the change named by the press:
 * a snapshot of the previous confirm can still say its writes finished.
 *
 * @category getters
 */
export const takeBackAvailability = (input: {
  readonly view: ImportView
  readonly status: AsyncResult.AsyncResult<Snapshot<ImportState.State>, unknown>
}) => {
  const { view, status } = input
  // Imports staged before the model use the existing D1 take-back path.
  if (view.legacyReview) return "Ready"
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

/**
 * One line of the import's history, from what its confirms and take-backs stored.
 *
 * @category formatting
 */
export const eventLine = (now: DateTime.Utc): ((event: ImportEvent) => string) =>
  ImportEvent.match({
    Confirmed: (event) =>
      importedLineSentence({ created: event.created, updated: event.updated, by: event.by, at: event.at, now }),
    TakenBack: (event) =>
      tookBackLineSentence({
        removed: event.removed,
        restored: event.restored,
        kept: event.kept,
        by: event.by,
        at: event.at,
        now
      })
  })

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
 * One line of the import's history from the model's stream, with the same words as `eventLine`; none for a press. The
 * name is the one carried on the entry, and the numbers are the entry's: nothing is looked up or counted here.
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
 * The view the result opens on until the person picks one: what was taken back, else what was left out, else all.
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
      ImportStatus.is.TakenBack(input.view.status)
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
 * Whether an import is confirmed and today's tables hold no result of it yet: its confirm is still being written.
 *
 * @category predicates
 */
export const unwritten = (view: ImportView): boolean => ImportStatus.is.Imported(view.status) && O.isNone(view.result)

/** How long an import whose items are in may stay unfinished before the step says why it cannot be taken back. */
const unfinishedSaidAfter = { hours: 1 } as const

/**
 * Why an import whose items are in still cannot be taken back, more than an hour after it was confirmed: our own write
 * of it keeps failing. None within the hour, while the server tries again each minute, and none once it is written.
 *
 * @category formatting
 */
// decision: 2026-12-25-an-import-unfinished-for-an-hour-says-it-cannot-be-taken-back-yet
export const unfinishedSentence = (input: {
  readonly view: ImportView
  readonly result: ImportResult
  readonly now: DateTime.Utc
}): O.Option<string> => {
  const { view, result, now } = input
  const longAgo = DateTime.isGreaterThan(now, DateTime.add(result.importedAt, unfinishedSaidAfter))
  return unwritten(view) && longAgo ? O.some(notTakenBackYetSentence(view.fileName)) : O.none()
}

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
 * The grey line under the title: who took the import back, when and what it did, else who imported it and when.
 *
 * @category formatting
 */
export const headerLineSentence = (input: { readonly view: ImportView; readonly result: ImportResult }): string =>
  A.findLast(input.view.history, ImportEvent.guards.TakenBack).pipe(
    O.filter(() => ImportStatus.is.TakenBack(input.view.status)),
    O.match({
      onSome: (event) =>
        `${event.by} · ${when(event.at)} · removed ${items(event.removed)}${event.restored > 0 ? ` · restored ${event.restored}` : ""}`,
      onNone: () => importedLine(input.result)
    })
  )

/**
 * What the Result step says of a take-back whose request was cut off and that the server finished later
 *
 * **When to use**
 *
 * Above the Result step's other notices, while the import stands taken back.
 *
 * **Details**
 *
 * The import's last take-back, when it was finished late (`finishedLate`), in one sentence with the counts the
 * history reads ("The take-back of items_messy.csv was interrupted and has now finished: removed 155 items."); none for a
 * take-back its own press finished, and none once the import is open again.
 *
 * @category formatting
 */
export const finishedLateSentence = (view: ImportView): O.Option<string> =>
  A.findLast(view.history, ImportEvent.guards.TakenBack).pipe(
    O.filter((event) => event.finishedLate && ImportStatus.is.TakenBack(view.status)),
    O.map(
      (event) =>
        `The take-back of ${view.fileName} was interrupted and has now finished: removed ${items(event.removed)}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}.`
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
 * The toast after a take-back: the whole take-back's numbers, over every confirm it undid.
 *
 * @category formatting
 */
export const tookBackSentence = (done: ImportView): string =>
  A.last(done.history).pipe(
    O.filter(ImportEvent.guards.TakenBack),
    O.match({
      onSome: (event) =>
        `Took back ${items(event.removed)} from ${done.fileName}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}`,
      onNone: () => `${done.fileName} has nothing left to take back`
    })
  )
