/**
 * Why the reader took the sheet it took.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Why this sheet was read: the only one with data, the one with the most, the person's choice, or only hidden ones had data.
 *
 * **Details**
 *
 * Why the reader took the sheet it took: the only one with data, the one with the most, the person's choice, or the largest hidden one when only hidden sheets had data.
 *
 * @see {@link SheetChoiceReason.Encoded} for the input alternatives including `"OnlySheetWithData"` and `"MostData"`
 * @category models
 */
export const SheetChoiceReason = LiteralKit([
  "OnlySheetWithData",
  "MostData",
  "ChosenByPerson",
  "OnlyHiddenSheetsHaveData"
]).pipe(
  $I.annotate("SheetChoiceReason", {
    description:
      "Why this sheet was read: the only one with data, the one with the most, the person's choice, or only hidden ones had data."
  })
)
export type SheetChoiceReason = typeof SheetChoiceReason.Type
export declare namespace SheetChoiceReason {
  /**
   * The `SheetChoiceReason` shape as it is encoded.
   *
   * @see {@link SheetChoiceReason} for the schema that distinguishes the cases including `"OnlySheetWithData"` and `"MostData"`
   * @category models
   */
  export type Encoded = "OnlySheetWithData" | "MostData" | "ChosenByPerson" | "OnlyHiddenSheetsHaveData"
}
