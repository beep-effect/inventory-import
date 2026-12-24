/**
 * Numeric values in the editor follow the file readers. A decimal example reaches the message as literal text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * An explanation of the number format accepted by an item editor field.
 *
 * @see {@link EditorNumber.Encoded} for the cases tagged `Cost` and `Quantity` among others
 * @category models
 */
export const EditorNumber = S.TaggedUnion({
  Cost: { example: S.String },
  Quantity: {},
  Reorder: {}
}).pipe(
  $I.annotate("EditorNumber", { description: "An explanation of the number format accepted by an item editor field." })
)
export type EditorNumber = typeof EditorNumber.Type
export declare namespace EditorNumber {
  /**
   * The editor field’s tagged number-format message before decoding.
   *
   * @see {@link EditorNumber} for the schema that checks the cases tagged `Cost` and `Quantity` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Cost"; readonly example: string }
    | { readonly _tag: "Quantity" }
    | { readonly _tag: "Reorder" }
}
/**
 * Input guidance for cost and whole-number quantity fields.
 *
 * @category constants
 */
export const editorNumbers = {
  cases: EditorNumber,
  en: {
    Cost: "Enter the unit cost in dollars using a decimal point, for example {$example}. Use up to four decimal places.",
    Quantity: "Enter the quantity as whole digits, for example 120 or 0.",
    Reorder: "Enter the reorder point as whole digits or leave it empty."
  },
  es: {
    Cost: modelEntry({
      text: "Introduzca el costo unitario en dólares usando un punto decimal, por ejemplo {$example}. Use hasta cuatro decimales.",
      sourceHash: "1db88eaef160f3f9d93af47cfb98a9a2b832d744106db2f75c7136a64bad3e49",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Quantity: modelEntry({
      text: "Introduzca la cantidad con dígitos enteros, por ejemplo 120 o 0.",
      sourceHash: "4046d59820c607e2d51953a41e2b26d35d7b270b5697feadea8ab31a3a9ca2d8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Reorder: modelEntry({
      text: "Introduzca el punto de reorden con dígitos enteros o déjelo vacío.",
      sourceHash: "0d007c23fb333fb995153c2d9928863a9dbb5a253424849ca9d70c0e0539368d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof EditorNumber>
