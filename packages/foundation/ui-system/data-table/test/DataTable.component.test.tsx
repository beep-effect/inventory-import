import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as ReactDOMServer from "react-dom/server"

import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableRow
} from "@inventory/data-table/DataTable.component"
import { scrollPadding } from "@inventory/data-table/DataTable.rules"
import { DataTableColumnHeader } from "@inventory/data-table/DataTableColumnHeader.component"
import { marksAnEdit } from "@inventory/data-table/Definition.rules"

const header = (shown: {
  readonly sorted: "Asc" | "Desc" | "None"
  readonly canSort: boolean
  readonly canHide: boolean
}) =>
  ReactDOMServer.renderToStaticMarkup(
    <DataTableColumnHeader
      label="Qty on hand"
      sorted={shown.sorted}
      canSort={shown.canSort}
      canHide={shown.canHide}
      onSort={() => undefined}
      onHide={() => undefined}
      className="justify-end"
    />
  )

const nameColumn = { id: "name", width: 200, pin: "Start", offset: 0 } as const
const skuColumn = { id: "sku", width: 104, pin: "None", offset: 0 } as const

describe("today's frame, carried", () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    <DataTable
      label="Items"
      toolbar={<div>toolbar</div>}
      columns={[nameColumn, skuColumn]}
      head={
        <>
          <DataTableHead column={nameColumn} sort="ascending">
            Name
          </DataTableHead>
          <DataTableHead column={skuColumn} sort={undefined}>
            SKU
          </DataTableHead>
        </>
      }
    >
      <DataTableRow line="item:washer">
        <DataTableCell column={nameColumn} refused={false}>
          Washer
        </DataTableCell>
        <DataTableCell column={skuColumn} refused>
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
    expect(html).toContain(
      'overflow-hidden bg-danger text-danger-foreground" style="position:relative;width:104px" tabindex="-1" data-grid-column="sku">Missing'
    )
  })

  it("holds a pinned column at its edge over the row's background, as today's pinning does", () => {
    expect(html).toContain(
      "overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))]"
    )
    expect(html).toContain(
      'style="inset-inline-start:0px;position:sticky;width:200px;z-index:20" data-pin="start" tabindex="-1" data-grid-column="name">Washer'
    )
    // A column held nowhere carries no mark; the held ones' trailing edge is drawn only while the region is scrolled.
    expect(html).toContain('style="position:relative;width:104px" tabindex="-1" data-grid-column="sku">Missing')
    expect(html).toContain("[data-scrolled]_tbody_[data-pin=start]:not(:has(+[data-pin=start]))]:shadow-")
  })

  it("marks each row with its line and each cell with its column, makes no cell a Tab stop of its own and adds no role to a table that reads", () => {
    expect(html).toContain('data-grid-line="heading" data-grid-kind="Heading"')
    expect(html).toContain('data-grid-line="item:washer" data-grid-kind="Item"')
    expect(A.length(Str.split(html, 'data-grid-column="'))).toBe(5)
    // The grid's one stop is set by the region once the table is drawn; the markup holds none.
    expect(html).not.toContain('tabindex="0"')
    expect(html).not.toMatch(/role="(grid|row|gridcell|columnheader|rowheader)"/)
  })

  it("is a plain table when its definition marks no column to edit", () => {
    expect(html).toMatch(/<table[^>]*aria-label="Items"/)
    expect(html).not.toContain('role="grid"')
  })

  it("is an ARIA grid when its definition marks a column to edit, and keeps its arrow keys' marks", () => {
    const grid = ReactDOMServer.renderToStaticMarkup(
      <DataTable
        label="Items"
        toolbar={null}
        columns={[nameColumn, skuColumn]}
        head={
          <DataTableHead column={nameColumn} sort={undefined}>
            Name
          </DataTableHead>
        }
        grid={marksAnEdit([{ access: "Reads" }, { access: "Edits" }])}
      >
        <DataTableRow line="item:washer">
          <DataTableCell column={nameColumn} refused={false}>
            Washer
          </DataTableCell>
        </DataTableRow>
      </DataTable>
    )
    expect(grid).toMatch(/<table[^>]*role="grid"[^>]*aria-label="Items"/)
    expect(grid).toContain('data-grid-line="item:washer" data-grid-kind="Item"')
    expect(grid).toContain('data-grid-column="name"')
  })

  it("marks an edit only where a column of the definition edits", () => {
    expect(marksAnEdit([{ access: "Reads" }, { access: "Reads" }])).toBe(false)
    expect(marksAnEdit([])).toBe(false)
    expect(marksAnEdit([{ access: "Reads" }, { access: "Edits" }])).toBe(true)
  })

  it("pads the scrolling region by the held columns' widths, so a cell scrolled into view is never under them", () => {
    const blanks = { id: "blanks", width: 88, pin: "End", offset: 0 } as const
    expect(scrollPadding([nameColumn, skuColumn, blanks])).toEqual({
      scrollPaddingInlineStart: "200px",
      scrollPaddingInlineEnd: "88px"
    })
    expect(html).toContain("scroll-padding-inline-start:200px;scroll-padding-inline-end:0px")
  })

  it("says why there are no rows across every column", () => {
    const empty = ReactDOMServer.renderToStaticMarkup(
      <DataTableEmpty columns={9}>No items match these filters.</DataTableEmpty>
    )
    expect(empty).toContain('colSpan="9"')
    expect(empty).toContain("No items match these filters.")
  })
})

