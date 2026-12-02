import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"

import type { ListTableCellHeaderProps } from "@inventory/ui/ListTableCell.component"
import { ListTableCell, ListTableCellHeader } from "@inventory/ui/ListTableCell.component"

import type { ListColumn, ListDrawing } from "../src/ListTable.runtime.ts"
import { makeList } from "../src/ListTable.runtime.ts"

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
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
 * The markup each cell drew while the cells were written inside ListTable.component.tsx (before ui-grammar step 8):
 * the classes and the hover words, byte for byte.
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
