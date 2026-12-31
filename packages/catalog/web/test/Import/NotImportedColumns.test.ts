/**
 * The columns that are not imported, as each step draws them: named while they are few, then counted on a button that
 * opens the list.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import * as React from "react"
import { vi } from "vitest"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import {
  NotImportedColumnsLine,
  NotImportedColumnsList
} from "@inventory/catalog-web/Import/NotImportedColumns.component"
import { MatchTableNotices } from "@inventory/catalog-web/Match/MatchTable.component"
import { ResultNotices } from "@inventory/catalog-web/Result/ResultNotices.component"
import { summarySentences } from "@inventory/catalog-web/Review/ReviewBody.rules"

import { registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"

vi.mock("@inventory/ui/components/toast", () => ({ toast: {}, Toaster: () => null }))
vi.mock("@ui-sdk/react/toast", () => ({ toast: {} }))

vi.hoisted(() => {
  vi.stubGlobal(
    "HTMLElement",
    class {
      showPopover() {}
    }
  )
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})

const columnsOf = (count: number) =>
  A.take(
    A.makeBy(185, (index) => UnusedColumn.make({ index, letter: "D", label: `Extra ${index + 1}`, filled: index % 3 })),
    count
  )

const draw = Effect.fnUntraced(function* (
  element: React.ReactElement
): Effect.fn.Return<string, RenderFailed | RenderBodyFailed, Scope.Scope> {
  const registry = yield* registryOnTestClock({ ...registryStart, endpoints: {} })
  return yield* rendered(React.createElement(RegistryContext, { value: registry }, element))
})
/** What a person reads: the text without its markup. */
const read = Str.replace(/<[^>]*>/g, "")

// Breaks when the line names every column, or when the button is missing once they are counted.
it.effect.each([
  { count: 0, before: [], says: "" },
  { count: 1, before: [], says: "“Extra 1” is not imported (0 rows have a value)" },
  {
    count: 3,
    before: ["First."],
    says: "First. · “Extra 1” is not imported (0 rows have a value) · “Extra 2” is not imported (1 row has a value) · “Extra 3” is not imported (2 rows have a value)"
  },
  { count: 4, before: ["First."], says: "First.4 columns are not imported" },
  { count: 185, before: [], says: "185 columns are not imported" }
])(
  "says $count columns that are not imported in one line",
  Effect.fnUntraced(function* ({
    count,
    before,
    says
  }): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const html = yield* draw(React.createElement(NotImportedColumnsLine, { before, columns: columnsOf(count) }))
    expect(read(html)).toBe(says)
    expect(Str.includes('aria-haspopup="dialog"')(html)).toBe(count > 3)
  })
)

// Breaks when the list leaves out a column with no value, or cuts a name.
it.effect(
  "lists every column by its whole name with the rows that have a value",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const long = UnusedColumn.make({ index: 185, letter: "GD", label: Str.repeat(400)("x"), filled: 7 })
    const html = yield* draw(React.createElement(NotImportedColumnsList, { columns: A.append(columnsOf(185), long) }))
    const items = A.map(A.drop(Str.split(html, "<li>"), 1), read)
    expect(items).toHaveLength(186)
    expect(A.take(items, 2)).toEqual(["Extra 10 rows have a value", "Extra 21 row has a value"])
    expect(items[185]).toBe(`${Str.repeat(400)("x")}7 rows have a value`)
    expect(html).toContain('aria-label="Columns not imported"')
  })
)

const result = ImportResult.make({
  importedBy: "Dana Whitfield",
  importedAt: DateTime.makeUnsafe("2026-11-19T09:15:00.000Z"),
  created: 0,
  updated: 0,
  already: 0,
  notImported: 0,
  takenBack: 0,
  fixed: { rows: 0, cells: 0 },
  rows: []
})

// Breaks when Match or the Result step stops handing its columns to the line they share.
it.effect.each([
  {
    step: "Match",
    notices: (unused: ReadonlyArray<UnusedColumn>) =>
      React.createElement(MatchTableNotices, { missing: [], unused, fileName: "items.csv", wrongFile: false })
  },
  {
    step: "Result",
    notices: (unusedColumns: ReadonlyArray<UnusedColumn>) =>
      React.createElement(ResultNotices, {
        view: viewAt({ change: 4, status: "Imported", unusedColumns }),
        result,
        offered: false,
        availability: "Ready"
      })
  }
])(
  "$step names three columns and counts four",
  Effect.fnUntraced(function* ({ notices }): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const named = yield* draw(notices(columnsOf(3)))
    expect(read(named)).toContain("“Extra 3” is not imported (2 rows have a value)")
    const counted = yield* draw(notices(columnsOf(4)))
    expect(read(counted)).toContain("4 columns are not imported")
    expect(read(counted)).not.toContain("Extra 1")
  })
)

// Breaks when the Review's summary goes on naming columns that are counted beside it.
it("the Review's summary names three columns and leaves four to the count", () => {
  const summary = (count: number) =>
    summarySentences({
      reader: englishWords,
      counts: { rows: 201, fileRows: 201 },
      fixedCells: 20,
      unusedColumns: columnsOf(count)
    })
  expect(summary(3)).toHaveLength(5)
  expect(summary(4)).toEqual(["201 rows read", "20 values fixed automatically"])
})
