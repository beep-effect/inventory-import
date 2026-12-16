/**
 * The names a screen reader gives the filters and the field choosers of the tables an import draws. A combobox is not
 * named by the words inside it, so each one is drawn in a browser's document and asked for its name and its
 * description; ui-sdk, which checks a trigger's name a moment after it is drawn, must have nothing to say.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { flow, identity } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ColumnDef } from "@tanstack/react-table"
import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterAll, vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import { DataTableFacetedFilter } from "@inventory/data-table/DataTableFacetedFilter.component"
import { DataTableFilterMenu } from "@inventory/data-table/DataTableFilterMenu.component"
import { DataTableGroupMenu } from "@inventory/data-table/DataTableGroupMenu.component"
import { DataTableSortMenu } from "@inventory/data-table/DataTableSortMenu.component"
import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"
import { proposing } from "@inventory/review/Draft/DraftStart.rules"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { windowWidth } from "@inventory/ui/ContentWidth.atoms"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTableFilterMenu as KitFilterMenu } from "@inventory/ui/components/data-table/data-table-filter-menu"
import { DataTableSortMenu as KitSortMenu } from "@inventory/ui/components/data-table/data-table-sort-menu"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

vi.hoisted(() => {
  // What jsdom leaves out of a browser and a popup asks for.
  Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {}, getAnimations: () => [] })
  Object.assign(HTMLCanvasElement.prototype, { getContext: () => null })
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
})
afterAll(() => vi.unstubAllGlobals())

const h = React.createElement

/** Longer than ui-sdk waits after a trigger is drawn before it looks for a name. */
const nameChecked = 400

/** A screen drawn in strict mode, as development draws it, with what it warned of; taken away when the test ends. */
const drawn = Effect.fnUntraced(function* (
  screen: React.ReactElement
): Effect.fn.Return<{ readonly unnamed: () => ReadonlyArray<string> }, never, Scope.Scope> {
  const registry = AtomRegistry.make({ initialValues: [[windowWidth, 1600]] })
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      registry.dispose()
      document.body.replaceChildren()
      vi.useRealTimers()
      warned.mockRestore()
    })
  )
  ReactDOM.flushSync(() =>
    root.render(h(React.StrictMode, null, h(RegistryContext.Provider, { value: registry }, screen)))
  )
  yield* settled
  return {
    unnamed: () =>
      A.filter(
        A.map(warned.mock.calls, ([said]) => String(said)),
        Str.includes("no accessible name")
      )
  }
})

const settled = Effect.promise(() => vi.advanceTimersByTimeAsync(nameChecked))

const all = (selector: string): ReadonlyArray<HTMLElement> =>
  A.filter(A.fromIterable(document.querySelectorAll(selector)), (element) => element instanceof HTMLElement)

/** Presses the first control of the kind whose words start so, and lets the screen answer. */
const press = Effect.fnUntraced(function* (control: {
  readonly kind: string
  readonly words: string
}): Effect.fn.Return<void> {
  const [found] = A.filter(all(control.kind), (element) => Str.startsWith(control.words)(element.textContent))
  assertDefined(found)
  found.click()
  yield* settled
})

/** An element's words, a space between two boxes as a browser reads them. */
const wordsOf = (element: Element): string =>
  A.join(
    A.map(
      A.filter(A.fromIterable(element.querySelectorAll("*")), (inner) => inner.childElementCount === 0),
      (leaf) => leaf.textContent
    ),
    " "
  )

/** Each trigger on screen by the name and the description a screen reader gives it. */
const triggers = () =>
  A.map(all("button[role=combobox]"), (trigger) => ({
    name: trigger.getAttribute("aria-label"),
    description: O.map(O.fromNullOr(trigger.getAttribute("aria-describedby")), (id) =>
      O.map(O.fromNullOr(document.getElementById(id)), wordsOf)
    )
  }))
const names = () => A.map(triggers(), (trigger) => trigger.name)
const descriptionOf = (name: string) =>
  A.map(
    A.filter(triggers(), (trigger) => trigger.name === name),
    (trigger) => trigger.description
  )
const undescribed = O.none<O.Option<string>>()
const describedAs = flow(O.some<string>, O.some)

const region = () => {
  const columns = [
    ReviewColumn.make({ id: "category", label: "Category", display: identity, facet: true }),
    ReviewColumn.make({ id: "unit", label: "Unit of measure", display: identity, facet: true })
  ]
  const rows = A.map(["Parts", "Tools", "Paint"], (category, at) =>
    ReviewRow.make({ id: `row-${at}`, line: at + 2, cells: { category, unit: at === 0 ? "BX" : "EA" } })
  )
  const decisions = Atom.make(proposing(rows))
  return h(ReviewRegion, {
    title: "Review items.csv",
    noun: ["item", "items"],
    columns: Atom.make(columns),
    rows: Atom.make(rows),
    decisions,
    keepState: decisions,
    problemKinds: Atom.make([]),
    summary: [],
    mode: RegionMode.Embedded()
  })
}

