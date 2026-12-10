import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as ReactDOMServer from "react-dom/server"

import { DataTable, DataTableFootCell, DataTableRow, DataTableSubhead } from "@inventory/data-table/DataTable.component"
import { DataTableTotal } from "@inventory/data-table/DataTableTotal.component"
import { isTagAmong, readTrimmed } from "@inventory/data-table/Text.rules"

const nameColumn = { id: "name", width: 200, pin: "Start", offset: 0 } as const
const costColumn = { id: "unitCost", width: 120, pin: "None", offset: 0 } as const

const total: {
  (result: O.Option<string>, twoLines: boolean): (chosen: O.Option<"Sum">) => string
  (chosen: O.Option<"Sum">, result: O.Option<string>, twoLines: boolean): string
} = dual(3, (chosen: O.Option<"Sum">, result: O.Option<string>, twoLines: boolean): string =>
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
)

// What a person reads in a cell, in the order it is drawn: each element's own text, one entry each, leaving out any
// element hidden from sight (screen-reader-only, hidden, invisible, fully transparent, or aria-hidden) and all it holds.
const hiddenClass = /(?:^|\s)(?:sr-only|hidden|invisible|opacity-0)(?:\s|$)/
const voidTags = ["AREA", "BR", "COL", "HR", "IMG", "INPUT", "META", "PATH", "WBR"]
const readTokens = (tokens: ReadonlyArray<string>): ReadonlyArray<string> => {
  const [, read] = A.mapAccum(tokens, A.empty<boolean>(), (stack, token) => {
    if (Str.startsWith("</")(token)) return [A.dropRight(stack, 1), O.none<string>()]
    if (Str.startsWith("<")(token)) {
      const tag = pipe(token, Str.slice(1), Str.split(/[\s/>]/), A.headNonEmpty)
      if (Str.endsWith("/>")(token) || isTagAmong(tag, voidTags)) return [stack, O.none<string>()]
      const className = O.fromNullishOr(/class="([^"]*)"/.exec(token)).pipe(O.flatMap(A.get(1)))
      const hidden =
        O.exists(className, (named) => hiddenClass.test(named)) || Str.includes('aria-hidden="true"')(token)
      return [A.append(stack, hidden), O.none<string>()]
    }
    const text = O.filter(readTrimmed(pipe(token, Str.replaceAll("&amp;", "&"))), Str.isNonEmpty)
    return [stack, A.some(stack, (hidden) => hidden) ? O.none<string>() : text]
  })
  return A.getSomes(read)
}
const readText = (html: string): ReadonlyArray<string> =>
  O.match(Str.match(/<[^>]+>|[^<]+/g)(html), { onNone: () => [], onSome: readTokens })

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
      <DataTableRow line="item:a">{null}</DataTableRow>
    </DataTable>
  )

  it("holds the totals row at the foot over a hairline, with no colour of its own", () => {
    expect(html).toContain("<tfoot")
    expect(html).toContain("sticky bottom-0 z-30")
    expect(html).toContain("shadow-[inset_0_1px_0_var(--border)]")
    expect(html).toContain("bg-background font-normal")
    expect(html).not.toContain("bg-muted/50 font-medium")
    expect(html).toContain("155 items")
  })

  it("draws the coverage line as a second heading row, its figures at the column's end", () => {
    expect(Str.split(html, "<tr").length - 1).toBe(4)
    expect(html).toContain("110 of 155")
    expect(html).toContain("h-6 py-0 text-xs tabular-nums")
    expect(html).toMatch(/<th[^>]*class="[^"]*text-end[^"]*"[^>]*>110 of 155/)
  })

  it("names the calculation on its own line above its result, and offers Calculate only on hover when nothing is chosen", () => {
    const chosen = total(O.some("Sum"), O.some("$20,580.0011"), true)
    expect(chosen).toContain('aria-label="Calculation under Unit cost: Sum"')
    expect(chosen).toContain('title="Sum"')
    // The name always shows, read first and whole, then the number, each its own line of text.
    expect(readText(chosen)).toEqual(["Sum", "$20,580.0011"])
    expect(chosen).toContain('data-lines="two"')
    // With nothing chosen and nothing to say, the cell reads nothing until hovered or focused.
    const none = total(O.none(), O.none(), false)
    expect(readText(none)).toEqual([])
    expect(none).toContain("Calculate")
    expect(none).toContain('data-lines="one"')
    // A cell with nothing chosen in a row where another is: two lines high, its words alone.
    const beside = total(O.none(), O.some("155 items"), true)
    expect(beside).toContain('data-lines="two"')
    expect(readText(beside)).toEqual(["155 items"])
  })

  it("reads no name when the name is hidden from sight", () => {
    // The helper's own check: a name that were drawn screen-reader-only would not pass the test above.
    expect(readText('<button><span class="sr-only">Sum</span><span>$1.00</span></button>')).toEqual(["$1.00"])
    expect(readText('<button><span class="block">Sum</span><span>$1.00</span></button>')).toEqual(["Sum", "$1.00"])
  })
})
