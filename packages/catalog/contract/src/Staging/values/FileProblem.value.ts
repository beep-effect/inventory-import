/**
 * What can be wrong with a file as a whole, said for the person: the kinds, the problem with its words, made in one
 * place so the browser's reader and the server's staging word a kind the same way, and the heading a screen gives
 * each kind.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import * as English from "@beep/locale/English"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Which way the file is wrong as a whole
 *
 * **Details**
 *
 * The ways a file can be wrong as a whole. `wrongType`: not a .csv or .xlsx, whatever its name says. `empty`: no
 * values, or column names with no rows under them. `noHeaderRow`: no row reads as column names. `tooLarge`: over a
 * limit (bytes, rows, columns, or a cell too long to store). `unreadable`: damaged, cut short, or locked with a
 * password. `incomplete`: part of it did not reach the server whole.
 *
 * Which way the file is wrong as a whole.
 *
 * @see {@link FileProblemKind.Encoded} for the input alternatives including `"WrongType"` and `"Empty"`
 * @category models
 */
export const FileProblemKind = LiteralKit([
  "WrongType",
  "Empty",
  "NoHeaderRow",
  "TooLarge",
  "Unreadable",
  "Incomplete"
]).pipe($I.annotate("FileProblemKind", { description: "Which way the file is wrong as a whole" }))
export type FileProblemKind = typeof FileProblemKind.Type
export declare namespace FileProblemKind {
  /**
   * The encoded value of `FileProblemKind`, written out.
   *
   * @see {@link FileProblemKind} for the schema that distinguishes the cases including `"WrongType"` and `"Empty"`
   * @category models
   */
  export type Encoded = "WrongType" | "Empty" | "NoHeaderRow" | "TooLarge" | "Unreadable" | "Incomplete"
}

/**
 * A file that cannot be staged, said for the person: what is wrong, and what to do about it
 *
 * **Details**
 *
 * A file that cannot be staged, said for the person: what is wrong, naming the file, and what to do about it. Data,
 * not an error: the reader fails with it in the browser, and a server step answers it as the failure of a
 * `StagingOutcome`.
 *
 * @see {@link FileProblem.Encoded} for fields such as `_tag` and `kind`
 * @category models
 */
