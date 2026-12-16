/**
 * Result's table, read from the annotation on its row (`ResultRow`): cells as a person reads them, definition check
 * with no problem, opening columns and order, read-only guarantee, and projection from stored `RowOutcome` rows.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { importWords } from "@inventory/catalog-web/Import/ImportWords.data"
import { resultBindingOf, resultRowOf } from "@inventory/catalog-web/Result/ResultTable.atoms"
import { ResultTableOutcome, ResultTableText } from "@inventory/catalog-web/Result/ResultTable.component"
import {
  resultDefinition,
  resultKit,
  resultMetadata,
  resultTable
} from "@inventory/catalog-web/Result/ResultTable.data"
import { checkDefinition, marksAnEdit } from "@inventory/data-table/Definition.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { Code } from "@inventory/ui/Code.component"
import { NotSet } from "@inventory/ui/NotSet.component"
import type { Tone } from "@inventory/ui/StatusPill.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"

vi.mock("@inventory/ui/components/toast", () => ({ toast: {}, Toaster: () => null }))
vi.mock("@ui-sdk/react/toast", () => ({ toast: {} }))

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/imports/imp_1", search: "" } })
  )
})

const markup = (element: React.ReactElement) => ReactDOMServer.renderToStaticMarkup(element)

const drawnMarkup = (drawn: Drawn): string =>
  Drawn.$match(drawn, {
    Shown: ({ element }) => markup(element),
    Blank: () => "",
    Missing: () => "",
    Mismatch: () => "",
    Refused: () => ""
  })

type CheckFailure =
  | Result.Result.Failure<typeof resultDefinition>
  | Result.Result.Failure<typeof resultMetadata>
  | Result.Result.Failure<ReturnType<typeof checkDefinition>>
type TableFailure = Result.Result.Failure<typeof resultTable>

const english = readerSettings(DateTime.makeUnsafe("2026-12-10T00:00:00.000Z"), readerTags.english)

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

  it("keeps the import words visible with the original theme tokens", () => {
    const tokens = {
      Created: "bg-success text-success-foreground",
      Updated: "bg-success text-success-foreground",
      Already: "bg-secondary text-secondary-foreground",
      NotImported: "bg-danger text-danger-foreground",
      TakenBack: "border border-input bg-transparent text-foreground"
    } satisfies R.ReadonlyRecord<OutcomeKind, string>
    A.forEach(pills, ([outcome]) => {
      const html = markup(React.createElement(ResultTableOutcome, { outcome }))
      expect(html).toContain(tokens[outcome])
      expect(html).toContain(`>${importWords[outcome]}</span>`)
      expect(html).not.toContain("aria-hidden")
    })
  })

  it("is the outcome's word in the outcome's tone", () => {
    A.forEach(pills, ([outcome, tone, words]) => {
      expect(markup(React.createElement(ResultTableOutcome, { outcome }))).toBe(
        markup(React.createElement(StatusPill, { tone, children: words }))
      )
    })
  })
})

describe("Result's table, read from the annotation on its row", () => {
  it.effect(
    "is a definition the check finds no problem with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFailure> {
      const { definition, metadata } = yield* Effect.fromResult(
        Result.all({ definition: resultDefinition, metadata: resultMetadata })
      )
      yield* Effect.fromResult(checkDefinition(definition, metadata, resultKit))
    })
  )

  it.effect(
    "opens with today's columns, words and order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(resultTable)
      expect(A.map(table.columns, ({ property, label }) => [property.name, label])).toEqual([
        ["name", "Name"],
        ["status", "Status"],
        ["reason", "Reason"],
        ["sku", "SKU"],
        ["row", "Row"]
      ])
      expect(A.map(table.definition.columns, ({ opening }) => [opening.width, opening.pin])).toEqual([
        [O.some(300), "None"],
        [O.some(140), "None"],
        [O.none(), "None"],
        [O.some(190), "None"],
        [O.some(80), "None"]
      ])
      expect(table.definition.opening.quickFacets).toEqual(["status"])
      expect(table.definition.opening.alwaysShown).toEqual(["name"])
      expect(table.definition.opening.order).toEqual([])
    })
  )

  it.effect(
    "reads only: no column edits, and the binding offers no cell editing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(resultTable)
      expect(marksAnEdit(table.definition.columns)).toBe(false)
      expect(A.dedupe(A.map(table.definition.columns, ({ access }) => access))).toEqual(["Reads"])
      const resolved = yield* Effect.fromResult(resultBindingOf(ImportId.make("00000000-0000-4000-8000-000000000001")))
      assertNone(resolved.edit)
    })
  )

  it.effect(
    "shows the name, outcome, reason, SKU and row through the table's columns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(resultTable)
      const row = resultRowOf(
        RowOutcome.cases.Already.make({
          rowNumber: 8,
          part: O.some(2),
          sku: "BOLT",
          name: "Hex bolt",
          reason: OutcomeReason.cases.AsWritten.make({ text: "Already stored." })
        })
      )
      expect(row.id).toBe("row-8.2")
      expect(A.map(table.columns, (column) => [column.label, drawnMarkup(column.draw(row, english))])).toEqual([
        ["Name", "Hex bolt"],
        ["Status", markup(React.createElement(StatusPill, { tone: "Neutral", children: "Already there" }))],
        ["Reason", '<span title="Already stored.">Already stored.</span>'],
        ["SKU", `<span title="BOLT">${markup(React.createElement(Code, { children: "BOLT" }))}</span>`],
        ["Row", "8 · 2"]
      ])
    })
  )

  it("includes who left out a NotImported row when a person decided it", () => {
    const row = resultRowOf(
      RowOutcome.cases.NotImported.make({
        rowNumber: 4,
        part: O.none(),
        sku: "NUT-1",
        name: "Hex nut",
        reason: OutcomeReason.cases.AsWritten.make({ text: "Left out" }),
        decidedBy: DecidedBy.cases.Person.make({ name: O.some("Sam") })
      })
    )
    expect(row.reason).toEqual(O.some("Left out (Sam)"))
  })
})
