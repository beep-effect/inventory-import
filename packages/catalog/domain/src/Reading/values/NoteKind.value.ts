/**
 * What a reader's note is about, so the screen can group or filter notes.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What a Note is about, so the screen can group or filter notes.
 *
 * **Details**
 *
 * `NotesNotKept` is written when a file is staged, not by the reader: more notes than a staged file keeps.
 *
 * @see {@link NoteKind.Encoded} for the input alternatives including `"RowsAboveHeader"` and `"BlankRows"`
 * @category models
 */
export const NoteKind = LiteralKit([
  "RowsAboveHeader",
  "BlankRows",
  "SecondTable",
  "TotalRow",
  "DuplicateHeader",
  "EmptyHeader",
  "HeaderSpaces",
  "CellSpaces",
  "ShortRows",
  "ExtraCells",
  "Formulas",
  "FormulaWithoutResult",
  "ErrorCells",
  "UnreadableCells",
  "FormatNotShown",
  "Dates",
  "LeadingZeros",
  "LongNumbers",
  "MergedCells",
  "HiddenRows",
  "HiddenColumns",
  "HiddenSheets",
  "Delimiter",
  "NotUtf8",
  "StrayQuote",
  "WrongExtension",
  // Written when a file is staged, not by the reader: more notes than a staged file keeps (`stageTable`).
  "NotesNotKept"
]).pipe($I.annotate("NoteKind", { description: "What a Note is about, so the screen can group or filter notes." }))
export type NoteKind = typeof NoteKind.Type
export declare namespace NoteKind {
  /**
   * The `NoteKind` shape as it is encoded.
   *
   * @see {@link NoteKind} for the schema that distinguishes the cases including `"RowsAboveHeader"` and `"BlankRows"`
   * @category models
   */
  export type Encoded =
    | "RowsAboveHeader"
    | "BlankRows"
    | "SecondTable"
    | "TotalRow"
    | "DuplicateHeader"
    | "EmptyHeader"
    | "HeaderSpaces"
    | "CellSpaces"
    | "ShortRows"
    | "ExtraCells"
    | "Formulas"
    | "FormulaWithoutResult"
    | "ErrorCells"
    | "UnreadableCells"
    | "FormatNotShown"
    | "Dates"
    | "LeadingZeros"
    | "LongNumbers"
    | "MergedCells"
    | "HiddenRows"
    | "HiddenColumns"
    | "HiddenSheets"
    | "Delimiter"
    | "NotUtf8"
    | "StrayQuote"
    | "WrongExtension"
    | "NotesNotKept"
}
