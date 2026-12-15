/**
 * The Activity page's "Imports" list as a person reads it: each column's words, cells and titles for an import of
 * each status, the line that counts the older imports not listed, the rows read from the server, and the few columns
 * the first screen shows.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { PastImportList as PastImportsRead } from "@inventory/catalog-contract/Import/Import.read"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import {
  confirmedImportCount,
  confirmedImportRows,
  pastImportCount,
  pastImportRows,
  pastImportShortColumnList
} from "@inventory/catalog-web/Activity/PastImports.atoms"
import { PastImports, PastImportsShort } from "@inventory/catalog-web/Activity/PastImports.component"
import {
  pastImportColumns,
  pastImportColumnsShort,
  pastImportsCaption
} from "@inventory/catalog-web/Activity/PastImports.data"
import { settle } from "@inventory/client/TestWorld"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn, ListTable } from "@inventory/ui/ListTable.component"

import { importNo, itemsModelStart, itemsModelWith, registryOnTestClock, registryStart } from "../support/catalog.ts"

const table = vi.hoisted(() => vi.fn<(props: Parameters<typeof ListTable<PastImport>>[0]) => null>(() => null))
vi.mock("@inventory/ui/ListTable.component", () => ({ ListTable: table }))

const loaded = vi.hoisted(() => ({ uploadState: false }))
vi.mock("@inventory/catalog-web/Upload/Upload.state", () => {
  loaded.uploadState = true
  return {}
})

it("loads the past import tables without starting the upload machine", () => {
  expect(loaded.uploadState).toBe(false)
})

const confirmedAt = DateTime.makeUnsafe("2026-11-30T12:00:00Z")

/** An import of the list, with the status the test reads and an id of its own. */
const pastImport = (status: PastImport["status"]): PastImport =>
  PastImport.make({
    id: ImportId.make(`00000000-0000-4000-8000-0000000002${{ Imported: "01", TakenBack: "02", Open: "03" }[status]}`),
    fileName: `items_${{ Imported: "imported", TakenBack: "takenBack", Open: "open" }[status]}.csv`,
    rowCount: 1200,
    status,
    confirmedByName: "Dana Whitfield",
    confirmedAt,
    items: 1155,
    notImported: 45
  })

const imported = pastImport("Imported")
const takenBack = pastImport("TakenBack")
const reopened = pastImport("Open")

/** What a column shows for a row: its search value, its cell as markup and its title, each where it has one. */
const shown: {
  (row: PastImport): (column: ListColumn<PastImport>) => Shown
  (column: ListColumn<PastImport>, row: PastImport): Shown
} = dual(2, (column: ListColumn<PastImport>, row: PastImport): Shown => ({
  value: O.map(column.value, (value) => value(row)),
  cell: O.map(column.cell, (cell) => ReactDOMServer.renderToStaticMarkup(cell(row))),
  title: O.map(column.title, (title) => title(row))
}))

/** A column's search value, its cell as markup and its title. */
type Shown = {
  readonly value: O.Option<string | number>
  readonly cell: O.Option<string>
  readonly title: O.Option<string>
}

it("draws each column of the list with the words, cells and titles a person reads", () => {
  expect(A.map(pastImportColumns, (column) => [column.id, column.label, column.width])).toEqual([
    ["file", "File", O.none()],
    ["status", "Status", O.some(128)],
    ["items", "Items", O.some(88)],
    ["notImported", "Not imported", O.some(116)],
    ["rows", "Rows", O.some(80)],
    ["by", "Confirmed by", O.some(160)],
    ["when", "When", O.some(132)]
  ])
  expect(A.map(pastImportColumns, (column) => [column.align, column.facet, column.searchable])).toEqual([
    [undefined, undefined, undefined],
    [undefined, true, undefined],
    ["right", undefined, false],
    ["right", undefined, false],
    ["right", undefined, false],
    [undefined, true, undefined],
    [undefined, undefined, false]
  ])
  const [file, status, items, notImported, rows, by, at] = pastImportColumns
  assertDefined(file)
  assertDefined(status)
  assertDefined(items)
  assertDefined(notImported)
  assertDefined(rows)
  assertDefined(by)
  assertDefined(at)
  expect(shown(file, imported)).toEqual({
    value: O.some("items_imported.csv"),
    cell: O.some(
      `<a class="underline underline-offset-4" href="/?import=${imported.id}&amp;step=result">items_imported.csv</a>`
    ),
    title: O.some("Open the result of items_imported.csv")
  })
  expect(A.map([imported, takenBack, reopened], (row) => shown(status, row))).toEqual([
    { value: O.some("Imported"), cell: O.some(expect.stringContaining(">Imported</span>")), title: O.none() },
    { value: O.some("Taken back"), cell: O.some(expect.stringContaining(">Taken back</span>")), title: O.none() },
    { value: O.some("Opened again"), cell: O.some(expect.stringContaining(">Opened again</span>")), title: O.none() }
  ])
  expect(shown(items, imported)).toEqual({
    value: O.some(1155),
    cell: O.some("1,155"),
    title: O.some("1,155 items in the system came from this file")
  })
  expect(shown(notImported, imported)).toEqual({ value: O.some(45), cell: O.some("45"), title: O.none() })
  expect(shown(rows, imported)).toEqual({ value: O.some(1200), cell: O.some("1,200"), title: O.none() })
  expect(shown(by, imported)).toEqual({ value: O.some("Dana Whitfield"), cell: O.none(), title: O.none() })
  const whenShown = shown(at, imported)
  expect(whenShown.value).toEqual(O.some("2026-11-30T12:00:00.000Z"))
  expect(whenShown.title).toEqual(confirmedAt.pipe(when, O.some))
  // The hour is the machine's own, so only the day is compared.
  expect(whenShown.cell).toEqual(O.some(expect.stringContaining("Nov 30")))
})