export class FileProblem extends S.Opaque<FileProblem, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileProblem", {
    kind: FileProblemKind,
    fileName: S.String.annotateKey({ description: "The file's name, as the person chose it" }),
    problem: S.String.annotateKey({ description: "What is wrong with the file, in a sentence that names it" }),
    todo: S.String.annotateKey({ description: "What the person can do about it, in a sentence" })
  }).pipe(
    $I.annotate("FileProblem", {
      description: "A file that cannot be staged, said for the person: what is wrong, and what to do about it"
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace FileProblem {
  /**
   * The encoded value of `FileProblem`, written out.
   *
   * @see {@link FileProblem} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileProblem"
    readonly kind: FileProblemKind.Encoded
    readonly fileName: string
    readonly problem: string
    readonly todo: string
  }
}

/**
 * The heading the screen gives each kind of problem, with what a row of the file is called on that screen (`noun`,
 * "items", "invoices"); the sentences under it are the problem's own. The word belongs to the screen that asks for
 * the file, never to this file.
 *
 * **Example** (Naming the missing records in an empty file)
 *
 * ```ts
 * import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
 *
 * fileProblemTitle("Empty", "invoices") // => "No invoices found"
 * ```
 *
 * @category formatting
 */
export const fileProblemTitle: {
  /**
   * Data-last. Choose the noun before reading the file problem.
   *
   * **Example** (Using the screen’s noun for empty files)
   *
   * ```ts
   * import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
   *
   * fileProblemTitle("items")("Empty") // => "No items found"
   * ```
   */
  (noun: string): (kind: FileProblemKind) => string
  /**
   * Data-first. Read the problem kind and noun together.
   *
   * **Example** (Naming a file type failure)
   *
   * ```ts
   * import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
   *
   * fileProblemTitle("WrongType", "items") // => "This file is not a spreadsheet"
   * ```
   */
  (kind: FileProblemKind, noun: string): string
} = dual(2, (kind: FileProblemKind, noun: string): string =>
  kind === "Empty" ? `No ${noun} found` : fileProblemTitles[kind]
)

/**
 * The headings with no screen's noun: "rows" stands for what a row is.
 *
 * @category constants
 */
export const fileProblemTitles: R.ReadonlyRecord<FileProblemKind, string> = {
  WrongType: "This file is not a spreadsheet",
  Empty: "No rows found",
  NoHeaderRow: "No column names found",
  TooLarge: "This file is too large",
  Unreadable: "This file could not be read",
  Incomplete: "The file did not arrive whole"
}

/**
 * cells: a piece of the file's rows. Headings: its column names and notes
 *
 * **Details**
 *
 * Which part of a file is too long for one stored value: a piece of its rows, or its column names and notes.
 *
 * @see {@link LongPart.Encoded} for the input alternatives `"Cells"` and `"Headings"`
 * @category models
 */
export const LongPart = LiteralKit(["Cells", "Headings"]).pipe(
  $I.annotate("LongPart", {
    description: "cells: a piece of the file's rows. Headings: its column names and notes"
  })
)
export type LongPart = typeof LongPart.Type
export declare namespace LongPart {
  /**
   * The encoded value of `LongPart`, written out.
   *
   * @see {@link LongPart} for the schema that distinguishes the cases `"Cells"` and `"Headings"`
   * @category models
   */
  export type Encoded = "Cells" | "Headings"
}

/**
 * missing: a piece did not reach the server. Order: the pieces arrived out of order. Unsent: it could not be sent
 *
 * **Details**
 *
 * How an upload fails to make the whole file: a piece did not arrive, the pieces came out of order, or it was not sent.
 *
 * @see {@link Incompleteness.Encoded} for the input alternatives including `"Missing"` and `"Order"`
 * @category models
 */
export const Incompleteness = LiteralKit(["Missing", "Order", "Unsent"]).pipe(
  $I.annotate("Incompleteness", {
    description:
      "missing: a piece did not reach the server. Order: the pieces arrived out of order. Unsent: it could not be sent"
  })
)
export type Incompleteness = typeof Incompleteness.Type
export declare namespace Incompleteness {
  /**
   * The encoded value of `Incompleteness`, written out.
   *
   * @see {@link Incompleteness} for the schema that distinguishes the cases including `"Missing"` and `"Order"`
   * @category models
   */
  export type Encoded = "Missing" | "Order" | "Unsent"
}

const quoted = (fileName: string): string => `"${fileName}"`
const sheetOf = (input: { readonly fileName: string; readonly sheet: string }): string =>
  `sheet "${input.sheet}" of ${quoted(input.fileName)}`

/** What a count is of: a file, or the one sheet of a workbook that was read. */
type Counted = { readonly fileName: string; readonly sheet: O.Option<string> }
const counted = ({ fileName, sheet }: Counted): string =>
  O.match(sheet, { onNone: () => quoted(fileName), onSome: (sheet) => `The ${sheetOf({ fileName, sheet })}` })
/** The way on from a place with nothing to import. A workbook can hold the rows on another of its sheets. */
const chooseTheRows = (sheet: O.Option<string>): string =>
  `Choose the ${O.isSome(sheet) ? "sheet or file" : "file"} that holds the rows to import.`
const megabytes = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(1)} MB`
const again = "Choose the file again."

// What to do, when the place that found the problem has nothing better to say: the usual sentence of each kind,
// on the input's schema so a maker never falls back in code.
class NotASpreadsheetInput extends S.Opaque<NotASpreadsheetInput, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.String,
    is: S.String,
    todo: S.String.pipe(S.withConstructorDefault(Effect.succeed("Choose a .csv or .xlsx file.")))
  }).pipe(
    $I.annotate("NotASpreadsheetInput", {
      description: "What a file that is not a spreadsheet is said with: its name, what it is, and what to do"
    })
  )
) {}
class UnreadableInput extends S.Opaque<UnreadableInput, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.String,
    why: S.String,
    todo: S.String.pipe(
      S.withConstructorDefault(Effect.succeed("Open it in Excel and save it again, or save it as CSV UTF-8."))
    )
  }).pipe(
    $I.annotate("UnreadableInput", {
      description: "What a file that could not be read is said with: its name, how it failed, and what to do"
    })
  )
) {}

/**
 * Each problem with its words, made in one place so the browser's reader and the server's staging word a kind the
 * same way.
 *
 * **Example** (Identifying a PDF sent with a CSV filename)
 *
 * ```ts
 * import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
 *
 * const problem = fileProblem.notASpreadsheet({ fileName: "stock.csv", is: "a PDF" })
 * problem.kind // => "WrongType"
 * problem.problem // => '"stock.csv" is not a spreadsheet: it is a PDF.'
 * ```
 *
 * @category constructors
 */
export const fileProblem = {
  /** Neither CSV nor .xlsx: `is` says what it is ("a PDF"), `todo` what to do when choosing again is not enough. */
  notASpreadsheet: (made: (typeof NotASpreadsheetInput)["~type.make.in"]) => {
    const input = NotASpreadsheetInput.make(made)
    return FileProblem.make({
      kind: "WrongType",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} is not a spreadsheet: it is ${input.is}.`,
      todo: input.todo
    })
  },
  /** An Excel 97-2003 workbook: no reader here handles it, and Excel converts it in two clicks. */
  oldExcel: (input: { readonly fileName: string }) =>
    FileProblem.make({
      kind: "WrongType",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} is an Excel 97-2003 workbook (.xls), which cannot be read here.`,
      todo: 'Open it in Excel, choose File > Save As, save it as "Excel Workbook (.xlsx)" or "CSV UTF-8", and choose the new file.'
    }),
  /** Locked with a password. Only the person can remove it; the reader never asks for it. */
  protectedWorkbook: (input: { readonly fileName: string }) =>
    FileProblem.make({
      kind: "Unreadable",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} is protected with a password, so it cannot be read.`,
      todo: "Open it in Excel, remove the password (File > Info > Protect Workbook > Encrypt with Password, then clear it), save, and choose it again."
    }),
  /**
   * Damaged, cut short or broken mid-way. `why` follows "could not be read" and says how, when the reader can tell
   * (`": it looks damaged or incomplete"`, `" past row 12: a quote (\") there is never closed, ..."`).
   */
  Unreadable: (made: (typeof UnreadableInput)["~type.make.in"]) => {
    const input = UnreadableInput.make(made)
    return FileProblem.make({
      kind: "Unreadable",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} could not be read${input.why}.`,
      todo: input.todo
    })
  },
  /** A file of no bytes. */
  emptyFile: (input: { readonly fileName: string }) =>
    FileProblem.make({
      kind: "Empty",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} is empty.`,
      todo: "Choose the file that holds the rows to import."
    }),
  /** Nothing in the place read (`where`: "in the file", `in the sheet "Empty"`, "on any sheet"); `sheet` when it is one. */
  noValues: (input: Counted & { readonly where: string }) =>
    FileProblem.make({
      kind: "Empty",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} has no values ${input.where}.`,
      todo: chooseTheRows(input.sheet)
    }),
  /** Column names and nothing under them, in the file or the one `sheet` of it that was read. */
  noRows: (input: Counted) =>
    FileProblem.make({
      kind: "Empty",
      fileName: input.fileName,
      problem: `${counted(input)} has column names but no rows under them.`,
      todo: chooseTheRows(input.sheet)
    }),
  /** No row of the first `rows` reads as column names (words in two or more cells), in the file or one `sheet` of it. */
  NoHeaderRow: (input: { readonly fileName: string; readonly rows: number; readonly sheet: O.Option<string> }) =>
    FileProblem.make({
      kind: "NoHeaderRow",
      fileName: input.fileName,
      problem: `No row of column names was found in the first ${input.rows} rows of ${O.match(input.sheet, { onNone: () => quoted(input.fileName), onSome: (sheet) => `the ${sheetOf({ sheet, fileName: input.fileName })}` })}.`,
      todo: "Put the column names in one row above the data and choose the file again."
    }),
  /** Over the size the reader takes for its format, before anything is parsed. */
  tooManyBytes: (input: {
    readonly fileName: string
    readonly bytes: number
    readonly limitBytes: number
    readonly what: string
  }) =>
    FileProblem.make({
      kind: "TooLarge",
      fileName: input.fileName,
      problem: `${quoted(input.fileName)} is ${megabytes(input.bytes)}, and ${input.what} over ${megabytes(input.limitBytes)} cannot be read here.`,
      todo: "Split it into smaller files, or delete sheets and columns that are not needed, and choose it again."
    }),
  /** More rows than one import takes, in the file or the one `sheet` of it that was read. */
  tooManyRows: (input: Counted & { readonly rows: number; readonly limit: number }) =>
    FileProblem.make({
      kind: "TooLarge",
      fileName: input.fileName,
      problem: `${counted(input)} has ${English.formatters.count(input.rows)} rows. Up to ${English.formatters.count(input.limit)} can be imported at a time.`,
      todo: `Split it into files of up to ${English.formatters.count(input.limit)} rows and import them one after another.`
    }),
  /** More columns than an item list has any use for, in the file or the one `sheet` of it that was read. */
  tooManyColumns: (input: Counted & { readonly columns: number }) =>
    FileProblem.make({
      kind: "TooLarge",
      fileName: input.fileName,
      problem: `${counted(input)} has ${input.columns} columns.`,
      todo: "Delete the ones that are not about items and choose it again."
    }),
  /** A piece of rows, or the column names and notes, too long for one stored value, in the file or the one `sheet` of it that was read. */
  tooLong: (input: Counted & { readonly part: LongPart }) =>
    FileProblem.make({
      kind: "TooLarge",
      fileName: input.fileName,
      ...LongPart.match(input.part, {
        Cells: () => ({
          problem: `${counted(input)} has cells too long to store.`,
          todo: "Shorten the longest descriptions and choose it again."
        }),
        Headings: () => ({
          problem: `${counted(input)} has notes or headings too long to store.`,
          todo: "Shorten the column names and choose it again."
        })
      })
    }),
  /** The pieces that reached the server do not make the whole file. */
  Incomplete: (input: { readonly fileName: string; readonly how: Incompleteness }) =>
    FileProblem.make({
      kind: "Incomplete",
      fileName: input.fileName,
      problem: Incompleteness.match(input.how, {
        Order: () => `The rows of ${quoted(input.fileName)} arrived out of order.`,
        Missing: () => `Part of ${quoted(input.fileName)} did not reach the server.`,
        Unsent: () => `${quoted(input.fileName)} could not be sent.`
      }),
      todo: again
    })
}
