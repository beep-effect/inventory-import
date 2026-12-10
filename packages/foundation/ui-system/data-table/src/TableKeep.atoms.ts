/**
 * A table's query and view as atoms that keep them where its `TableKeep` says: in the page's address, read back on a
 * reload (today's `urlState`), or in atoms of their own. The address is read through `location` and written through
 * the app's `navigate`, replacing only the table's own keys, so another table's keys and the page's stay.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { AddressEntry } from "@beep/table-schema/TableAddress"
import { TableKeep } from "@beep/table-schema/TableAddress"
import { TableQuery } from "@beep/table-schema/TableQuery"
import type { TableView } from "@beep/table-schema/TableView"

import { location } from "@inventory/ui/Route.atoms"
import { addressNow, navigate } from "@inventory/ui/Route.browser"

import type { AddressRead, ColumnCalculations, ColumnFormats, QueryAddressOptions } from "./TableAddress.rules.ts"
import {
  ownsQueryKey,
  ownsViewKey,
  readQuery,
  readView,
  replaceOwned,
  writeQuery,
  writeView
} from "./TableAddress.rules.ts"

/**
 * A table's query kept where its keep says, and what the address held that could not be read.
 *
 * @category models
 */
export interface KeptQuery {
  readonly query: Atom.Writable<TableQuery>
  readonly refused: Atom.Atom<ReadonlyArray<string>>
}

/**
 * A table's view kept where its keep says, and what the address held that could not be read.
 *
 * @category models
 */
export interface KeptView {
  readonly view: Atom.Writable<TableView>
  readonly refused: Atom.Atom<ReadonlyArray<string>>
}

const entriesOf = (params: URLSearchParams): ReadonlyArray<AddressEntry> => A.fromIterable(params.entries())

// The address with the table's own keys replaced, kept in history's place (a filter is no step back).
const writeOwned: {
  (written: ReadonlyArray<AddressEntry>): (owns: (key: string) => boolean) => void
  (owns: (key: string) => boolean, written: ReadonlyArray<AddressEntry>): void
} = dual(2, (owns: (key: string) => boolean, written: ReadonlyArray<AddressEntry>): void => {
  const now = addressNow()
  const mark = Str.indexOf("?")(now)
  const path = O.match(mark, { onNone: () => now, onSome: (at) => Str.slice(0, at)(now) })
  const current = entriesOf(
    new URLSearchParams(O.match(mark, { onNone: () => "", onSome: (at) => Str.slice(at + 1)(now) }))
  )
  const text = new URLSearchParams(
    A.map(replaceOwned(current, owns, written), ([key, value]) => [key, value])
  ).toString()
  navigate(Str.isEmpty(text) ? path : `${path}?${text}`, { replace: true })
})

/**
 * Where a checked table keeps its query and view, as its definition says; a table its check refused keeps them in its
 * own atoms, kept while nothing reads them.
 *
 * **Example** (A refused table keeps its query and view beside the page)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
 * import { keepOf } from "@inventory/data-table/TableKeep.atoms"
 *
 * const registry = AtomRegistry.make()
 * registry.get(keepOf(Result.fail("refused")))._tag // => "Local"
 * ```
 *
 * @category constructors
 */
export const keepOf = <E>(
  table: Result.Result<{ readonly definition: { readonly keep: TableKeep } }, E>
): Atom.Writable<TableKeep> =>
  table.pipe(
    Result.match({
      onFailure: () => TableKeep.cases.Local.make({}),
      onSuccess: ({ definition }) => definition.keep
    }),
    Atom.make<TableKeep>,
    Atom.keepAlive
  )

/**
 * The atoms of one table's query: `query`, kept where `keep` says, and `refused`, what the address held that could
 * not be read (each with why), so the screen can say it.
 *
 * @category constructors
 */
