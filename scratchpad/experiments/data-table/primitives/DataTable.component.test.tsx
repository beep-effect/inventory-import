import { describe, expect, it } from "@effect/vitest"

import * as ReactDOMServer from "react-dom/server"

import { DataTable, DataTableCell, DataTableEmpty, DataTableHead, DataTableRow } from "./DataTable.component.tsx"
import { DataTableColumnHeader } from "./DataTableColumnHeader.component.tsx"

const header = (sorted: "Asc" | "Desc" | "None", canSort = true, canHide = true) =>
  ReactDOMServer.renderToStaticMarkup(
    <DataTableColumnHeader
      label="Qty on hand"
      sorted={sorted}
      canSort={canSort}
      canHide={canHide}
      onSort={() => undefined}
      onHide={() => undefined}
      className="justify-end"
    />
  )

describe("today's frame, carried", () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    <DataTable
      label="Items"
      toolbar={<div>toolbar</div>}
      columns={[
        ["name", 200],
        ["sku", 104]
      ]}
      head={
        <>
          <DataTableHead width={200} sort="ascending">
            Name
          </DataTableHead>
          <DataTableHead width={104} sort={undefined}>
            SKU
          </DataTableHead>
        </>
      }
    >
      <DataTableRow>
        <DataTableCell width={200} refused={false}>
          Washer
        </DataTableCell>
        <DataTableCell width={104} refused>
          Missing
        </DataTableCell>
      </DataTableRow>
    </DataTable>
  )

  it("names the table, fixes its width to its columns and holds the heading row at the top", () => {
    expect(html).toContain('aria-label="Items"')
    expect(html).toContain("min-width:304px")
    expect(html).toContain("sticky top-0 z-30")
    expect(html).toContain('aria-sort="ascending"')
  })

  it("gives each cell its column's width and today's classes, a refused one tinted", () => {
    expect(html).toContain('[&amp;&gt;[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)] overflow-hidden" style="position:relative;width:200px">Washer')
    expect(html).toContain("bg-danger text-danger-foreground")
    expect(html).toContain("width:104px")
  })

  it("says why there are no rows across every column", () => {
    const empty = ReactDOMServer.renderToStaticMarkup(<DataTableEmpty columns={9}>No items match these filters.</DataTableEmpty>)
    expect(empty).toContain('colSpan="9"')
    expect(empty).toContain("No items match these filters.")
  })
})

describe("today's heading, carried", () => {
  it("marks the column's direction, or both when it is not sorted", () => {
    expect(header("Asc")).toContain("lucide-chevron-up")
    expect(header("Desc")).toContain("lucide-chevron-down")
    expect(header("None")).toContain("lucide-chevrons-up-down")
  })

  it("is its label alone when it can neither sort nor hide", () => {
    expect(header("None", false, false)).toBe('<div class="truncate justify-end">Qty on hand</div>')
  })
})
