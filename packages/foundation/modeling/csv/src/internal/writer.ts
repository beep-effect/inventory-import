/**
 * The canonical writer: minimal (or full) quoting, one terminator, a final terminator and an optional BOM, so that
 * reading the text back gives the same table. A record of one empty cell is written `""`, so it does not read back as
 * a blank line when blank lines are skipped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Str from "effect/String"

import type { CsvCodecOptions } from "../CsvOptions.schema.ts"
import { CsvQuoteStyle, applyFormulaGuard } from "../CsvOptions.schema.ts"

type WriteOptions = CsvCodecOptions["write"]
import { CsvRecordEnd } from "../CsvPosition.schema.ts"
import type { CsvRecord } from "../CsvTable.schema.ts"
import { isBlankRecord, needsQuotes } from "../CsvTable.schema.ts"

const quote = (cell: string): string => `"${Str.replaceAll('"', '""')(cell)}"`

const writeRecord: {
  (options: WriteOptions): (record: CsvRecord) => string
  (record: CsvRecord, options: WriteOptions): string
} = dual(2, (record: CsvRecord, options: WriteOptions): string => {
  if (isBlankRecord(record)) return '""'
  return A.join(
    A.map(record, (raw) => {
      const cell = applyFormulaGuard(options.formulaGuard, raw)
      return CsvQuoteStyle.is.Always(options.quoteStyle) || needsQuotes(cell, options.delimiter) ? quote(cell) : cell
    }),
    options.delimiter
  )
})

/** The text of a table under the write options.
 *
 * @category formatting
 */
export const writeTable = (input: {
  readonly table: { readonly records: ReadonlyArray<CsvRecord> }
  readonly options: WriteOptions
}): string => {
  const { table, options } = input
  const terminator = CsvRecordEnd.recordEndText(options.terminator)
  const body = A.join(
    A.map(table.records, (record) => writeRecord(record, options)),
    terminator
  )
  const ending = options.finalTerminator && A.isReadonlyArrayNonEmpty(table.records) ? terminator : ""
  return `${options.bom ? "﻿" : ""}${body}${ending}`
}
