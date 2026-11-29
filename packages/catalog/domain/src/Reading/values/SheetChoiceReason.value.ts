/**
 * Why the reader took the sheet it took.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Why the reader took the sheet it took: the only one with data, the one with the most, or the person's choice. */
export const SheetChoiceReason = LiteralKit([
  "onlySheetWithData",
  "mostData",
  "chosenByPerson",
  "onlyHiddenSheetsHaveData"
]).annotate({
  description:
    "Why this sheet was read: the only one with data, the one with the most, the person's choice, or only hidden ones had data."
})
/** One of the `SheetChoiceReason` names. */
export type SheetChoiceReason = typeof SheetChoiceReason.Type
/** `SheetChoiceReason` on the wire. */
export declare namespace SheetChoiceReason {
  export type Encoded = "onlySheetWithData" | "mostData" | "chosenByPerson" | "onlyHiddenSheetsHaveData"
}