it("gives the status pill the tone of each status", () => {
  const status = pastImportColumns[1]
  assertDefined(status)
  expect(A.map([imported, takenBack, reopened], (row) => shown(status, row).cell)).toEqual([
    O.some(expect.stringContaining("bg-success text-success-foreground")),
    O.some(expect.stringContaining("bg-secondary text-secondary-foreground")),
    O.some(expect.stringContaining("bg-warning text-warning-foreground"))
  ])
})

it("keeps the first screen's few columns: the file, its status, its items and when", () => {
  expect(A.map(pastImportColumnsShort, (column) => column.id)).toEqual(["file", "status", "items", "when"])
  expect(pastImportsCaption).toBe("Imports that were confirmed")
})

it("hands Activity its complete list, caption, search words and empty words", () => {
  expect(ReactDOMServer.renderToStaticMarkup(React.createElement(PastImports))).toBe("")
  const call = table.mock.lastCall
  assertDefined(call)
  const [props] = call
  expect([props.caption, props.searchLabel, props.empty]).toEqual([
    "Imports that were confirmed",
    "Search imports",
    "No import has been confirmed yet. Each one confirmed appears here, with a link to its result."
  ])
  expect(props.rows).toBe(confirmedImportRows)
  expect(props.rowKey(imported)).toBe(imported.id)
})

it.effect(
  "lists the confirmed imports the server sends, none until they are read, and the first screen's columns",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    ReactDOMServer.renderToStaticMarkup(React.createElement(PastImports))
    const call = table.mock.lastCall
    assertDefined(call)
    const [props] = call
    const answer = yield* Deferred.make<PastImportsRead>()
    const all = A.makeBy(52, (index) =>
      PastImport.make(
        Struct.assign(imported, {
          id: importNo(index + 1)
        })
      )
    )
    const recent = A.take(all, 50)
    const fullRead = yield* Deferred.make<void>()
    const model = yield* itemsModelWith({ ...itemsModelStart, past: () => Deferred.await(answer) })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          confirmed: () => Deferred.succeed(fullRead, undefined).pipe(Effect.as(all))
        }
      },
      model: O.some(model)
    })
    expect(registry.get(props.columns)).toBe(pastImportColumns)
    expect(registry.get(pastImportShortColumnList)).toBe(pastImportColumnsShort)
    const shortList = () =>
      ReactDOMServer.renderToStaticMarkup(
        React.createElement(RegistryContext, { value: registry }, React.createElement(PastImportsShort))
      )
    registry.mount(pastImportCount)
    registry.mount(pastImportRows)
    yield* settle
    expect(shortList()).toBe("")
    expect(registry.get(pastImportRows)).toEqual([])
    yield* Deferred.succeed(answer, PastImportsRead.make({ imports: recent, older: 2 }))
    yield* settle
    expect(registry.get(pastImportRows)).toEqual(recent)
    expect(AsyncResult.value(registry.get(pastImportCount))).toEqual(O.some(52))
    const readBeforeOpening = yield* Deferred.isDone(fullRead)
    expect(readBeforeOpening).toBe(false)
    registry.mount(confirmedImportCount)
    yield* settle
    const readAfterOpening = yield* Deferred.isDone(fullRead)
    expect(readAfterOpening).toBe(true)
    expect(AsyncResult.value(registry.get(confirmedImportCount))).toEqual(O.some(52))
    expect(registry.get(confirmedImportRows)).toEqual(all)
    const markup = shortList()
    expect(markup).toContain("Imported before")
    expect(markup).toContain("2 older imports are listed under Activity, Imports.")
    const short = table.mock.lastCall
    assertDefined(short)
    expect(short[0].columns).toBe(pastImportShortColumnList)
    expect(short[0].rows).toBe(pastImportRows)
    expect(short[0].caption).toBe("Files imported before")
  })
)
