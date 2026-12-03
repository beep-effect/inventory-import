/**
 * Why the reader took the sheet it took.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * Why the reader took the sheet it took: the only one with data, the one with the most, or the person's choice.
 *
 * @category models
 */
export const SheetChoiceReason = LiteralKit([
  "OnlySheetWithData",
  "MostData",
  "ChosenByPerson",
  "OnlyHiddenSheetsHaveData"
]).annotate({
  description:
    "Why this sheet was read: the only one with data, the one with the most, the person's choice, or only hidden ones had data."
})
export type SheetChoiceReason = typeof SheetChoiceReason.Type
export declare namespace SheetChoiceReason {
  export type Encoded = "OnlySheetWithData" | "MostData" | "ChosenByPerson" | "OnlyHiddenSheetsHaveData"
}
