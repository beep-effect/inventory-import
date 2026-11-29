/**
 * Which sheet a workbook's table came from and why, so the choice is never silent.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
import { SheetChoiceReason } from "./SheetChoiceReason.value.ts"

/** Which sheet the table came from and why, stated so the choice is never silent. */
export const SheetChoice = S.Struct({
  name: S.String,
  position: S.Int.annotateKey({
    description: "1-based position of the chosen sheet among all the workbook's sheets."
  }),
  sheetCount: S.Int.annotateKey({ description: "How many sheets the workbook has, hidden ones included." }),
  reason: SheetChoiceReason.annotateKey({
    description:
      "Why this sheet: the only one with data, the one with the most, the person's choice, or only hidden ones had data."
  }),
  explanation: S.String.annotateKey({ description: "One sentence for the screen: why this sheet." })
}).annotate({ description: "Which sheet the table came from and why, so the choice is never silent." })
/** A decoded `SheetChoice`. */
export type SheetChoice = typeof SheetChoice.Type
