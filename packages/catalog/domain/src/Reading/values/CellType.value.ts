/**
 * What a cell was in the file, as the reader found it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What the cell was in the file. A CSV's cells are text or empty; a workbook keeps its stored type.
 *
 * **Details**
 *
 * What a cell was in the file. A CSV has no types, so its cells are `Text` or `Empty`; a workbook's cells keep the
 * type the spreadsheet stored. The app decides what a text "12" means, never the reader.
 *
 * @see {@link CellType.Encoded} for the input alternatives including `"Text"` and `"Number"`
 * @category models
 */
export const CellType = LiteralKit(["Text", "Number", "Date", "Boolean", "Empty", "Error"]).pipe(
  $I.annotate("CellType", {
    description: "What the cell was in the file. A CSV's cells are text or empty; a workbook keeps its stored type."
  })
)
export type CellType = typeof CellType.Type
export declare namespace CellType {
  /**
   * The `CellType` shape as it is encoded.
   *
   * @see {@link CellType} for the schema that distinguishes the cases including `"Text"` and `"Number"`
   * @category models
   */
  export type Encoded = "Text" | "Number" | "Date" | "Boolean" | "Empty" | "Error"
}
