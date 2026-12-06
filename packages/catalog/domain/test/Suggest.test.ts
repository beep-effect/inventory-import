/**
 * When the review offers "Suggest fixes": for a row that cannot be imported, and for a heading no field reads while
 * a field still has no column. Never for a file with nothing a suggestion could settle.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { UnknownValue } from "@beep/schema/Wire"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import {
  SuggestDigest,
  digest,
  guard,
  offersSuggestions,
  questions
} from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"

import type { Line } from "./support.ts"
import { fiveLines, stagedTableOf, tableOf } from "./support.ts"

const ready: ReadonlyArray<Line> = A.take(fiveLines, 3)

/** The table with one heading renamed, so the field it filled has no column and the column no field. */
const renamed: {
  (from: string, to: string): (table: StagedTable) => StagedTable
  (table: StagedTable, from: string, to: string): StagedTable
} = dual(3, (table: StagedTable, from: string, to: string): StagedTable =>
  StagedTable.make(
    Struct.assign(table, {
      columns: A.map(table.columns, (column) =>
        column.label === from ? StagedColumn.make(Struct.assign(column, { label: to })) : column
      )
    })
  )
)

const offered = (table: StagedTable) => {
  const current = review({
    formatters: englishReviewFormatters,
    ...noHistory,
    table,
    choices: [],
    decisions: {},
    storedItems: []
  })
  return {
    cannot: current.counts.cannot,
    offered: offersSuggestions({
      cannot: current.counts.cannot,
      mapping: current.mapping,
      unusedColumns: current.unusedColumns
    }),
    asks: questions(digest({ table, review: current, suggestions: [] }))
  }
}

describe("Suggest fixes is offered", () => {
  it("for a row that cannot be imported", () => {
    expect(offered(tableOf({ fileName: "five.csv", lines: fiveLines }))).toMatchObject({ cannot: 2, offered: true })
  })

  it("for a heading no field reads while a field has no column, with no row that cannot import", () => {
    const table = renamed(tableOf({ fileName: "ready.csv", lines: ready }), "quantity_on_hand", "Stock now")
    const said = offered(table)
    expect([said.cannot, said.offered]).toEqual([0, true])
    // And pressing it has something to ask: the field and the heading.
    expect(said.asks).toBeGreaterThan(0)
  })

  it("not for a file whose rows are ready and whose every heading is read", () => {
    expect(offered(tableOf({ fileName: "ready.csv", lines: ready }))).toMatchObject({ cannot: 0, offered: false })
  })

  it("for a column nobody reads beside a field with no column, and not once every field has its column", () => {
    const table = tableOf({ fileName: "ready.csv", lines: ready })
    const noted = StagedTable.make(
      Struct.assign(table, {
        columns: [
          ...table.columns,
          StagedColumn.make({ index: table.columns.length, letter: "H", label: "Internal Notes" })
        ],
        rows: A.map(table.rows, (row) =>
          Struct.assign(row, {
            cells: [...row.cells, StagedCell.make({ text: "ask purchasing", shown: O.none() })]
          })
        )
      })
    )
    const current = review({
      formatters: englishReviewFormatters,
      ...noHistory,
      table: noted,
      choices: [],
      decisions: {},
      storedItems: []
    })
    expect(A.map(current.unusedColumns, (column) => column.label)).toEqual(["Internal Notes"])
    // This small file has no column for tags, vendors and the rest: a heading could be one of them.
    expect(offersSuggestions({ cannot: 0, mapping: current.mapping, unusedColumns: current.unusedColumns })).toBe(true)
    // With every field filled, the notes column is all that is left over, and nothing can be suggested for it.
    const everyField = A.map(fields, (field, index) =>
      ColumnMatch.cases.Heading.make({ field, column: ColumnPick.make({ index, header: field, examples: [] }) })
    )
    expect(offersSuggestions({ cannot: 0, mapping: everyField, unusedColumns: current.unusedColumns })).toBe(false)
  })
})

it("keeps a valid name beside an empty trimmed name and an overlong name", () => {
  const table = tableOf({
    fileName: "names.csv",
    lines: A.map(ready, (row) => ({ ...row, name: "", description: "Oak crate" }))
  })
  const current = review({
    formatters: englishReviewFormatters,
    ...noHistory,
    table,
    choices: [],
    decisions: {},
    storedItems: []
  })
  const answer = SuggestAnswer.decodeOption({
    names: [
      { rowNumber: 2, name: "Oak crate" },
      { rowNumber: 3, name: "   " },
      { rowNumber: 4, name: Str.repeat(maxNameLength + 1)("x") }
    ],
    categories: [],
    columns: []
  })
  const checked = guard({
    source: { table, review: current, suggestions: [] },
    answer: O.getOrThrow(answer),
    by: suggestedByRule
  })
  expect(checked.suggestions).toMatchObject([{ kind: "Name", rowNumber: 2, to: "Oak crate" }])
  expect(A.map(checked.refused, (entry) => entry.why)).toEqual([
    "It is empty.",
    `It is ${maxNameLength + 1} characters long. A name has at most ${maxNameLength}.`
  ])
})

