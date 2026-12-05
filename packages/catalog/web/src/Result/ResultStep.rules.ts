/**
 * The rows, counts and history a person reads on the Result step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { Snapshot } from "@inventory/client/Model.runtime"
import { whenShort } from "@inventory/ui/Dates.rules"

import { ResultFilter } from "./values/ResultFilter.value.ts"

/**
 * An item count as it appears in the history and the take-back confirmation.
 *
 * @category getters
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
  if (AsyncResult.isInitial(status)) return "Checking"
  if (AsyncResult.isFailure(status)) return status.waiting ? "Checking" : "Unavailable"
  const state = O.filter(O.fromNullOr(status.value.state), ImportState.isAnyOf(["Open", "Imported", "TakenBack"]))
  if (O.isNone(state)) return "Unavailable"
  return takeBackFromSnapshot({ view, state: state.value })
}

/**
 * One line of the import's history, from what its confirms and take-backs stored.
 *
 * @category formatting
 */
export const eventLine = (now: DateTime.Utc): ((event: ImportEvent) => string) =>
  ImportEvent.match({
    Confirmed: (event) =>
      `Imported ${items(event.created)}${event.updated === 0 ? "" : `, updated ${event.updated}`}, ${event.by}, ${whenShort(event.at, now)}`,
    TakenBack: (event) =>
      `Took back ${items(event.removed)}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}, ${event.by}, ${whenShort(event.at, now)}`
  })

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
