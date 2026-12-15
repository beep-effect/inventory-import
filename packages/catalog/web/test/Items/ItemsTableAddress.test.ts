/**
 * What the Items table writes into the address when the person sorts, filters or changes page. A sort, a search or a filter goes back to page
 * one; a typed filter waits for a pause of 300 ms before it is written, and a change of page writes a waiting filter
 * first. The table here is the kit's own store, driven as the table drives it, on the Items page's config.
 *
 * @packageDocumentation
 */

import { beforeEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { itemsPage } from "@inventory/catalog-web/Items/Items.atoms"
import { itemsTable } from "@inventory/catalog-web/Items/ItemsTable.data"
import { libraryClockFaked, libraryTimePasses, settle } from "@inventory/client/TestWorld"
import { location } from "@inventory/ui/Route.atoms"
import type { ColumnFilterItem } from "@inventory/ui/components/data-table/data-table-types"
import { dataTableAtoms, dataTableStore } from "@inventory/ui/hooks/use-data-table"

import { itemsModelStart, itemsModelWith, registryOnTestClock, registryStart } from "../support/catalog.ts"

// The browser's address and history, as the app's navigation uses them.
const browser = vi.hoisted(() => {
  const replaced: Array<string> = []
  const at = { pathname: "/items", search: "" }
  // The browser's History sets the order: state, title, then the address.
  const go: History["pushState"] = (_state, _title, to) => {
    const url = new URL(String(to), "http://localhost")
    at.pathname = url.pathname
    at.search = url.search
  }
  Object.assign(globalThis, {
    document: { cookie: "" },
    window: {
      innerWidth: 1440,
      location: at,
      history: {
        pushState: go,
        replaceState: (state: unknown, title: string, to: string) => {
          replaced.push(to)
          go(state, title, to)
        }
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }
  })
  return { at, go, replaced }
})
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(() => "1", { dismiss: () => undefined, error: () => "1" }),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

const here = () => `${browser.at.pathname}${decodeURIComponent(browser.at.search)}`

/** One Items table on screen, mounted as `useDataTable` mounts it. */
const table = (urlState: boolean) => {
  // As the app's registry is made: an atom nobody reads is kept 400 ms before it is let go.
  const registry = AtomRegistry.make({ defaultIdleTTL: 400 })
  const atoms = dataTableAtoms("items-table")
  const unmount = [
    registry.mount(location),
    registry.mount(atoms.query),
    registry.mount(atoms.filters),
    registry.mount(atoms.draft),
    registry.mount(atoms.pause)
  ]
  const store = dataTableStore({ registry, instance: "items-table", config: itemsTable, urlState })
  return { store, leave: () => A.forEach(unmount, (off) => off()) }
}

const typed = (value: string): ColumnFilterItem => ({
  id: "name",
  value,
  variant: "text",
  operator: "iLike",
  filterId: "name-0"
})

describe("the Items table's address", () => {
  beforeEach(() => {
    browser.go(null, "", "/items?page=3")
  })

  it("a sort writes the order and goes back to page one", () => {
    const { store, leave } = table(true)
    store.onSortingChange([{ id: "unitCost", desc: true }])
    expect(here()).toBe("/items?sort=unitCost.desc")
    expect(store.now().sorting).toEqual([{ id: "unitCost", desc: true }])
    expect(store.now().pagination.pageIndex).toBe(0)
    leave()
  })

  it("the same order again writes nothing", () => {
    const { store, leave } = table(true)
    store.onSortingChange([{ id: "sku", desc: false }])
    expect(here()).toBe("/items?page=3")
    leave()
  })

  it("a change of page and of page size each land in the address", () => {
    const { store, leave } = table(true)
    store.onPaginationChange((page) => ({ ...page, pageIndex: page.pageIndex + 1 }))
    expect(here()).toBe("/items?page=4")
    store.onPaginationChange({ pageIndex: 3, pageSize: 50 })
    expect(here()).toBe("/items?page=4&perPage=50")
    leave()
  })

  it("a search goes back to page one at once", () => {
    const { store, leave } = table(true)
    store.onGlobalFilterChange("washer")
    expect(here()).toBe("/items?search=washer")
    leave()
  })

  it("a filter chosen from a list is written at once and goes back to page one", () => {
    const { store, leave } = table(true)
    store.onColumnFiltersChange([
      { id: "category", value: ["components"], variant: "select", operator: "inArray", filterId: "category-0" }
    ])
    expect(here()).toBe("/items?category=components")
    leave()
  })

  it.effect(
    "a typed filter waits for a pause of 300 ms, showing what was typed meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The table schedules the address write with setTimeout on the wall clock.
      yield* libraryClockFaked
      const { store, leave } = table(true)
      store.onColumnFiltersChange([typed("was")])
      store.onColumnFiltersChange([typed("wash")])
      expect(here()).toBe("/items?page=3")
      expect(store.now().columnFilters).toEqual([typed("wash")])
      yield* libraryTimePasses("299 millis")
      expect(here()).toBe("/items?page=3")
      yield* libraryTimePasses("1 millis")
      expect(here()).toBe("/items?name=wash")
      expect(store.now().columnFilters).toEqual([typed("wash")])
      leave()
    })
  )

  it.effect(
    "a change of page writes a waiting filter first, then the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The table schedules the address write with setTimeout on the wall clock.
      yield* libraryClockFaked
      const { store, leave } = table(true)
      store.onColumnFiltersChange([typed("wash")])
      store.onPaginationChange({ pageIndex: 1, pageSize: 20 })
      expect(here()).toBe("/items?name=wash&page=2")
      yield* libraryTimePasses("1000 millis")
      expect(here()).toBe("/items?name=wash&page=2")
      leave()
    })
  )

  it.effect(
    "a filter waiting when the table leaves the screen is never written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The table schedules the address write with setTimeout on the wall clock.
      yield* libraryClockFaked
      const { store, leave } = table(true)
      store.onColumnFiltersChange([typed("wash")])
      leave()
      yield* libraryTimePasses("1000 millis")
      expect(here()).toBe("/items?page=3")
    })
  )

  it("kept in the table's own atoms, two changes in one tick both land and the address is left alone", () => {
    const { store, leave } = table(false)
    store.onPaginationChange({ pageIndex: 2, pageSize: 20 })
    store.onSortingChange([{ id: "name", desc: false }])
    store.onGlobalFilterChange("brass")
    expect(store.now().sorting).toEqual([{ id: "name", desc: false }])
    expect(store.now().search).toBe("brass")
    expect(store.now().pagination.pageIndex).toBe(0)
    expect(here()).toBe("/items?page=3")
    leave()
  })
})

