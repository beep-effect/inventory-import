/**
 * How the table assistant reads and writes a table's view, the suggestions it offers for a table's columns, and who
 * answered a request as the conversation keeps it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { ColumnType } from "@inventory/catalog-contract/Assistant/values/ColumnType.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { Sort } from "./values/Sort.value.ts"
import { ViewFilter } from "./values/ViewFilter.value.ts"
import { ViewState } from "./values/ViewState.value.ts"

/** Two column visibilities that show and hide the same columns, whatever order they were written in. */
const sameVisibility = S.toEquivalence(ViewState.fields.visibility)
/** Two sort orders that sort by the same columns the same way. */
const sameSorting = S.toEquivalence(ViewState.fields.sorting)
/** Two filter lists that filter the same columns the same way. */
const sameFilters = S.toEquivalence(ViewState.fields.filters)

/**
 * Who answered and the line under it, as the conversation keeps them: who answered as its case, with the reason no
 * model answered, or with what the model said it could not do.
 *
 * @category getters
 */
export const whoAnswered = (answer: {
  readonly answeredBy: AnsweredBy
  readonly note: O.Option<string>
}): { readonly answeredBy: O.Option<AnsweredBy>; readonly note: O.Option<string> } => ({
  answeredBy: O.some(answer.answeredBy),
  note: AnsweredBy.match(answer.answeredBy, {
    Rules: (by) => O.some(by.reason),
    Model: () => answer.note
  })
})

/**
 * The parts of a TanStack table the assistant reads and writes: the table's own state, never a copy of it.
 *
 * @category models
 */
export type AssistedTable = {
  readonly atoms: {
    readonly sorting: { get(): ReadonlyArray<{ readonly id: string; readonly desc: boolean }> }
    readonly columnFilters: { get(): ReadonlyArray<unknown> }
    readonly columnVisibility: { get(): Readonly<Record<string, boolean>> }
    readonly globalFilter?: { get(): unknown }
  }
  setSorting(next: ReadonlyArray<{ readonly id: string; readonly desc: boolean }>): void
  setColumnFilters(next: ReadonlyArray<ViewFilter>): void
  setColumnVisibility(next: Record<string, boolean>): void
  setGlobalFilter(next: string): void
}

type TableView = {
  read(): ViewState
  readonly write: {
    (next: ViewState): (before: ViewState) => void
    (before: ViewState, next: ViewState): void
  }
}

/**
 * Reads and writes the parts of a table's view the assistant may change.
 *
 * @category converting
 */
export const tableView: {
  /**
   * Data-last. Ignoring search changes on a table without search.
   *
   * **Example** (Ignoring search changes on a table without search)
   *
   * ```ts
   * import { tableView } from "@inventory/catalog-web/Assistant/TableView.rules"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   *
   * let search = "bolt"
   * const table = {
   *   atoms: {
   *     sorting: { get: () => [] }, columnFilters: { get: () => [] },
   *     columnVisibility: { get: () => ({}) }, globalFilter: { get: () => search }
   *   },
   *   setSorting: () => {}, setColumnFilters: () => {}, setColumnVisibility: () => {},
   *   setGlobalFilter: (next: string) => { search = next }
   * }
   *
   * const adapter = tableView(false)(table)
   * const before = adapter.read()
   * adapter.write(before, ViewState.make({ ...before, search: "nut" }))
   * search // => "bolt"
   * ```
   */
  (searchable: boolean): (table: AssistedTable) => TableView
  /**
   * Data-first. Applying a search to a searchable table.
   *
   * **Example** (Applying a search to a searchable table)
   *
   * ```ts
   * import { tableView } from "@inventory/catalog-web/Assistant/TableView.rules"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   *
   * let search = "bolt"
   * const table = {
   *   atoms: {
   *     sorting: { get: () => [] }, columnFilters: { get: () => [] },
   *     columnVisibility: { get: () => ({}) }, globalFilter: { get: () => search }
   *   },
   *   setSorting: () => {}, setColumnFilters: () => {}, setColumnVisibility: () => {},
   *   setGlobalFilter: (next: string) => { search = next }
   * }
   *
   * const adapter = tableView(table, true)
   * const before = adapter.read()
   * adapter.write(before, ViewState.make({ ...before, search: "nut" }))
   * search // => "nut"
   * ```
   */
  (table: AssistedTable, searchable: boolean): TableView
} = dual(2, (table: AssistedTable, searchable: boolean): TableView => ({
  read: (): ViewState => {
    const search = table.atoms.globalFilter?.get()
    const filters = A.filter(table.atoms.columnFilters.get(), (filter): filter is ViewFilter =>
      S.is(ViewFilter)(filter)
    )
    return ViewState.make({
      sorting: A.map(table.atoms.sorting.get(), (sort) => Sort.make(sort)),
      filters,
      visibility: table.atoms.columnVisibility.get(),
      search: P.isString(search) ? search : ""
    })
  },
  write: dual(2, (before: ViewState, next: ViewState): void => {
    if (!sameSorting(before.sorting, next.sorting)) table.setSorting([...next.sorting])
    if (!sameFilters(before.filters, next.filters)) {
      table.setColumnFilters(A.map(next.filters, (filter) => Struct.assign(filter, {})))
    }
    if (!sameVisibility(before.visibility, next.visibility)) {
      table.setColumnVisibility({ ...next.visibility })
    }
    if (searchable && before.search !== next.search) table.setGlobalFilter(next.search)
  })
}))

/**
 * The requests offered under the prompt: one sort, one filter and one hidden column the table allows, and "Clear".
 *
 * @category getters
 */
export const suggestionsFor = (columns: ColumnCatalog): ReadonlyArray<string> => [
  ...O.match(
    A.findFirst(columns, (column) => column.sortable && ColumnType.is.Text(column.type)),
    { onNone: A.empty, onSome: (column) => [`Sort by ${column.label}`] }
  ),
  ...O.match(
    A.findFirst(columns, (column) => ColumnType.is.Select(column.type) && A.isReadonlyArrayNonEmpty(column.values)),
    { onNone: A.empty, onSome: (column) => [`Only ${column.values[0]}`] }
  ),
  ...O.match(
    A.findFirst(columns, (column) => column.hideable && ColumnType.is.Text(column.type)),
    { onNone: A.empty, onSome: (column) => [`Hide ${column.label}`] }
  ),
  "Clear"
]
