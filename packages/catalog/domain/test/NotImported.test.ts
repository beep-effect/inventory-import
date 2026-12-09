/**
 * The Result step's file of rows not imported, as the person opens it: a byte-order mark so a spreadsheet reads it as
 * UTF-8, CRLF after every line, a cell quoted only when it must be, every cell's text exactly as the file had it (no
 * apostrophe before a formula), and the same cells back when the file is read again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as Csv from "@beep/csv/Csv"
import type { CsvParseError } from "@beep/csv/CsvError"
import { CsvReadOptions } from "@beep/csv/CsvOptions"
import * as English from "@beep/locale/English"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { notImportedCsv } from "@inventory/catalog-domain/Review/NotImported.rules"

import { stagedTableOf } from "./support.ts"

const table = stagedTableOf({
  fileName: "items.csv",
  headings: ["sku", "name", "cost"],
  lines: [
    { sku: "=SUM(A1)", name: "Bracket, 40 mm", cost: "+1" },
    { sku: "@cmd", name: 'Bolt "M6"', cost: "-5" },
    { sku: "NUT-7", name: "Two lines\nhere", cost: "Old Mac\rline" },
    { sku: "WSH-1", name: "Washer", cost: "0.10" }
  ]
})
const file = notImportedCsv({
  words: English.words,
  table,
  rows: [
    { rowNumber: 2, label: O.none(), reason: 'Cost "+1" is not a number.' },
    { rowNumber: 3, label: O.some("Feb"), reason: "Cost -5 is below zero, and the SKU starts with @." },
    { rowNumber: 4, label: O.none(), reason: "Name has a line break." }
  ]
})

describe("the Result step's file of rows not imported", () => {
  it("opens as UTF-8 in a spreadsheet: it starts with a byte-order mark", () => {
    expect(Str.startsWith("﻿")(file)).toBe(true)
    expect(A.take(A.fromIterable(new TextEncoder().encode(file)), 3)).toEqual([0xef, 0xbb, 0xbf])
  })

  it("ends every line with CRLF, the last one too, and quotes a cell with a comma, a quote, a line feed or a carriage return", () => {
    expect(file).toBe(
      "﻿sku,name,cost,Row,Why it was not imported\r\n" +
        '=SUM(A1),"Bracket, 40 mm",+1,2,"Cost ""+1"" is not a number."\r\n' +
        '@cmd,"Bolt ""M6""",-5,3 · Feb,"Cost -5 is below zero, and the SKU starts with @."\r\n' +
        'NUT-7,"Two lines\nhere","Old Mac\rline",4,Name has a line break.\r\n'
    )
  })

  it("keeps a cell that starts with =, +, - or @ as the file had it, with no apostrophe before it", () => {
    for (const cell of ["=SUM(A1)", "+1", "-5", "@cmd"]) {
      expect(Str.includes(`'${cell}`)(file)).toBe(false)
      expect(Str.includes(cell)(file)).toBe(true)
    }
  })

  it("reads back as the same cells, without the byte-order mark, as text and as the bytes saved", () => {
    const cells = [
      ["sku", "name", "cost", "Row", "Why it was not imported"],
      ["=SUM(A1)", "Bracket, 40 mm", "+1", "2", 'Cost "+1" is not a number.'],
      ["@cmd", 'Bolt "M6"', "-5", "3 · Feb", "Cost -5 is below zero, and the SKU starts with @."],
      ["NUT-7", "Two lines\nhere", "Old Mac\rline", "4", "Name has a line break."]
    ]
    assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
      Result.map(Csv.parseResult(file, CsvReadOptions.default), (read) => read.table.records),
      cells
    )
    assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
      Result.map(
        Csv.parseBytesResult(new TextEncoder().encode(file), CsvReadOptions.default),
        (read) => read.table.records
      ),
      cells
    )
  })

  it("keeps leading zeros from the spreadsheet's displayed cell", () => {
    const workbook = StagedTable.make(
      Struct.assign(table, {
        rows: [
          StagedRow.make({
            rowNumber: 2,
            cells: [
              StagedCell.make({ text: "123", shown: O.some("00123") }),
              StagedCell.make({ text: "Bracket", shown: O.none() }),
              StagedCell.make({ text: "1", shown: O.none() })
            ]
          })
        ]
      })
    )
    const exported = notImportedCsv({
      words: English.words,
      table: workbook,
      rows: [{ rowNumber: 2, label: O.none(), reason: "Check SKU" }]
    })
    assertSuccess(
      Result.map(Csv.parseResult(exported, CsvReadOptions.default), (read) => read.table.records),
      [
        ["sku", "name", "cost", "Row", "Why it was not imported"],
        ["00123", "Bracket", "1", "2", "Check SKU"]
      ]
    )
  })

  it("leaves out a row whose number is not in the file, as before", () => {
    expect(
      notImportedCsv({ words: English.words, table, rows: [{ rowNumber: 99, label: O.none(), reason: "Gone" }] })
    ).toBe("﻿sku,name,cost,Row,Why it was not imported\r\n")
  })
})
