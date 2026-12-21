/**
 * The Items page's read: the question the address asks the server, and the page of items it answers, one atom that the
 * page draws and that an item's edit (`ItemEditor`) shows its save through before the server answers. The
 * table assistant's one request is the assistant's own (`askAssistant`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { parameter } from "@beep/browser/Dom"

import { itemPageSizes } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { shown, untilCaughtUp } from "@inventory/client/Optimistic.atoms"
import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { filterTooLongSentence, searchTooLongSentence } from "./ItemsAsked.rules.ts"
import { itemsTable, searchedTable } from "./ItemsTable.data.ts"

/**
 * The question the address asks the server: the page, its size, the order, the filters and the search, read the way
 * the table writes them. Away from the Items page it keeps the last one, so a read kept while the person is elsewhere
 * is not asked again at every step of another page.
 *
 * @category constants
 */
export const itemsQuestion = Atom.readable((get) => {
  const { path, params } = get(location)
  const held = get.self<ItemsQuestion>()
  if (path !== "/items" && O.isSome(held)) return held.value
  const searching = O.exists(parameter(itemsTable.urlKeys.search)(params), (search) => /\S/.test(search))
  const config = searching ? searchedTable : itemsTable
  return { searching, config, query: config.parse(params.toString()) }
})
type ItemsQuestion = {
  readonly searching: boolean
  readonly config: typeof itemsTable
  readonly query: ReturnType<typeof itemsTable.parse>
}

/**
 * An address somebody typed or kept from before: a page size that is not offered goes back to the usual one, and a
 * page past the last goes to the last, instead of "Page 999 of 8" over an empty table. Said in the address, so the
 * table and the question agree; done where the answer is read, never after a render.
 */
const correctAddress: {
  (pageCount: O.Option<number>): (asked: ItemsQuestion["query"]) => void
  (asked: ItemsQuestion["query"], pageCount: O.Option<number>): void
} = dual(2, (asked: ItemsQuestion["query"], pageCount: O.Option<number>): void => {
  if (window.location.pathname !== "/items") return
  const next = new URLSearchParams(window.location.search)
  const before = next.toString()
  if (!A.some(itemPageSizes, (size) => size === asked.perPage)) next.delete("perPage")
  pageCount.pipe(
    O.filter((pageCount) => asked.page > Math.max(1, pageCount)),
    O.map((pageCount) => {
      if (pageCount <= 1) next.delete("page")
      else next.set("page", `${pageCount}`)
    })
  )
  const after = next.toString()
  if (after !== before)
    navigate(`${window.location.pathname}${Str.isEmpty(after) ? "" : `?${after}`}`, { replace: true })
})

/**
 * The page of items the address asks for. One read whose question comes from the address: when the question changes
 * the rows on screen stay, marked waiting, while the next page or the next filter is fetched, so nothing blinks or
 * jumps. Shown through an item's edit (`ItemEditor`).
 *
 * @category constants
 */
export const itemsPage = shown(
  catalogModel.queried(
    (client, get, atLeast) => {
      const asked = get(itemsQuestion).query
      // A search or a filter longer than the server takes is never asked: the page says the limit instead.
      if (
        searchTooLongSentence(asked.globalFilter).pipe(
          O.orElse(() => filterTooLongSentence(asked.filters)),
          O.isSome
        )
      )
        return Effect.never
      return Effect.sync(() => correctAddress(asked, O.none())).pipe(
        Effect.andThen(
          Effect.gen(function* () {
            const sorting = yield* Effect.forEach(asked.sorting, (entry) => ItemSort.makeEffect(entry), {
              concurrency: 1
            })
            const filters = yield* Effect.forEach(asked.filters, (entry) => ItemFilter.makeEffect(entry), {
              concurrency: 1
            })
            return yield* ItemQuery.makeEffect({
              page: asked.page,
              perPage: asked.perPage,
              sorting,
              filters,
              joinOperator: asked.joinOperator,
              search: asked.globalFilter
            })
          }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
        ),
        Effect.flatMap((query) => client.ItemsPage(query, { atLeast }).pipe(untilCaughtUp)),
        Effect.tap((answer) => Effect.sync(() => correctAddress(asked, O.some(answer.pageCount))))
      )
    },
    { keep: "Unwatched", reactivityKeys: catalogKeys.items }
  )
)
