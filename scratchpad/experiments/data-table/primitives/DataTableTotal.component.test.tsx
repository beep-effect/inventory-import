import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as ReactDOMServer from "react-dom/server"

import { DataTable, DataTableFootCell, DataTableRow, DataTableSubhead } from "./DataTable.component.tsx"
import { DataTableTotal } from "./DataTableTotal.component.tsx"

const nameColumn = { id: "name", width: 200, pin: "Start", offset: 0 } as const
const costColumn = { id: "unitCost", width: 120, pin: "None", offset: 0 } as const

const total = (chosen: O.Option<"Sum">, result: string | null) =>
  ReactDOMServer.renderToStaticMarkup(
    <DataTableTotal
      label="Unit cost"
      offered={["Count", "Filled", "Sum"]}
      chosen={chosen}
      result={result}
      end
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
  })

  it("draws the coverage line as a second heading row, its figures at the column's end", () => {
    expect(Str.split(html, "<tr").length - 1).toBe(4)
    expect(html).toContain("110 of 155")
    expect(html).toContain("h-6 py-0 text-xs tabular-nums text-end")
  })

  it("names the calculation before its result, and offers Calculate only on hover when nothing is chosen", () => {
    const chosen = total(O.some("Sum"), "$20,580.0011")
    expect(chosen).toContain('aria-label="Calculation under Unit cost: Sum"')
    expect(chosen).toContain(">Sum</span>")
    expect(chosen).toContain("$20,580.0011")
    // The name is whole or not drawn: on one line, it wraps out of sight before it is cut ("S…"), and says itself on
    // hover; the number comes first in the source so it keeps the line.
    expect(chosen).toContain("flex-row-reverse flex-wrap")
    expect(chosen).toContain("flex h-5 w-full")
    expect(chosen).toContain("gap-x-1.5 overflow-hidden")
    expect(chosen).toContain('title="Sum"')
    expect(chosen).not.toContain("truncate text-xs")
    expect(chosen).toMatch(/\$20,580\.0011<\/span><span[^>]*>Sum<\/span>/)
    const none = total(O.none(), null)
    expect(none).toContain("opacity-0 group-hover/total:opacity-100")
    expect(none).toContain("Calculate")
  })
})
