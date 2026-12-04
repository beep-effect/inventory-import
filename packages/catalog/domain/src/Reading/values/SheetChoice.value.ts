/**
 * Which sheet a workbook's table came from and why, so the choice is never silent.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { SheetChoiceReason } from "./SheetChoiceReason.value.ts"

/**
 * Which sheet the table came from and why, so the choice is never silent.
 *
 * **Details**
 *
 * Which sheet the table came from and why, stated so the choice is never silent.
 *
 * @category models
 */
export class SheetChoice extends S.Opaque<SheetChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    position: S.Int.check(S.isGreaterThan(0)).annotateKey({
      description: "1-based position of the chosen sheet among all the workbook's sheets."
    }),
    sheetCount: S.Int.check(S.isGreaterThan(0)).annotateKey({
      description: "How many sheets the workbook has, hidden ones included."
    }),
    reason: SheetChoiceReason.annotateKey({
      description:
        "Why this sheet: the only one with data, the one with the most, the person's choice, or only hidden ones had data."
    }),
    explanation: S.String.annotateKey({ description: "One sentence for the screen: why this sheet." })
  })
    .check(
      S.makeFilter((choice) => choice.position <= choice.sheetCount, {
        title: "Sheet position in the workbook",
        description: "The chosen position is within the workbook's sheet count"
      })
    )
    .pipe(
      $I.annotate("SheetChoice", {
        description: "Which sheet the table came from and why, so the choice is never silent."
      })
    )
) {}
export declare namespace SheetChoice {
  /**
   * The `SheetChoice` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly position: number
    readonly sheetCount: number
    readonly reason: SheetChoiceReason.Encoded
    readonly explanation: string
  }
}
