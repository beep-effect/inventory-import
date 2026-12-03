/**
 * What a cell was in the file, as the reader found it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What a cell was in the file. A CSV has no types, so its cells are `text` or `empty`; a workbook's cells keep the
 * type the spreadsheet stored. The app decides what a text "12" means, never the reader.
 */
export const CellType = LiteralKit(["text", "number", "date", "boolean", "empty", "error"]).pipe($I.annotate("CellType", {
  description: "What the cell was in the file. A CSV's cells are text or empty; a workbook keeps its stored type."
}))
/** One of the `CellType` names. */
export type CellType = typeof CellType.Type
/** `CellType` on the wire. */
export declare namespace CellType {
  export type Encoded = "text" | "number" | "date" | "boolean" | "empty" | "error"
}
