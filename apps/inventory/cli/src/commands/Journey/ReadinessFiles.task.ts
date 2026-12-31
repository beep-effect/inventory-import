/**
 * The files the readiness journey chooses. It makes each itself, so that it knows every row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"

import * as Xlsx from "@beep/xlsx/Xlsx"
import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"

import { skuOf, syntheticFile, textSheet } from "../OfflineMeasure/SyntheticFile.rules.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"

type Folder = Pick<Rehearsal, "folder">

/**
 * A file on disk that a person could choose.
 *
 * @category models
 */
export interface MadeFile {
  readonly name: string
  readonly path: string
  readonly bytes: number
  readonly rows: number
}

interface Contents {
  readonly name: string
  readonly rows: number
  readonly bytes: Uint8Array
}

const written = ({ folder }: Folder) =>
  Effect.fnUntraced(function* ({
    bytes,
    name,
    rows
  }: Contents): Effect.fn.Return<MadeFile, JourneyFailed, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const path = `${folder}/${name}`
    yield* fs.writeFile(path, bytes).pipe(JourneyFailed.mapError())
    return { name, path, rows, bytes: bytes.length }
  })

const textFile = (folder: Folder) => (input: Pick<Contents, "name" | "rows"> & { readonly text: string }) =>
  written(folder)({ ...input, bytes: new TextEncoder().encode(input.text) })

/**
 * A CSV whose rows are all ready. With `full` its descriptions are so long that it is just below the size limit.
 *
 * @category constructors
 */
export const madeCsv = (folder: Folder) =>
  Effect.fnUntraced(function* (input: {
    readonly name: string
    readonly rows: number
    readonly full?: boolean
  }): Effect.fn.Return<MadeFile, JourneyFailed, FileSystem.FileSystem> {
    const { full = false, name, rows } = input
    const wanted = { kind: "Csv", rows, full, columns: O.none(), filled: false } as const
    const bytes = yield* syntheticFile(wanted).pipe(JourneyFailed.mapError())
    return yield* written(folder)({ name, rows, bytes })
  })

/**
 * A workbook of one sheet, whose rows are all ready.
 *
 * @category constructors
 */
export const madeWorkbook = (folder: Folder) =>
  Effect.fnUntraced(function* ({
    name,
    rows
  }: Pick<Contents, "name" | "rows">): Effect.fn.Return<MadeFile, JourneyFailed, FileSystem.FileSystem> {
    const wanted = { kind: "Workbook", rows, full: false, columns: O.none(), filled: false } as const
    const bytes = yield* syntheticFile(wanted).pipe(JourneyFailed.mapError())
    return yield* written(folder)({ name, rows, bytes })
  })

// The site cannot match the first heading by itself, so the sheet that is read goes through the Match step.
const headings = ["Bin X7", "name", "category", "uom", "unit_cost", "quantity_on_hand"]

/** The two sheets of {@link twoSheets}. No SKU is on both, so a row says which sheet it came from. */
export const sheets = {
  suggested: { name: "Stock", rows: 40, first: 0 },
  other: { name: "Returns", rows: 7, first: 500 }
}

const worksheet = ({ first, name, rows }: (typeof sheets)["other"]) => {
  const records = A.makeBy(rows, (index) => [
    skuOf(first + index),
    `Oak Foam ${name} ${index}`,
    "packaging",
    "EA",
    `${index + 1}.25`,
    `${index + 100}`
  ])
  return textSheet({ name, records: [headings, ...records] })
}

/**
 * A workbook with two sheets that hold items.
 *
 * @category constructors
 */
export const twoSheets = (folder: Folder) =>
  Effect.fnUntraced(function* (name: string): Effect.fn.Return<MadeFile, JourneyFailed, FileSystem.FileSystem> {
    const workbook = { sheets: [worksheet(sheets.suggested), worksheet(sheets.other)], dateSystem: "Date1900" } as const
    const bytes = yield* Xlsx.stringify(workbook, XlsxCodecOptions.default.write).pipe(JourneyFailed.mapError())
    return yield* written(folder)({ name, rows: sheets.other.rows, bytes })
  })

const storedHeadings = "sku,name,description,category,uom,unit_cost,quantity_on_hand,reorder_point,is_active"

const storedLine = (input: { readonly index: number; readonly cost?: string }) => {
  const { cost = "12.33", index } = input
  return `${skuOf(index)},Stored Foam Insert ${index},A stored item made up for a measurement.,Packaging,EA,${cost},${index % 5000},,true`
}

/**
 * The items of the copied inventory as a file for the online import, so that both hold the same.
 *
 * @category constructors
 */
export const storedItems = (folder: Folder) => (input: { readonly name: string; readonly rows: number }) =>
  textFile(folder)({
    ...input,
    text: `${A.join([storedHeadings, ...A.makeBy(input.rows, (index) => storedLine({ index }))], "\n")}\n`
  })

/**
 * A file whose rows come to different outcomes: stored already, stored with another cost, new, and with a cost that is
 * no number.
 *
 * @category constructors
 */
export const mixedItems = (folder: Folder) => (name: string) => {
  const lines = [
    ...A.makeBy(5, (index) => storedLine({ index })),
    ...A.makeBy(3, (index) => storedLine({ index: index + 5, cost: "13.50" })),
    ...A.makeBy(4, (index) => storedLine({ index: index + 900 })),
    ...A.makeBy(2, (index) => storedLine({ index: index + 950, cost: "unknown" }))
  ]
  return textFile(folder)({ name, rows: lines.length, text: `${A.join([storedHeadings, ...lines], "\n")}\n` })
}

/**
 * Files no reader takes, each with the words the page has for it.
 *
 * @category constructors
 */
export const refusedFiles = Effect.fnUntraced(function* (
  folder: Folder
): Effect.fn.Return<
  ReadonlyArray<{ readonly file: MadeFile; readonly words: string }>,
  JourneyFailed,
  FileSystem.FileSystem
> {
  const document = yield* textFile(folder)({ name: "invoice.csv", rows: 0, text: "%PDF-1.7\n%synthetic\n" })
  const long = yield* madeCsv(folder)({ name: "too-many-rows.csv", rows: 3001 })
  const empty = yield* textFile(folder)({
    name: "headings-only.csv",
    rows: 0,
    text: "sku,name,category,uom,unit_cost,quantity_on_hand\n"
  })
  return [
    { file: document, words: `"${document.name}" is not a spreadsheet: it is a PDF.` },
    { file: long, words: `"${long.name}" has 3,001 rows. Up to 3,000 can be imported at a time.` },
    { file: empty, words: `"${empty.name}" has column names but no rows under them.` }
  ]
})
