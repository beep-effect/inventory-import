/**
 * The file of rows not imported, as the person opens it: a byte-order mark so a spreadsheet reads it as UTF-8, CRLF
 * after every line, a cell quoted only when it must be, every cell's text exactly as it is (no apostrophe before a
 * formula), and the same cells back when the file is read again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Csv from "@beep/csv/Csv"
import type { CsvParseError } from "@beep/csv/CsvError"
import { CsvReadOptions } from "@beep/csv/CsvOptions"

import { heldCsv } from "@inventory/review/Draft/HeldCsv.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Why } from "@inventory/review/Region/values/Why.value"

const columns = [
  ReviewColumn.make({ display: identity, id: "name", label: "Name" }),
  ReviewColumn.make({ display: identity, id: "sku", label: "SKU" })
]
const problemKinds = [ProblemKind.make({ id: "unit", label: "Unit", tone: "Decision", fixable: false })]
const held = (row: {
  readonly line: number
  readonly reason: string
  readonly cells: { readonly name: string; readonly sku: string }
}) =>
  ReviewRow.make({
    id: `row-${row.line}`,
    line: row.line,
    cells: row.cells,
    standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "unit", reason: O.some(row.reason) })))
  })
const rows = [
  held({ line: 2, reason: 'Unit is "ea, each"', cells: { name: "Bracket, 40 mm", sku: "=SUM(A1)" } }),
  held({ line: 3, reason: "Two lines\nhere", cells: { name: 'Bolt "M6"', sku: "+1" } }),
  held({ line: 4, reason: "Old Mac line\rend", cells: { name: "-5", sku: "@cmd" } }),
  ReviewRow.make({ id: "row-5", line: 5, cells: { name: "Washer", sku: "WSH-1" } })
]
const file = heldCsv({
  views: viewRows({
    columns,
    recheck: O.none(),
    fixable: fixableBy([]),
    rejects: false,
    rows,
    state: ReviewState.empty
  }),
  columns,
  problemKinds,
  words: defaultReviewWords
})
const lines = [
  ["Row", "Reason", "Name", "SKU"],
  ["2", 'Unit is "ea, each"', "Bracket, 40 mm", "=SUM(A1)"],
  ["3", "Two lines\nhere", 'Bolt "M6"', "+1"],
  ["4", "Old Mac line\rend", "-5", "@cmd"]
]

describe("the file of rows not imported", () => {
  it("opens as UTF-8 in a spreadsheet: it starts with a byte-order mark", () => {
    expect(Str.startsWith("﻿")(file)).toBe(true)
    expect(A.take(A.fromIterable(new TextEncoder().encode(file)), 3)).toEqual([0xef, 0xbb, 0xbf])
  })

  it("ends every line with CRLF, the last one too, and quotes a cell with a comma, a quote, a line feed or a carriage return", () => {
    expect(file).toBe(
      "﻿Row,Reason,Name,SKU\r\n" +
        '2,"Unit is ""ea, each""","Bracket, 40 mm",=SUM(A1)\r\n' +
        '3,"Two lines\nhere","Bolt ""M6""",+1\r\n' +
        '4,"Old Mac line\rend",-5,@cmd\r\n'
    )
  })

  it("keeps a cell that starts with =, +, - or @ as the file had it, with no apostrophe before it", () => {
    for (const cell of ["=SUM(A1)", "+1", "-5", "@cmd"]) {
      expect(Str.includes(`'${cell}`)(file)).toBe(false)
      expect(Str.includes(cell)(file)).toBe(true)
    }
  })

  it("writes the proposal's evidence in the reason column when the row has no reason", () => {
    const fix = Fix.make({
      column: "name",
      to: "Washer",
      kind: "unit",
      confidence: O.some("High"),
      why: Why.make({ basis: "Seven rows use Washer." })
    })
    const row = ReviewRow.make({
      id: "row-2",
      line: 2,
      cells: { name: "Washre", sku: "WSH-1" },
      standing: ReviewRow.standingOf(
        Problem.makeOption({ kind: "unit", answer: { kind: "Fix", column: O.none(), fix: fix } })
      )
    })
    const csv = heldCsv({
      views: viewRows({
        columns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows: [row],
        state: ReviewState.empty
      }),
      columns,
      problemKinds,
      words: defaultReviewWords
    })
    assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
      Result.map(Csv.parseResult(csv, CsvReadOptions.default), (read) => read.table.records),
      [
        ["Row", "Reason", "Name", "SKU"],
        ["2", "Seven rows use Washer.", "Washre", "WSH-1"]
      ]
    )
  })

  it("reads back as the same cells, without the byte-order mark, as text and as the bytes saved", () => {
    assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
      Result.map(Csv.parseResult(file, CsvReadOptions.default), (read) => read.table.records),
      lines
    )
    assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
      Result.map(
        Csv.parseBytesResult(new TextEncoder().encode(file), CsvReadOptions.default),
        (read) => read.table.records
      ),
      lines
    )
  })
})
