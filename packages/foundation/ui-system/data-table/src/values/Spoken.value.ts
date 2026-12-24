/**
 * How a line says one value of a cell: in the cell's own sentence, or as its box writes it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * How a line says one value of a cell.
 *
 * **Details**
 *
 * A value said through its row in the cell's own sentence (`InSentence`: a whole number, a decimal or a day a column
 * writes with its row), else as the cell's box writes it (`InBox`).
 *
 * @see {@link Spoken.Encoded} for the input alternatives `InSentence.Encoded` and `InBox.Encoded`
 * @category models
 */
export const Spoken = S.TaggedUnion({
  InSentence: {
    text: S.String.pipe(S.annotateKey({ description: "The cell's sentence for the value, through its row." }))
  },
  InBox: {}
}).pipe($I.annotate("Spoken", { description: "How a line says one value of a cell." }))

export type Spoken = typeof Spoken.Type

export declare namespace Spoken {
  /**
   * The cell's own sentence for the value.
   *
   * @category models
   */
  export type InSentence = Extract<Spoken, { readonly _tag: "InSentence" }>
  /**
   * Encoded forms of {@link InSentence}.
   *
   * @category models
   */
  export namespace InSentence {
    /**
     * Encoded form of {@link InSentence}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InSentence"
      readonly text: string
    }
  }
  /**
   * No sentence: the value is said as its box writes it.
   *
   * @category models
   */
  export type InBox = Extract<Spoken, { readonly _tag: "InBox" }>
  /**
   * Encoded forms of {@link InBox}.
   *
   * @category models
   */
  export namespace InBox {
    /**
     * Encoded form of {@link InBox}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InBox"
    }
  }
  /**
   * Encoded form of {@link Spoken}.
   *
   * @see {@link Spoken} for the schema that distinguishes the cases `InSentence.Encoded` and `InBox.Encoded`
   * @category models
   */
  export type Encoded = InSentence.Encoded | InBox.Encoded
}
