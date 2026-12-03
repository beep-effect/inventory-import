/**
 * The Items page's read: the question the address asks the server, and the page of items it answers, one atom that the
 * page draws and that an item's edit (`ItemEditor.screen.tsx`) shows its save through before the server answers; and
 * the table assistant's one request, which the assistant on the page sends (`TableAssistant.screen.tsx`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { parameter } from "@beep/browser/Dom.browser"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { itemPageSizes } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { shown } from "@inventory/client/Optimistic.atoms"
import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"

import { catalogKeys } from "./Catalog.data.ts"
import { catalogApi } from "./Catalog.runtime.ts"
import { filterTooLongSentence, searchTooLongSentence } from "./Items/ItemsAsked.rules.ts"

/**
 * What the Items table can be sorted and filtered by, and how its state reads in the address
 * (`?page=2&sort=...&category=...`). The ids are the server's (`packages/catalog/contract/src/Item/ItemQuery.payload.ts`): a column listed here with a
 * `variant` can be filtered, and one with `enableSorting: false` gets no sort menu.
 */
const tableOptions = {
  columns: {
    name: { variant: "text" },
    sku: { variant: "text" },
    category: { variant: "select" },
    uom: { variant: "select" },
    unitCost: { variant: "number" },
    quantityOnHand: { variant: "number" },
    reorderPoint: {},
    isActive: { variant: "select", enableSorting: false },
    lotTracked: { variant: "select", enableSorting: false },
    tags: { enableSorting: false },
    firstReceivedOn: {},
    discontinuedOn: { enableSorting: false },
    dimensions: { enableSorting: false },
    vendors: { enableSorting: false },
    createdAt: {},
    edit: { enableSorting: false }
  },
  defaultPageSize: 20,
  pageSizeOptions: itemPageSizes,
  // The one search box: its words are in the address as `search`, like the filters.
  enableGlobalFilter: true
} as const
// The order the server gives when it is asked for none, said out loud so the SKU heading shows it.
export const itemsTable = createDataTableConfig({ ...tableOptions, defaultSorting: [{ id: "sku", desc: false }] })
// While searching, no order chosen means best matches first: no heading claims an order the rows do not have.
const searchedTable = createDataTableConfig({ ...tableOptions, defaultSorting: [] })

/**
 * The question the address asks the server: the page, its size, the order, the filters and the search, read the way
 * the table writes them. Away from the Items page it keeps the last one, so a read kept while the person is elsewhere
 * is not asked again at every step of another page.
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
  O.map(
    O.filter(pageCount, (pageCount) => asked.page > Math.max(1, pageCount)),
    (pageCount) => {
      if (pageCount <= 1) next.delete("page")
      else next.set("page", `${pageCount}`)
    }
  )
  const after = next.toString()
  if (after !== before)
    navigate(`${window.location.pathname}${Str.isEmpty(after) ? "" : `?${after}`}`, { replace: true })
})

/**
 * The page of items the address asks for. One read whose question comes from the address: when the question changes
 * the rows on screen stay, marked waiting, while the next page or the next filter is fetched, so nothing blinks or
 * jumps. Shown through an item's edit (`ItemEditor`).
 */
export const itemsPage = shown(
  catalogApi.query(
    (api, get) => {
      const asked = get(itemsQuestion).query
      // A search or a filter longer than the server takes is never asked: the page says the limit instead.
      if (O.isSome(O.orElse(searchTooLongSentence(asked.globalFilter), () => filterTooLongSentence(asked.filters))))
        return Effect.never
      return Effect.sync(() => correctAddress(asked, O.none())).pipe(
        Effect.andThen(
          api.items.page({
            // The address as the person left it: its bounds are checked as the request is encoded, as before.
            query: ItemQueryParams.make(
              {
                page: asked.page,
                perPage: asked.perPage,
                sort: A.map(asked.sorting, (sort) => ItemSort.make(sort, { disableChecks: true })),
                filters: A.map(asked.filters, (filter) => ItemFilter.make(filter, { disableChecks: true })),
                joinOperator: asked.joinOperator,
                search: asked.globalFilter
              },
              { disableChecks: true }
            )
          })
        ),
        Effect.tap((answer) => Effect.sync(() => correctAddress(asked, O.some(answer.pageCount))))
      )
    },
    { keep: "unwatched", reactivityKeys: O.some(catalogKeys.items) }
  )
)

/**
 * One request to the table assistant, sent once: a model's answer is not asked for twice. The request comes built, as
 * the person typed it (`TableAssistant.screen.tsx`).
 */
export const askAssistant = apiRuntime.fn<ViewRequest>()((payload: ViewRequest) =>
  catalogApi.ask((api) => api.assistant.view({ payload }))
)