it.effect(
  "checks both asked categories and unused headings before accepting a mixed answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const lines = A.map(fiveLines, (line, index) => (index === 0 ? { ...line, category: "Other" } : line))
    const table = renamed(tableOf({ fileName: "questions.csv", lines }), "quantity_on_hand", "Stock now")
    const earlier = Suggestion.cases.Category.make({
      id: SuggestionId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
      rowId: RowId.make("row-2"),
      rowNumber: 2,
      from: "Other",
      to: "components",
      by: suggestedByRule,
      confidence: "Low",
      basis: ProposalEvidence.cases.Legacy.make({ text: "Earlier suggestion" })
    })
    const current = review({
      formatters: englishReviewFormatters,
      ...noHistory,
      table,
      choices: [],
      decisions: {},
      storedItems: []
    })
    const pendingColumn = Suggestion.cases.Column.make({
      id: SuggestionId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56"),
      field: "reorderPoint",
      column: 6,
      heading: "Stock now",
      by: suggestedByRule,
      confidence: "Low",
      basis: ProposalEvidence.cases.Legacy.make({ text: "Earlier column suggestion" })
    })
    const source = { table, review: current, suggestions: [earlier, pendingColumn] }
    const answer = yield* SuggestAnswer.decodeEffect({
      names: [],
      categories: [
        { rowNumber: 6, category: "components" },
        { rowNumber: 2, category: "packaging" }
      ],
      columns: [
        { field: "quantityOnHand", heading: "Stock now" },
        { field: "tags", heading: "sku" }
      ]
    })
    const checked = guard({ source, answer, by: suggestedByRule })
    expect(checked.suggestions).toMatchObject([
      { kind: "Category", rowNumber: 6, to: "Components" },
      { kind: "Column", field: "quantityOnHand", heading: "Stock now" }
    ])
    expect(checked.refused).toEqual([
      { what: 'Category "packaging" for row 2', why: "It is not a row whose category is off the list." },
      { what: 'Column "sku" for tags', why: "That heading is not in the file, or a field already reads it." }
    ])

    const asked = digest(source)
    const wire: SuggestDigest.Encoded = {
      rowsWithoutName: [
        { rowNumber: 5, sku: "AAA-0004", description: "Copper plate for general use.", category: "raw-materials" }
      ],
      rowsWithoutCategory: [{ rowNumber: 6, written: "Misc", name: "Brass Hook", description: "" }],
      categories: ["RawMaterials", "Components", "FinishedGoods", "Packaging", "Supplies"],
      fieldsWithoutColumn: [
        { field: "quantityOnHand", label: "Quantity on hand" },
        { field: "isActive", label: "Active" },
        { field: "lotTracked", label: "Lot tracked" },
        { field: "tags", label: "Tags" },
        { field: "firstReceivedOn", label: "First received" },
        { field: "discontinuedOn", label: "Discontinued on" },
        { field: "dimensions", label: "Dimensions" },
        { field: "vendors", label: "Vendors" }
      ],
      unusedHeadings: [{ heading: "Stock now", filled: 5, examples: ["10", "200", "40"] }]
    }
    const expected = yield* UnknownValue.FromJson.encodeEffect(wire)
    yield* new TestSchema.Asserts(S.fromJsonString(SuggestDigest)).encoding().succeedEffect(asked, expected)
  })
)

it("takes column examples only from the data rows of their exact heading", () => {
  const prefix = Str.repeat(80)("X")
  const first = `${prefix} A`
  const second = `${prefix} B`
  const table = stagedTableOf({
    fileName: "columns.csv",
    headings: ["sku", "name", first, second],
    lines: [
      { sku: "AAA-0001", name: "Steel Bolt", [first]: "Parts", [second]: "10" },
      { sku: "AAA-0002", name: "Brass Nut", [first]: "Spare", [second]: " " },
      { name: "Total", [first]: "All stock", [second]: "10 pieces" }
    ]
  })
  const current = review({
    formatters: englishReviewFormatters,
    ...noHistory,
    table,
    choices: [],
    decisions: {},
    storedItems: []
  })
  const source = { table, review: current, suggestions: [] }
  expect(digest(source).unusedHeadings).toEqual([
    { heading: prefix, filled: 2, examples: ["Parts", "Spare"] },
    { heading: prefix, filled: 1, examples: ["10"] }
  ])
  const answer = SuggestAnswer.make({
    names: [],
    categories: [],
    columns: [{ field: "quantityOnHand", heading: second }]
  })
  const checked = guard({ source, answer, by: suggestedByRule })
  expect(checked.suggestions).toMatchObject([
    {
      kind: "Column",
      heading: second,
      basis: ProposalEvidence.cases.ColumnExamples.make({
        fieldLabel: "quantityOnHand",
        heading: second,
        filled: 1,
        rows: 2,
        examples: ["10"]
      })
    }
  ])
})
