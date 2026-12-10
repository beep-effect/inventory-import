import { RegistryContext } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"

import { ListTable } from "@inventory/ui/ListTable.component"
import type { ListTableCellHeaderProps } from "@inventory/ui/ListTableCell.component"
import { ListTableCell, ListTableCellHeader } from "@inventory/ui/ListTableCell.component"

import type { ListColumn, ListDrawing } from "../src/ListTable.runtime.ts"
import { makeList } from "../src/ListTable.runtime.ts"
import { HistoryWindow } from "./support/History.twin.ts"

vi.hoisted(() => {
  // An event target: ui-sdk listens on the document for how the person is interacting (keyboard or pointer).
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})
afterAll(() => vi.unstubAllGlobals())

type Person = { readonly name: string; readonly count: number; readonly note: string; readonly role: string }

const column = (extra: Partial<ListColumn<Person>> & { readonly id: string }): ListColumn<Person> => ({
  label: extra.id,
  width: O.some(100),
  value: O.none(),
  cell: O.none(),
  title: O.none(),
  ...extra
})

const columns: ReadonlyArray<ListColumn<Person>> = [
  column({ id: "name", value: O.some((row) => row.name) }),
  column({ id: "count", value: O.some((row) => row.count), align: "right" }),
  column({
    id: "note",
    value: O.some((row) => row.note),
    wrap: true,
    width: O.none(),
    title: O.some((row) => `Note: ${row.note}`)
  }),
  column({
    id: "role",
    value: O.some((row) => row.role),
    cell: O.some((row) => React.createElement("b", null, row.role))
  }),
  column({ id: "buttons", cell: O.some(() => "x") })
]
const ada: Person = { name: "Ada", count: 3, note: "long words", role: "admin" }

/** The drawing `ListTable.component.tsx` hands the runtime: the held list's cell components. */
const draw: ListDrawing = {
  header: <Row extends RowData>(props: ListTableCellHeaderProps<Row>) =>
    React.createElement(ListTableCellHeader<Row>, props),
  cell: (props) => React.createElement(ListTableCell, props)
}

const drawn = (cell: unknown) =>
  typeof cell === "function"
    ? ReactDOMServer.renderToStaticMarkup(React.createElement(React.Fragment, null, cell({ row: { original: ada } })))
    : cell

/**
 * Checks the rendered markup for each cell, including the classes and the text a hover reveals.
 */
it("draws each kind of cell as it did, with its classes and its words on hover", () => {
  const registry = AtomRegistry.make()
  const list = makeList({
    columns: Atom.make(columns),
    rows: Atom.make([ada]),
    maxWidth: Number.POSITIVE_INFINITY,
    draw
  })
  const defs = registry.get(list.tableColumns)
  expect(A.map(defs, (def) => drawn(def.cell))).toEqual([
    '<span class="block truncate font-semibold" title="Ada">Ada</span>',
    '<span class="block truncate text-right tabular-nums" title="3">3</span>',
    '<span class="block py-1 leading-snug whitespace-normal" title="Note: long words">long words</span>',
    '<span class="block truncate"><b>admin</b></span>',
    "x"
  ])
  // The column with no width takes what the others leave: 1440 less the open sidebar, the chrome and 400 fixed.
  expect(A.map(defs, (def) => def.size)).toEqual([100, 100, 1440 - 256 - 74 - 400, 100, 100])
  // A column with no value has its label for a heading and cannot be hidden; the first column cannot be hidden either.
  expect(defs[4]?.header).toBe("buttons")
  expect(A.map(defs, (def) => def.enableHiding)).toEqual([false, true, true, true, false])
  registry.dispose()
})

it("offers every value a facet column has, a value such as __proto__ included, with its count", () => {
  const registry = AtomRegistry.make()
  const who = (role: string): Person => ({ ...ada, role })
  const list = makeList({
    columns: Atom.make([column({ id: "role", value: O.some((row: Person) => row.role), facet: true })]),
    rows: Atom.make([who("admin"), who("__proto__"), who("constructor"), who("__proto__"), who("")]),
    maxWidth: Number.POSITIVE_INFINITY,
    draw
  })
  const meta = registry.get(list.tableColumns)[0]?.meta
  expect(meta?.options).toStrictEqual([
    { label: "Not set", value: "", count: 1 },
    { label: "__proto__", value: "__proto__", count: 2 },
    { label: "admin", value: "admin", count: 1 },
    { label: "constructor", value: "constructor", count: 1 }
  ])
  registry.dispose()
})

/**
 * A whole `ListTable` drawn in a fresh registry on a window at `address`, `width` pixels wide, as the names of the rows
 * it shows in order and whether it offers the Sort menu (DECISIONS.md "Known wrong or missing", line 2).
 */
const listShown = (input: {
  readonly address: string
  readonly width: number
  readonly urlState: boolean | string
}) => {
  vi.stubGlobal("window", Object.assign(new HistoryWindow(input.address), { innerWidth: input.width }))
  const registry = AtomRegistry.make()
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      RegistryContext.Provider,
      { value: registry },
      React.createElement(ListTable<Person>, {
        caption: "People in the organization",
        searchLabel: "Search people",
        columns: Atom.make(A.take(columns, 1)),
        rows: Atom.make(A.map(["Ada", "Bob", "Cara"], (name): Person => ({ ...ada, name }))),
        rowKey: (row) => row.name,
        empty: "Nobody is here yet.",
        urlState: input.urlState
      })
    )
  )
  registry.dispose()
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
  return {
    names: A.map(
      A.sort(
        A.flatMap(["Ada", "Bob", "Cara"], (name) =>
          O.match(Str.indexOf(`>${name}<`)(markup), {
            onNone: () => [],
            onSome: (at) => [[at, name] as const]
          })
        ),
        Order.mapInput(Order.Number, ([at]: readonly [number, string]) => at)
      ),
      ([, name]) => name
    ),
    sortMenu: Str.includes('aria-label="Sort"')(markup) || Str.includes(">Sort<")(markup)
  }
}

it("reads its search and order from the address when it is the page, so a refresh keeps them", () => {
  const address = "https://inventory.test/people?search=a&sort=name.desc"
  expect(listShown({ address, width: 1440, urlState: true }).names).toEqual(["Cara", "Ada"])
  // A list that is not the page keeps them in its own atoms: the address is not its to read.
  expect(listShown({ address, width: 1440, urlState: false }).names).toEqual(["Ada", "Bob", "Cara"])
})

it("offers the Sort menu over its cards on a phone, where there are no headings to sort by", () => {
  expect(listShown({ address: "https://inventory.test/people", width: 390, urlState: true }).sortMenu).toBe(true)
  expect(listShown({ address: "https://inventory.test/people", width: 1440, urlState: true }).sortMenu).toBe(false)
})

it("reads only the search and order for the list's name", () => {
  const address = "https://inventory.test/activity?imports.search=a&imports.sort=name.desc&events.search=b"
  expect(listShown({ address, width: 1440, urlState: "imports" }).names).toEqual(["Cara", "Ada"])
  expect(listShown({ address, width: 1440, urlState: "events" }).names).toEqual(["Bob"])
})