describe("a table's value filters", () => {
  it.effect(
    "are named for their column on the Review step, and describe the values chosen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const screen = yield* drawn(region())
      expect(screen.unnamed()).toEqual([])
      expect(names()).toEqual(expect.arrayContaining(["Category filter", "Unit of measure filter"]))
      expect(descriptionOf("Category filter")).toEqual([undescribed])
      yield* press({ kind: "button[role=combobox]", words: "Category" })
      yield* press({ kind: "[role=option]", words: "Parts" })
      expect(descriptionOf("Category filter")).toEqual([describedAs("Parts")])
      yield* press({ kind: "[role=option]", words: "Tools" })
      expect(descriptionOf("Category filter")).toEqual([describedAs("Parts Tools")])
      yield* press({ kind: "[role=option]", words: "Paint" })
      expect(descriptionOf("Category filter")).toEqual([describedAs("3 selected")])
      expect(descriptionOf("Unit of measure filter")).toEqual([undescribed])
    })
  )

  it.effect.each([
    { shown: "nothing", selected: [], description: undescribed },
    { shown: "one value", selected: ["name"], description: describedAs("By name") },
    { shown: "two values", selected: ["name", "value"], description: describedAs("By name By value") },
    { shown: "a count", selected: ["name", "value", "hand"], description: describedAs("3 selected") }
  ])(
    "are named for their column on a held table, and describe the values chosen ($shown)",
    Effect.fnUntraced(function* (given): Effect.fn.Return<void, never, Scope.Scope> {
      const screen = yield* drawn(
        h(DataTableFacetedFilter, {
          title: "Matched",
          options: [
            { label: "By name", value: "name", count: O.some(4) },
            { label: "By value", value: "value", count: O.some(2) },
            { label: "By hand", value: "hand", count: O.none() }
          ],
          selected: given.selected,
          onChange: () => {}
        })
      )
      expect(screen.unnamed()).toEqual([])
      expect(triggers()).toEqual([{ name: "Matched filter", description: given.description }])
    })
  )
})

const columns = [
  { id: "field", label: "Field" },
  { id: "sample", label: "Sample" }
]
type Item = { readonly name: string; readonly code: string }
const items: Array<Item> = [{ name: "Hex bolt", code: "HB-6" }]
const KitMenus = ({ labelled }: { readonly labelled: boolean }) => {
  const defs = React.useRef<Array<ColumnDef<DataTableFeatures, Item>>>([
    {
      id: "name",
      accessorKey: "name",
      enableSorting: true,
      enableColumnFilter: true,
      meta: labelled ? { label: "Item", variant: "text" } : { variant: "text" }
    }
  ])
  const { table } = useDataTable({ mode: "client", data: items, columns: defs.current, getRowId: (item) => item.code })
  return h(React.Fragment, null, h(KitSortMenu<Item>, { table }), h(KitFilterMenu<Item>, { table }))
}

describe("a table menu's field choosers", () => {
  it.effect.each([
    {
      menu: "Sort",
      presses: ["Sort"],
      element: h(DataTableSortMenu, {
        columns,
        keys: [{ id: "field", direction: "Asc" }],
        onChange: () => {},
        onReset: () => {}
      }),
      named: "Field sort field"
    },
    {
      menu: "Group",
      presses: ["Group"],
      element: h(DataTableGroupMenu, { columns, keys: ["field"], align: "end", onChange: () => {} }),
      named: "Field grouping field"
    },
    {
      menu: "Filter",
      presses: ["Filter"],
      element: h(DataTableFilterMenu, {
        columns: A.map(columns, (column) => ({
          ...column,
          kind: "Text" as const,
          operators: A.of({ value: "Contains" as const, label: "contains" }),
          options: []
        })),
        rows: [
          FilterMenuRow.cases.Pending.make({
            key: "row",
            property: PropertyApiName.make("field"),
            operator: "Contains",
            texts: []
          })
        ],
        join: "And",
        locale: readerTags.english,
        onAdd: () => {},
        onChange: () => () => {},
        onRemove: () => {},
        onReorder: () => {},
        onJoin: () => {},
        onReset: () => {}
      }),
      named: "Field filter field"
    },
    {
      menu: "kit's Sort",
      presses: ["Sort", "Add sort"],
      element: h(KitMenus, { labelled: true }),
      named: "Item sort field"
    },
    {
      menu: "kit's Filter",
      presses: ["Filter", "Add filter"],
      element: h(KitMenus, { labelled: true }),
      named: "Item filter field"
    },
    {
      menu: "kit's Filter, of a column without a label,",
      presses: ["Filter", "Add filter"],
      element: h(KitMenus, { labelled: false }),
      named: "Select field filter field"
    }
  ])(
    "the $menu menu names its chooser with the field it shows",
    Effect.fnUntraced(function* ({ element, named, presses }): Effect.fn.Return<void, never, Scope.Scope> {
      const screen = yield* drawn(element)
      yield* Effect.forEach(presses, (words) => press({ kind: "button", words }), { concurrency: 1, discard: true })
      expect(screen.unnamed()).toEqual([])
      expect(names()).toContain(named)
      expect(names()).not.toContain(null)
    })
  )
})