export const keptQuery: {
  /**
   * Data-last: the table's columns first, for a pipe from the keep.
   *
   * **Example** (A table kept beside the page opens with no condition)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { TableKeep } from "@beep/table-schema/TableAddress"
   * import { keptQuery } from "@inventory/data-table/TableKeep.atoms"
   *
   * const registry = AtomRegistry.make()
   * const keep = Atom.make(TableKeep.cases.Local.make({}))
   * const kept = pipe(keep, keptQuery({ columns: [] }))
   * registry.get(kept.query).within.length // => 0
   * ```
   */
  (options: Omit<QueryAddressOptions, "prefix">): (keep: Atom.Atom<TableKeep>) => KeptQuery
  /**
   * Data-first: the keep and the table's columns.
   *
   * **Example** (A query kept beside the page holds what was set)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableKeep } from "@beep/table-schema/TableAddress"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setWithin } from "@inventory/data-table/QueryEdit.rules"
   * import { keptQuery } from "@inventory/data-table/TableKeep.atoms"
   *
   * const registry = AtomRegistry.make()
   * const kept = keptQuery(Atom.make(TableKeep.cases.Local.make({})), { columns: [] })
   * registry.set(kept.query, setWithin(TableQuery.empty, PropertyApiName.make("received"), O.some("Last7Days")))
   * registry.get(kept.query).within.length // => 1
   * ```
   */
  (keep: Atom.Atom<TableKeep>, options: Omit<QueryAddressOptions, "prefix">): KeptQuery
} = dual(2, (keep: Atom.Atom<TableKeep>, options: Omit<QueryAddressOptions, "prefix">): KeptQuery => {
  // Kept while nothing reads it: a table drawn again (its tab shown again) finds what was set on it.
  const local = Atom.keepAlive(Atom.make(TableQuery.empty))
  const read = Atom.make((get): AddressRead<TableQuery> =>
    TableKeep.match(get(keep), {
      Address: ({ prefix }) => readQuery(entriesOf(get(location).params), { prefix, columns: options.columns }),
      Local: () => ({ value: get(local), refused: [] })
    })
  )
  const query = Atom.writable(
    (get): TableQuery => get(read).value,
    (ctx, next: TableQuery) =>
      TableKeep.match(ctx.get(keep), {
        Address: ({ prefix }) => {
          const prefixed = { prefix, columns: options.columns }
          writeOwned(ownsQueryKey(prefixed), writeQuery(next, prefixed))
        },
        Local: () => ctx.set(local, next)
      })
  )
  return { query, refused: Atom.map(read, (found) => found.refused) }
})

/**
 * What a view's choices are read against: each column's format catalogue, its calculations in the totals row, and the
 * columns the rows may be grouped by.
 *
 * @category models
 */
export interface ViewChoices {
  readonly formats: ReadonlyArray<ColumnFormats>
  readonly totals: ReadonlyArray<ColumnCalculations>
  readonly groupable: ReadonlyArray<string>
}

/**
 * The atoms of one table's view over the view it opens with (`base`, read once): `view`, kept where `keep` says, and
 * `refused`, what the address held that could not be read. `choices` holds each column's format catalogue, by id, its
 * calculations and the columns that may be grouped, which an address's `format`, `total` and `group` are read against.
 *
 * @category constructors
 */
export const keptView: {
  /**
   * Data-last: the view it opens with and the choices first, for a pipe from the keep.
   *
   * **Example** (A table kept beside the page opens with its own view)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableKeep } from "@beep/table-schema/TableAddress"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { keptView } from "@inventory/data-table/TableKeep.atoms"
   *
   * const registry = AtomRegistry.make()
   * const base = Atom.make(TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("sku") })] }))
   * const keep = Atom.make(TableKeep.cases.Local.make({}))
   * const kept = pipe(keep, keptView(base, { formats: [], totals: [], groupable: [] }))
   * A.map(registry.get(kept.view).columns, (column) => column.property) // => ["sku"]
   * ```
   */
  (base: Atom.Atom<TableView>, choices: ViewChoices): (keep: Atom.Atom<TableKeep>) => KeptView
  /**
   * Data-first: the keep, the view it opens with and the choices.
   *
   * **Example** (A view kept beside the page holds what was set)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableKeep } from "@beep/table-schema/TableAddress"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { keptView } from "@inventory/data-table/TableKeep.atoms"
   * import { hideColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku })] })
   * const registry = AtomRegistry.make()
   * const kept = keptView(Atom.make(TableKeep.cases.Local.make({})), Atom.make(view), {
   *   formats: [],
   *   totals: [],
   *   groupable: []
   * })
   * registry.set(kept.view, pipe(view, hideColumn(sku)))
   * A.map(registry.get(kept.view).columns, (column) => column.hidden) // => [true]
   * ```
   */
  (keep: Atom.Atom<TableKeep>, base: Atom.Atom<TableView>, choices: ViewChoices): KeptView
} = dual(
  3,
  (keep: Atom.Atom<TableKeep>, base: Atom.Atom<TableView>, { formats, totals, groupable }: ViewChoices): KeptView => {
    // Kept while nothing reads it, as the query's own atom is.
    const local = Atom.keepAlive(
      Atom.writable(
        (get): TableView => get.once(base),
        (ctx, next: TableView) => ctx.setSelf(next)
      )
    )
    const read = Atom.make((get): AddressRead<TableView> =>
      TableKeep.match(get(keep), {
        Address: ({ prefix }) =>
          readView(entriesOf(get(location).params), { prefix, base: get.once(base), formats, totals, groupable }),
        Local: () => ({ value: get(local), refused: [] })
      })
    )
    const view = Atom.writable(
      (get): TableView => get(read).value,
      (ctx, next: TableView) =>
        TableKeep.match(ctx.get(keep), {
          Address: ({ prefix }) =>
            writeOwned(
              ownsViewKey(prefix),
              writeView(next, { prefix, base: ctx.get(base), formats, totals, groupable })
            ),
          Local: () => ctx.set(local, next)
        })
    )
    return { view, refused: Atom.map(read, (found) => found.refused) }
  }
)