describe("today's heading, carried", () => {
  it("marks the column's direction, or both when it is not sorted", () => {
    expect(header({ sorted: "Asc", canSort: true, canHide: true })).toContain("lucide-chevron-up")
    expect(header({ sorted: "Desc", canSort: true, canHide: true })).toContain("lucide-chevron-down")
    expect(header({ sorted: "None", canSort: true, canHide: true })).toContain("lucide-chevrons-up-down")
  })

  it("is its label alone when it can neither sort nor hide", () => {
    expect(header({ sorted: "None", canSort: false, canHide: false })).toBe(
      '<div class="truncate justify-end">Qty on hand</div>'
    )
  })

  it("gains its menu when it can change its format, even if it can neither sort nor hide", () => {
    const formats = (options: ReadonlyArray<{ readonly id: string; readonly words: string }>) =>
      ReactDOMServer.renderToStaticMarkup(
        <DataTableColumnHeader
          label="Active"
          sorted="None"
          canSort={false}
          canHide={false}
          onSort={() => undefined}
          onHide={() => undefined}
          formats={{
            options: A.map(options, (option) => ({ ...option, preview: O.none() })),
            chosen: O.none(),
            defaultPreview: O.none(),
            onChoose: () => undefined
          }}
        />
      )
    expect(formats([])).toBe('<div class="truncate">Active</div>')
    expect(formats([{ id: "Boolean.Words", words: "On or Off" }])).toContain('aria-haspopup="menu"')
  })

  it("gives a plain heading the others' arrow when Format or Group by applies, and keeps it a label when neither does", () => {
    const plain: {
      (options: ReadonlyArray<{ readonly id: string; readonly words: string }>): (grouping: boolean) => string
      (grouping: boolean, options: ReadonlyArray<{ readonly id: string; readonly words: string }>): string
    } = dual(2, (grouping: boolean, options: ReadonlyArray<{ readonly id: string; readonly words: string }>): string =>
      ReactDOMServer.renderToStaticMarkup(
        <DataTableColumnHeader
          label="Active"
          plain
          sorted="None"
          canSort
          canHide
          onSort={() => undefined}
          onHide={() => undefined}
          formats={{
            options: A.map(options, (option) => ({ ...option, preview: O.none() })),
            chosen: O.none(),
            defaultPreview: O.none(),
            onChoose: () => undefined
          }}
          {...(grouping ? { grouping: { grouped: false, onToggle: () => undefined } } : {})}
        />
      )
    )
    const sortable = ReactDOMServer.renderToStaticMarkup(
      <DataTableColumnHeader
        label="Active"
        sorted="None"
        canSort
        canHide
        onSort={() => undefined}
        onHide={() => undefined}
      />
    )
    // The same trigger, classes and arrow as a heading that sorts.
    expect(plain(true, [{ id: "Boolean.Words", words: "On or Off" }])).toBe(sortable)
    expect(plain(false, [{ id: "Boolean.Words", words: "On or Off" }])).toContain("lucide-chevrons-up-down")
    expect(plain(true, [])).toContain("lucide-chevrons-up-down")
    expect(plain(false, [])).toBe('<div class="truncate">Active</div>')
  })
})