describe("the Items server answer corrects an out-of-range address", () => {
  for (const example of [
    { pageCount: 8, address: "/items?page=8", request: 8, total: 141 },
    { pageCount: 0, address: "/items", request: 1, total: 0 }
  ]) {
    it.effect(
      `replaces the address with ${example.address} and asks for the corrected page`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        browser.replaced.length = 0
        browser.go(null, "", "/items?page=999")
        const asked: Array<number> = []
        const registry = yield* registryOnTestClock({
          ...registryStart,
          endpoints: {},
          model: O.some(
            itemsModelWith({
              ...itemsModelStart,
              page: (query) =>
                Effect.sync(() => {
                  asked.push(query.page)
                  return ItemPage.make({ data: [], pageCount: example.pageCount, total: example.total })
                })
            })
          )
        })
        registry.mount(itemsPage)
        yield* settle
        expect(here()).toBe(example.address)
        expect(browser.replaced).toEqual([example.address])
        expect(asked).toEqual([999, example.request])
      })
    )
  }
})

it.effect(
  "asks the catalog's model's ItemsPage the bookmarked search, category, order, join and page size",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    browser.go(null, "", "/items?search=washer&category=components&sort=unitCost.desc&perPage=50")
    const queries: Array<ItemQuery> = []
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {},
      model: O.some(
        itemsModelWith({
          ...itemsModelStart,
          page: (query) =>
            Effect.sync(() => {
              queries.push(ItemQuery.make(query))
              return ItemPage.make({ data: [], pageCount: 1, total: 0 })
            })
        })
      )
    })
    registry.mount(itemsPage)
    yield* settle
    expect(queries).toMatchObject([
      {
        page: 1,
        perPage: 50,
        search: "washer",
        sorting: [{ id: "unitCost", desc: true }],
        filters: [{ id: "category", value: ["components"], operator: "inArray" }],
        joinOperator: "and"
      }
    ])
  })
)
