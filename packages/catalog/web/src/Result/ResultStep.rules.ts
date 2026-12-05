/**
 * The rows, counts and history a person reads on the Result step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { whenShort } from "@inventory/ui/Dates.rules"

import { ResultFilter } from "./values/ResultFilter.value.ts"

/**
 * An item count as it appears in the history and the take-back confirmation.
 *
 * @category getters
 */
export const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`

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