describe("a heading's resize handle", () => {
  const resize = {
    label: "Unit cost",
    width: 104,
    range: [48, 800] as const,
    onStart: dual(2, (_x: number, _frame: number): void => undefined),
    onMove: () => undefined,
    onStep: () => undefined,
    onEnd: () => undefined,
    onReset: () => undefined
  }
  const html = ReactDOMServer.renderToStaticMarkup(
    <DataTableHead column={skuColumn} sort={undefined} resize={resize}>
      Unit cost
    </DataTableHead>
  )

  it("is a separator named for its column, its width said as its value, and no Tab stop", () => {
    expect(html).toContain('role="separator"')
    expect(html).toContain('aria-label="Resize Unit cost"')
    expect(html).toContain('aria-valuenow="104"')
    expect(html).toContain('aria-valuetext="104 pixels"')
    expect(html).toContain('aria-valuemin="48"')
    expect(html).toContain('aria-valuemax="800"')
    expect(html).toContain('tabindex="-1"')
  })

  it("is not drawn at rest, only while hovered, focused or dragged", () => {
    expect(html).toMatch(/class="[^"]*\bopacity-0\b[^"]*hover:opacity-100[^"]*focus-visible:opacity-100[^"]*"/)
  })

  it("is absent from a heading the view does not size", () => {
    const plain = ReactDOMServer.renderToStaticMarkup(
      <DataTableHead column={skuColumn} sort={undefined}>
        Blanks
      </DataTableHead>
    )
    expect(plain).not.toContain("separator")
  })
})

describe("a long body", () => {
  // A body of `count` item rows, drawn by the frame from its lines.
  const body = (count: number) =>
    ReactDOMServer.renderToStaticMarkup(
      <DataTable
        label="Items"
        toolbar={null}
        columns={[nameColumn, skuColumn]}
        head={
          <DataTableHead column={nameColumn} sort={undefined}>
            Name
          </DataTableHead>
        }
        foot={
          <DataTableCell column={nameColumn} refused={false}>
            total
          </DataTableCell>
        }
        lines={{
          count,
          kindOf: () => "Item",
          keyOf: (index) => `item:${index}`,
          openOf: () => false,
          draw: dual(2, (index: number, rowIndex: number | undefined): React.ReactNode => (
            <DataTableRow key={index} line={`item:${index}`} rowIndex={rowIndex}>
              <DataTableCell column={nameColumn} refused={false}>{`row ${index}`}</DataTableCell>
            </DataTableRow>
          ))
        }}
      />
    )
  const count: {
    (text: string): (html: string) => number
    (html: string, text: string): number
  } = dual(2, (html: string, text: string): number => Str.split(html, text).length - 1)

  it("draws every row of 500 or fewer, with no spacer, row count or row index", () => {
    const html = body(155)
    expect(count(html, 'data-grid-kind="Item"')).toBe(155)
    expect(html).not.toContain("aria-rowcount")
    expect(html).not.toContain("aria-rowindex")
    expect(html).not.toContain('aria-hidden="true"')
    expect(html).not.toContain("overflow-anchor")
    expect(count(body(500), 'data-grid-kind="Item"')).toBe(500)
  })

  it("draws the rows near the top of 2,000 and a spacer for the rest, each row saying its place", () => {
    const html = body(2_000)
    // The view before it is measured: 1,200 pixels of 37-pixel rows (33 rows) and ten more.
    expect(count(html, 'data-grid-kind="Item"')).toBe(43)
    expect(html).toContain('aria-rowcount="2002"')
    expect(html).toContain('aria-rowindex="1"')
    expect(html).toContain('aria-rowindex="2"')
    expect(html).toContain("row 42")
    expect(html).not.toContain("row 43")
    expect(html).toContain('aria-rowindex="2002"')
    // One spacer below, as tall as the rows left out, hidden from a screen reader.
    expect(count(html, 'aria-hidden="true"')).toBe(1)
    expect(html).toContain(`height:${(2_000 - 43) * 37}px`)
    expect(html).toContain("[overflow-anchor:none]")
  })
})
