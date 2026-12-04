import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as ReactDOMServer from "react-dom/server"

import { DataTable, DataTableFootCell, DataTableRow, DataTableSubhead } from "./DataTable.component.tsx"
import { DataTableTotal } from "./DataTableTotal.component.tsx"

const nameColumn = { id: "name", width: 200, pin: "Start", offset: 0 } as const
const costColumn = { id: "unitCost", width: 120, pin: "None", offset: 0 } as const

const total = (chosen: O.Option<"Sum">, result: string | null, twoLines = O.isSome(chosen)) =>
  ReactDOMServer.renderToStaticMarkup(
    <DataTableTotal
      label="Unit cost"
      offered={["Count", "Filled", "Sum"]}
      chosen={chosen}
      result={result}
      end
      twoLines={twoLines}
      onChoose={() => undefined}
    />
  )

describe("the totals row and the coverage line in the frame", () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    <DataTable
      label="Items"
      toolbar={null}
      columns={[nameColumn, costColumn]}
      head={null}
      subhead={
        <>
          <DataTableSubhead column={nameColumn} end={false}>
            155 of 155
          </DataTableSubhead>
          <DataTableSubhead column={costColumn} end>
            110 of 155
          </DataTableSubhead>
        </>
      }
      foot={
        <>
          <DataTableFootCell column={nameColumn}>155 items</DataTableFootCell>
          <DataTableFootCell column={costColumn}>{null}</DataTableFootCell>
        </>
      }
    >
      <DataTableRow>{null}</DataTableRow>
    </DataTable>
  )

  it("holds the totals row at the foot over a hairline, with no colour of its own", () => {
    expect(html).toContain("<tfoot")
    expect(html).toContain("sticky bottom-0 z-30")
    expect(html).toContain("shadow-[inset_0_1px_0_var(--border)]")
    expect(html).toContain("bg-background font-normal")
    expect(html).not.toContain("bg-muted/50 font-medium")
    expect(html).toContain("155 items")
    expect(html).toContain("[&amp;:has(tfoot)]:scroll-pb-10")
    // Two lines high once a calculation is chosen: the rows scrolled to stay clear of it.
    expect(html).toContain("[&amp;:has(tfoot_[data-lines=two])]:scroll-pb-14")
    expect(html).toContain("align-bottom")
  })

  it("draws the coverage line as a second heading row, its figures at the column's end", () => {
    expect(Str.split(html, "<tr").length - 1).toBe(4)
    expect(html).toContain("110 of 155")
    expect(html).toContain("h-6 py-0 text-xs tabular-nums text-end")
  })

  it("names the calculation on its own line above its result, and offers Calculate only on hover when nothing is chosen", () => {
    const chosen = total(O.some("Sum"), "$20,580.0011")
    expect(chosen).toContain('aria-label="Calculation under Unit cost: Sum"')
    expect(chosen).toContain('title="Sum"')
    // The name always shows, in the quiet small text, on the line above the number; the number is lined up with its
    // column, never cut short.
    expect(chosen).toMatch(/<span[^>]*text-xs[^>]*text-muted-foreground[^>]*>Sum<\/span><span[^>]*whitespace-nowrap[^>]*>\$20,580\.0011<\/span>/)
    expect(chosen).toContain("flex-col")
    expect(chosen).toContain("items-end text-end")
    expect(chosen).toContain('data-lines="two"')
    expect(chosen).toContain("min-h-13")
    expect(chosen).not.toContain("flex-row-reverse")
    const none = total(O.none(), null)
    expect(none).toContain("opacity-0 group-hover/total:opacity-100")
    expect(none).toContain("Calculate")
    expect(none).toContain('data-lines="one"')
    expect(none).toContain("min-h-9")
    // A cell with nothing chosen in a row where another is: two lines high, its words on the lower line.
    const beside = total(O.none(), "155 items", true)
    expect(beside).toContain('data-lines="two"')
    expect(beside).toContain("justify-end")
    expect(beside).toContain("155 items")
  })
})
