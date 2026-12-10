import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { GroupedValue } from "@beep/table-schema/Group"

import { DataTableGroupRow, DataTableGroupToggle } from "@inventory/data-table/DataTable.component"
import { DataTableCards } from "@inventory/data-table/DataTableCards.component"
import { DataTableGroupMenu } from "@inventory/data-table/DataTableGroupMenu.component"
import { withFormat } from "@inventory/data-table/FormatChoice.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { drawKey } from "@inventory/data-table/GroupHeading.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
import { Table, TableBody } from "@inventory/ui/components/table"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { itemsTable } from "../../DataTable.data.tsx"

// What a drawn cell reads, its tags left out: a plain-text cell carries its text on hover too.
// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const textOf = (element: React.ReactElement): string =>
  Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))

const nameColumn = { id: "name", width: 200, pin: "Start", offset: 0 } as const
const costColumn = { id: "unitCost", width: 120, pin: "None", offset: 0 } as const

const toggle = (open: boolean) => (
  <DataTableGroupToggle label="Category" value="Packaging" count="28 items" open={open} onToggle={() => undefined} />
)

const columns = Result.getOrThrow(itemsTable).columns
const columnNamed = (name: string) => O.getOrThrow(A.findFirst(columns, (column) => column.property.name === name))
const keyText: {
  (key: GroupedValue): (name: string) => string
  (name: string, key: GroupedValue): string
} = dual(2, (name: string, key: GroupedValue) =>
  Drawn.$match(drawKey(columnNamed(name), key, reading), {
    Blank: () => "BLANK",
    Missing: () => "MISSING",
    Shown: ({ element }) => textOf(element),
    Mismatch: () => "MISMATCH",
    Refused: () => "REFUSED"
  })
)

