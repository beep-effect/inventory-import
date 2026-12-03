/**
 * What a reader's note is about, so the screen can group or filter notes.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** What kind of thing a Note reports. The screen may group or filter by it. */
export const NoteKind = LiteralKit([
  "rowsAboveHeader",
  "blankRows",
  "secondTable",
  "totalRow",
  "duplicateHeader",
  "emptyHeader",
  "headerSpaces",
  "cellSpaces",
  "shortRows",
  "extraCells",
  "formulas",
  "formulaWithoutResult",
  "errorCells",
  "unreadableCells",
  "formatNotShown",
  "dates",
  "leadingZeros",
  "longNumbers",
  "mergedCells",
  "hiddenRows",
  "hiddenColumns",
  "hiddenSheets",
  "delimiter",
  "notUtf8",
  "strayQuote",
  "wrongExtension",
  // Written when a file is staged, not by the reader: more notes than a staged file keeps (`stageTable`).
  "notesNotKept"
]).pipe($I.annotate("NoteKind", { description: "What a Note is about, so the screen can group or filter notes." }))
/** One of the `NoteKind` names. */
export type NoteKind = typeof NoteKind.Type
/** `NoteKind` on the wire. */
export declare namespace NoteKind {
  export type Encoded =
    | "rowsAboveHeader"
    | "blankRows"
    | "secondTable"
    | "totalRow"
    | "duplicateHeader"
    | "emptyHeader"
    | "headerSpaces"
    | "cellSpaces"
    | "shortRows"
    | "extraCells"
    | "formulas"
    | "formulaWithoutResult"
    | "errorCells"
    | "unreadableCells"
    | "formatNotShown"
    | "dates"
    | "leadingZeros"
    | "longNumbers"
    | "mergedCells"
    | "hiddenRows"
    | "hiddenColumns"
    | "hiddenSheets"
    | "delimiter"
    | "notUtf8"
    | "strayQuote"
    | "wrongExtension"
    | "notesNotKept"
}
