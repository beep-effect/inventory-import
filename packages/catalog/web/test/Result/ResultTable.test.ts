/**
 * Two cells of the Result step's table as a person reads them: a value of the file, or "Not set" where the file left
 * it empty or wrote only spaces, and where a row stands, in its status word and its tone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ResultTableOutcome, ResultTableText } from "@inventory/catalog-web/Result/ResultTable.component"
import { columns } from "@inventory/catalog-web/Result/ResultTable.data"
import { Code } from "@inventory/ui/Code.component"
import { NotSet } from "@inventory/ui/NotSet.component"
import type { Tone } from "@inventory/ui/StatusPill.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"

const markup = (element: React.ReactElement) => ReactDOMServer.renderToStaticMarkup(element)

describe("a value of the file in the result's table", () => {
  it("is the value as the file wrote it, spaces kept", () => {
    expect(markup(React.createElement(ResultTableText, { value: "Hex Bolt" }))).toBe("Hex Bolt")
    expect(markup(React.createElement(ResultTableText, { value: " Hex Bolt " }))).toBe(" Hex Bolt ")
  })

  it("is Not set where the file left it empty or wrote only spaces", () => {
    const notSet = markup(React.createElement(NotSet))
    expect(notSet).toBe('<span class="text-muted-foreground">Not set</span>')
    expect(markup(React.createElement(ResultTableText, { value: "" }))).toBe(notSet)
    expect(markup(React.createElement(ResultTableText, { value: "   " }))).toBe(notSet)
  })
})

describe("where a row stands in the result's table", () => {
  const pills: ReadonlyArray<readonly [OutcomeKind, Tone, string]> = [
    ["Created", "Success", "Imported"],
    ["Updated", "Success", "Updated"],
    ["Already", "Neutral", "Already there"],
    ["NotImported", "Danger", "Not imported"],
    ["TakenBack", "Outline", "Taken back"]
  ]

  it("is the outcome's word in the outcome's tone", () => {
    A.forEach(pills, ([outcome, tone, words]) => {
      expect(markup(React.createElement(ResultTableOutcome, { outcome }))).toBe(
        markup(React.createElement(StatusPill, { tone, children: words }))
      )
    })
  })
})

it("shows the name, outcome, reason, SKU and row through the table's columns", () => {
  const row = RowOutcome.cases.Already.make({
    rowNumber: 8,
    part: O.some(2),
    sku: "BOLT",
    name: "Hex bolt",
    reason: OutcomeReason.cases.AsWritten.make({ text: "Already stored." })
  })
  expect(A.map(columns, (column) => [column.label, ReactDOMServer.renderToStaticMarkup(column.cell(row))])).toEqual([
    ["Name", "Hex bolt"],
    ["Status", markup(React.createElement(StatusPill, { tone: "Neutral", children: "Already there" }))],
    ["Reason", "Already stored."],
    ["SKU", markup(React.createElement(Code, { children: "BOLT" }))],
    ["Row", "8 · 2"]
  ])
})
