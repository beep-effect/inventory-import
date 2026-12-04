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
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { location } from "@inventory/ui/Route.atoms"
import { addressNow, navigate } from "@inventory/ui/Route.browser"

import type { AddressEntry } from "./TableAddress.ts"
import type { AddressRead, QueryAddressOptions } from "./TableAddress.rules.ts"
import { ownsQueryKey, ownsViewKey, readQuery, readView, replaceOwned, writeQuery, writeView } from "./TableAddress.rules.ts"
import type { TableKeep } from "./TableAddress.ts"
import { TableQuery } from "./TableQuery.ts"
import type { TableView } from "./TableView.ts"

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
const writeOwned = (owns: (key: string) => boolean, written: ReadonlyArray<AddressEntry>): void => {
  const now = addressNow()
  const mark = Str.indexOf("?")(now)
  const path = O.match(mark, { onNone: () => now, onSome: (at) => Str.slice(0, at)(now) })
  const current = entriesOf(new URLSearchParams(O.match(mark, { onNone: () => "", onSome: (at) => Str.slice(at + 1)(now) })))
  const text = new URLSearchParams(A.map(replaceOwned(current, owns, written), ([key, value]) => [key, value])).toString()
  navigate(text === "" ? path : `${path}?${text}`, { replace: true })
}

/**
 * The atoms of one table's query: `query`, kept where `keep` says, and `refused`, what the address held that could
 * not be read (each with why), so the screen can say it.
 *
 * @category constructors
 */
export const keptQuery: {
  (options: Omit<QueryAddressOptions, "prefix">): (keep: Atom.Atom<TableKeep>) => KeptQuery
  (keep: Atom.Atom<TableKeep>, options: Omit<QueryAddressOptions, "prefix">): KeptQuery
} = dual(2, (keep: Atom.Atom<TableKeep>, options: Omit<QueryAddressOptions, "prefix">): KeptQuery => {
  const local = Atom.make(TableQuery.empty)
  const read = Atom.make((get): AddressRead<TableQuery> => {
    const where = get(keep)
    return where._tag === "Address"
      ? readQuery(entriesOf(get(location).params), { prefix: where.prefix, columns: options.columns })
      : { value: get(local), refused: [] }
  })
  const query = Atom.writable(
    (get): TableQuery => get(read).value,
    (ctx, next: TableQuery) => {
      const where = ctx.get(keep)
      if (where._tag === "Address") {
        const prefixed = { prefix: where.prefix, columns: options.columns }
        writeOwned(ownsQueryKey(prefixed), writeQuery(next, prefixed))
      } else ctx.set(local, next)
    }
  )
  return { query, refused: Atom.map(read, (found) => found.refused) }
})

/**
 * The atoms of one table's view over the view it opens with (`base`, read once): `view`, kept where `keep` says, and
 * `refused`, what the address held that could not be read.
 *
 * @category constructors
 */
export const keptView: {
  (base: Atom.Atom<TableView>): (keep: Atom.Atom<TableKeep>) => KeptView
  (keep: Atom.Atom<TableKeep>, base: Atom.Atom<TableView>): KeptView
} = dual(2, (keep: Atom.Atom<TableKeep>, base: Atom.Atom<TableView>): KeptView => {
  const local = Atom.writable(
    (get): TableView => get.once(base),
    (ctx, next: TableView) => ctx.setSelf(next)
  )
  const read = Atom.make((get): AddressRead<TableView> => {
    const where = get(keep)
    return where._tag === "Address"
      ? readView(entriesOf(get(location).params), { prefix: where.prefix, base: get.once(base) })
      : { value: get(local), refused: [] }
  })
  const view = Atom.writable(
    (get): TableView => get(read).value,
    (ctx, next: TableView) => {
      const where = ctx.get(keep)
      if (where._tag === "Address")
        writeOwned(ownsViewKey(where.prefix), writeView(next, { prefix: where.prefix, base: ctx.get(base) }))
      else ctx.set(local, next)
    }
  )
  return { view, refused: Atom.map(read, (found) => found.refused) }
})