describe("a group's row, its button and its heading", () => {
  it("is a button that says whether the group is open, with its column, value and count", () => {
    const open = ReactDOMServer.renderToStaticMarkup(toggle(true))
    expect(open).toContain('aria-expanded="true"')
    expect(open).toContain("Category: ")
    expect(open).toContain("Packaging")
    expect(open).toContain("· 28 items")
    expect(ReactDOMServer.renderToStaticMarkup(toggle(false))).toContain('aria-expanded="false"')
  })

  it("puts the button in the first column, a step in a level, and each subtotal under its column", () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <Table>
        <TableBody>
          <DataTableGroupRow
            line="group:packaging"
            open
            columns={[nameColumn, costColumn]}
            depth={1}
            titleAt={TitlePlace.cases.Drawn.make({ at: 0 })}
            toggle={toggle(true)}
            cells={[null, "$205.67"]}
            end={[false, true]}
          />
        </TableBody>
      </Table>
    )
    expect(html).toContain("--group-indent:1rem")
    expect(html).toContain("ps-(--group-indent)")
    // One stop for the keys: the row names its line and whether it is open, and its button is what focus goes to.
    expect(html).toContain('data-grid-line="group:packaging" data-grid-kind="Group" data-grid-open="true"')
    expect(html).toContain('tabindex="-1" data-grid-target=""')
    expect(html).toContain("$205.67")
    expect(A.length(Str.split(html, "<td"))).toBe(3)
  })

  it("lets the button's value give way before the first column's subtotal is cut", () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <Table>
        <TableBody>
          <DataTableGroupRow
            line="group:packaging"
            open
            columns={[nameColumn, costColumn]}
            depth={0}
            titleAt={TitlePlace.cases.Drawn.make({ at: 0 })}
            toggle={toggle(true)}
            cells={["155 items", null]}
            end={[false, true]}
          />
        </TableBody>
      </Table>
    )
    // The button may shrink (its value truncates); the subtotal may not.
    expect(html).not.toContain("inline-flex shrink-0")
    expect(html).toContain('<span class="shrink-0 tabular-nums">155 items</span>')
  })

  it("puts the button under the title column wherever it is drawn, the cells before it holding their subtotals", () => {
    const activeColumn = { id: "isActive", width: 122, pin: "None", offset: 0 } as const
    const html = ReactDOMServer.renderToStaticMarkup(
      <Table>
        <TableBody>
          <DataTableGroupRow
            line="group:packaging"
            open
            columns={[activeColumn, { ...nameColumn, pin: "None" }, costColumn]}
            depth={0}
            titleAt={TitlePlace.cases.Drawn.make({ at: 1 })}
            toggle={toggle(true)}
            cells={[null, null, "$205.67"]}
            end={[false, false, true]}
          />
        </TableBody>
      </Table>
    )
    const cells = A.drop(Str.split(html, "<td"), 1)
    expect(A.map(cells, Str.includes("aria-expanded"))).toEqual([false, true, false])
    expect(cells[0]).toContain('data-grid-column="isActive"')
    expect(cells[1]).toContain("Packaging")
    expect(cells[2]).toContain("$205.67")
  })

  it("draws the value with no row, as the column's cell draws it", () => {
    const value = (operand: string) => GroupedValue.cases.Value.make({ value: operand, unit: O.none() })
    // A code in its owner's words, a quantity in its group's unit, a day as written, Not set blank.
    expect(keyText("category", value("RawMaterials"))).toBe("raw-materials")
    expect(keyText("quantityOnHand", GroupedValue.cases.Value.make({ value: 3911, unit: O.some("BX") }))).toContain(
      "3,911 BX"
    )
    expect(keyText("firstReceivedOn", value("2019-01-02"))).toContain("2019-01-02")
    expect(keyText("firstReceivedOn", GroupedValue.cases.NotSet.make({}))).toBe("BLANK")
    expect(keyText("category", value("Foo"))).toBe("MISMATCH")
  })

  it("names a group's unit whatever format is chosen, so 0 BX and 0 EA never read the same", () => {
    const plain = withFormat(columnNamed("quantityOnHand"), O.some(FormatChoiceId.make("Number.Standard")))
    const heading = (unit: string) =>
      Drawn.$match(drawKey(plain, GroupedValue.cases.Value.make({ value: 0, unit: O.some(unit) }), reading), {
        Blank: () => "BLANK",
        Missing: () => "MISSING",
        Shown: ({ element }) => textOf(element),
        Mismatch: () => "MISMATCH",
        Refused: () => "REFUSED"
      })
    expect([heading("BX"), heading("EA")]).toEqual(["0 BX", "0 EA"])
    // The column's own format reads the unit already: it is not said twice.
    expect(keyText("quantityOnHand", GroupedValue.cases.Value.make({ value: 0, unit: O.some("BX") }))).toBe("0 BX")
  })

  it("puts a group's heading above its cards, a step in a level", () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <DataTableCards
        label="Items"
        empty="No items"
        rows={[
          { key: "group:Packaging", depth: 0, heading: toggle(true) },
          { key: "1", heading: "Box", lines: [] },
          { key: "group:Packaging\u001fBX", depth: 1, heading: toggle(false) }
        ]}
      />
    )
    expect(A.length(Str.split(html, 'aria-expanded="true"'))).toBe(2)
    expect(html).toContain("calc(1rem + 0.75rem)")
    expect(html).toContain("Box")
  })

  it("lists no grouping as the sort menu lists no sorting", () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <TooltipProvider>
        <DataTableGroupMenu columns={[{ id: "category", label: "Category" }]} keys={[]} onChange={() => undefined} />
      </TooltipProvider>
    )
    // The Group control shows only its icon while the rows are ungrouped.
    expect(html).toContain('aria-label="Group"')
    expect(html).toContain("size-9")
    expect(html).not.toContain("</svg>Group")
    const grouped = ReactDOMServer.renderToStaticMarkup(
      <TooltipProvider>
        <DataTableGroupMenu
          columns={[{ id: "category", label: "Category" }]}
          keys={["category"]}
          onChange={() => undefined}
        />
      </TooltipProvider>
    )
    // Grouped, it widens to its name, and the badge counts the columns grouping the rows.
    expect(grouped).toContain("</svg>Group")
    expect(grouped).toContain(">1<")
  })
})
