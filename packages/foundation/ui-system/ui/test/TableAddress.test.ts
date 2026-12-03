import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, vi } from "vitest"

import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { dataTableAtoms, dataTableStore } from "@inventory/ui/hooks/use-data-table"

import { filterFixture } from "./support/Filter.fixture.ts"
import { HistoryWindow } from "./support/History.twin.ts"
import { makeTable } from "./support/Table.twin.ts"

const config = createDataTableConfig({
  columns: { name: { variant: "text" }, category: { variant: "select" } },
  enableGlobalFilter: true
})

const startAddress = "https://inventory.test/items?page=3"

type TableConfig = Parameters<typeof dataTableStore>[0]["config"]

/** A table over a stubbed browser window: its store, the address it writes, and how to end it. */
interface Table {
  readonly store: ReturnType<typeof dataTableStore>
  readonly query: () => string
  readonly address: () => string
  readonly dispose: () => void
}

const table: {
  (tableConfig: TableConfig): (start: string) => Table
  (start: string, tableConfig: TableConfig): Table
} = dual(2, (start: string, tableConfig: TableConfig): Table => {
  const browser = new HistoryWindow(start)
  vi.stubGlobal("window", browser)
  const registry = AtomRegistry.make({ defaultIdleTTL: 400 })
  const instance = "items-address"
  const atoms = dataTableAtoms(instance)
  registry.mount(location)
  registry.mount(atoms.query)
  registry.mount(atoms.filters)
  registry.mount(atoms.draft)
  registry.mount(atoms.pause)
  return {
    store: dataTableStore({ registry, instance, config: tableConfig, urlState: true }),
    query: () => browser.location.search,
    address: () => browser.location.href,
    dispose: () => registry.dispose()
  }
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("cancels a queued name filter when cleared back to the current address", () => {
  // The vendored one-timer schedules the address write with setTimeout in components/data-table/data-table-state.ts:215.
  vi.useFakeTimers()
  const { store, query, dispose } = table(startAddress, config)
  const typed = filterFixture({ id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" })
  store.onColumnFiltersChange([typed])
  expect(store.now().columnFilters).toEqual([typed])
  vi.advanceTimersByTime(150)
  store.onColumnFiltersChange([])
  expect(store.now().columnFilters).toEqual([])
  vi.advanceTimersByTime(300)
  expect(query()).toBe("?page=3")
  expect(store.now().pagination.pageIndex).toBe(2)
  expect(store.now().urlFilters).toEqual([])
  dispose()
})

class SelectedRow extends S.Opaque<SelectedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The row identifier used in filtered results" }),
    category: S.String.annotateKey({ description: "The category matched against the restored selection" })
  }).annotate({ description: "A category selection fixture row." })
) {}

it("restores a copied selection with commas and quotes and filters the same rows", () => {
  const { store, address, dispose } = table(startAddress, config)
  const value = ["Nuts, bolts", 'Washers "wide"']
  const selected = filterFixture({
    id: "category",
    variant: "select",
    operator: "inArray",
    value,
    filterId: "category-0"
  })
  store.onColumnFiltersChange([selected])
  const copiedLink = address()
  dispose()
  const restored = table(copiedLink, config)
  expect(copiedLink).toContain("category=")
  expect(restored.store.now().columnFilters).toEqual([
    expect.objectContaining({ id: "category", operator: "inArray", value })
  ])
  const client = makeTable({
    features: dataTableFeatures,
    columns: [{ accessorKey: "category", enableColumnFilter: true }],
    data: [
      SelectedRow.make({ id: "comma", category: "Nuts, bolts" }),
      SelectedRow.make({ id: "quote", category: 'Washers "wide"' }),
      SelectedRow.make({ id: "partial", category: "Nuts" })
    ],
    getRowId: (row) => row.id,
    initialState: { columnFilters: restored.store.now().columnFilters }
  })
  expect(A.map(client.getFilteredRowModel().rows, (row) => row.id)).toEqual(["comma", "quote"])
  restored.dispose()
})

it("persists a change in filter order when both values stay the same", () => {
  const textColumns = createDataTableConfig({
    columns: { name: { variant: "text" }, category: { variant: "text" } }
  })
  const original = table("https://inventory.test/items?name=brass&category=brass", textColumns)
  const copiedLink = Effect.runSync(
    Effect.sync(() => {
      const filters = original.store.now().columnFilters
      expect(filters).toMatchObject([
        { id: "name", value: "brass" },
        { id: "category", value: "brass" }
      ])
      original.store.onColumnFiltersChange(A.reverse(filters))
      return original.address()
    }).pipe(Effect.ensuring(Effect.sync(original.dispose)))
  )

  const restored = table(copiedLink, textColumns)
  Effect.runSync(
    Effect.sync(() => {
      expect(restored.store.now().columnFilters).toMatchObject([
        { id: "category", value: "brass" },
        { id: "name", value: "brass" }
      ])
    }).pipe(Effect.ensuring(Effect.sync(restored.dispose)))
  )
})

it.each([
  ["timer", "?name=brass&name=steel", 0],
  ["pagination", "?name=brass&name=steel&page=4", 3]
])("writes repeated typed filters in order after a %s flush", (trigger, expectedQuery, expectedPage) => {
  // The vendored one-timer schedules the address write with setTimeout in components/data-table/data-table-state.ts:215.
  vi.useFakeTimers()
  const { store, query, dispose } = table(startAddress, config)
  const filters = [
    filterFixture({ id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" }),
    filterFixture({ id: "name", value: "steel", variant: "text", operator: "iLike", filterId: "name-1" })
  ]
  Effect.runSync(
    Effect.sync(() => {
      store.onColumnFiltersChange(filters)
      expect(store.now().columnFilters).toEqual(filters)
      expect(query()).toBe("?page=3")
      if (trigger === "pagination") store.onPaginationChange((page) => ({ ...page, pageIndex: 3 }))
      else vi.advanceTimersByTime(300)
      expect(query()).toBe(expectedQuery)
      expect(store.now().columnFilters).toEqual(filters)
      expect(store.now().pagination.pageIndex).toBe(expectedPage)
      vi.advanceTimersByTime(300)
      expect(query()).toBe(expectedQuery)
    }).pipe(Effect.ensuring(Effect.sync(dispose)))
  )
})

it.each([
  ["timer", "?page=3"],
  ["pagination", "?page=4"]
])("drops a filter typed before Back, and the %s flush keeps the filters Back restored", (trigger, expectedQuery) => {
  // The vendored one-timer schedules the address write with setTimeout in components/data-table/data-table-state.ts:215.
  vi.useFakeTimers()
  const { store, query, dispose } = table(startAddress, config)
  Effect.runSync(
    Effect.sync(() => {
      navigate("/items?page=5", { replace: false })
      store.onColumnFiltersChange([
        filterFixture({
          id: "category",
          value: ["Bolts"],
          variant: "select",
          operator: "inArray",
          filterId: "category-0"
        })
      ])
      const chosen = store.now().columnFilters
      store.onColumnFiltersChange([
        ...chosen,
        filterFixture({ id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" })
      ])
      expect(A.map(store.now().columnFilters, (filter) => filter.id)).toEqual(["category", "name"])
      window.history.back()
      expect(query()).toBe("?page=3")
      expect(store.now().columnFilters).toEqual([])
      if (trigger === "pagination") store.onPaginationChange((page) => ({ ...page, pageIndex: 3 }))
      else vi.advanceTimersByTime(300)
      expect(query()).toBe(expectedQuery)
      expect(store.now().columnFilters).toEqual([])
      vi.advanceTimersByTime(300)
      expect(query()).toBe(expectedQuery)
    }).pipe(Effect.ensuring(Effect.sync(dispose)))
  )
})

it("drops a filter typed on one page when the person moves to another before the typing pause", () => {
  // DECISIONS.md, "Known wrong or missing", line 5: Items' name filter, then a click on Activity within the pause.
  vi.useFakeTimers()
  const { store, address, dispose } = table(startAddress, config)
  Effect.runSync(
    Effect.sync(() => {
      store.onColumnFiltersChange([
        filterFixture({ id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" })
      ])
      vi.advanceTimersByTime(100)
      navigate("/activity", { replace: false })
      vi.advanceTimersByTime(300)
      expect(address()).toBe("https://inventory.test/activity")
      window.history.back()
      expect(address()).toBe(startAddress)
      expect(store.now().columnFilters).toEqual([])
      vi.advanceTimersByTime(300)
      expect(address()).toBe(startAddress)
    }).pipe(Effect.ensuring(Effect.sync(dispose)))
  )
})

it("writes one filter whose value holds the delimiter over two filters of the same column", () => {
  vi.useFakeTimers()
  const { store, dispose } = table("https://inventory.test/items?name=brass&name=steel", config)
  Effect.runSync(
    Effect.sync(() => {
      expect(A.map(store.now().urlFilters, (filter) => filter.value)).toEqual(["brass", "steel"])
      const literal = filterFixture({
        id: "name",
        value: "brass&name=steel",
        variant: "text",
        operator: "iLike",
        filterId: "name-0"
      })
      store.onColumnFiltersChange([literal])
      vi.advanceTimersByTime(300)
      expect(A.map(store.now().urlFilters, (filter) => filter.value)).toEqual(["brass&name=steel"])
      expect(store.now().columnFilters).toEqual(store.now().urlFilters)
    }).pipe(Effect.ensuring(Effect.sync(dispose)))
  )
})

it("filters a column named constructor like any other", () => {
  const odd = createDataTableConfig({ columns: { constructor: { variant: "select" }, name: { variant: "text" } } })
  const { store, dispose } = table(startAddress, odd)
  Effect.runSync(
    Effect.sync(() => {
      store.onColumnFiltersChange([
        filterFixture({ id: "constructor", value: ["Oak"], variant: "select", operator: "inArray", filterId: "c-0" })
      ])
      expect(store.now().urlFilters).toMatchObject([{ id: "constructor", value: ["Oak"] }])
    }).pipe(Effect.ensuring(Effect.sync(dispose)))
  )
})

it("keeps string search text, formats numbers and clears absent input", () => {
  const { store, query, dispose } = table(startAddress, config)
  Effect.runSync(
    Effect.sync(() => {
      store.onGlobalFilterChange("brass")
      expect(query()).toBe("?search=brass")
      store.onGlobalFilterChange(42)
      expect(query()).toBe("?search=42")
      store.onGlobalFilterChange(undefined)
      expect(query()).toBe("")
    }).pipe(Effect.ensuring(Effect.sync(dispose)))
  )
})

const sortingConfig = createDataTableConfig({
  columns: { name: {}, "price,list": {} },
  defaultSorting: [{ id: "name", desc: false }]
})

it("restores an ordered JSON sort containing a column ID with a comma", () => {
  const sorting = [
    { id: "price,list", desc: true },
    { id: "name", desc: false }
  ]
  const original = table(startAddress, sortingConfig)
  original.store.onSortingChange(sorting)
  const copied = original.address()
  expect(new URL(copied).searchParams.get("sort")).toBe('[{"id":"price,list","desc":true},{"id":"name","desc":false}]')
  original.dispose()

  const restored = table(copied, sortingConfig)
  expect(restored.store.now().sorting).toEqual(sorting)
  restored.dispose()
})

it.each(['[{"id":"name","desc":"true"}]', '[{"id":"unknown","desc":true}]'])(
  "uses the configured default for invalid JSON sort %s",
  (sort) => {
    const restored = table(`https://inventory.test/items?sort=${encodeURIComponent(sort)}`, sortingConfig)
    expect(restored.store.now().sorting).toEqual([{ id: "name", desc: false }])
    restored.dispose()
  }
)

class NameRow extends S.Opaque<NameRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The row identifier used in filtered results" }),
    name: S.String.annotateKey({ description: "The value tested by the restored name filter" })
  }).annotate({ description: "A row used to distinguish empty and nonempty names." })
) {}

it.each([
  ["?name=is.empty", ["blank"]],
  ["?name=not.is.empty", ["filled"]],
  ["?name=", ["blank", "filled"]]
])("restores %s and shows only the rows it permits", (query, expected) => {
  const restored = table(`https://inventory.test/items${query}`, config)
  const client = makeTable({
    features: dataTableFeatures,
    columns: [{ accessorKey: "name", enableColumnFilter: true }],
    data: [NameRow.make({ id: "blank", name: "" }), NameRow.make({ id: "filled", name: "Brass" })],
    getRowId: (row) => row.id,
    initialState: { columnFilters: restored.store.now().columnFilters }
  })
  expect(A.map(client.getFilteredRowModel().rows, (row) => row.id)).toEqual(expected)
  restored.dispose()
})
