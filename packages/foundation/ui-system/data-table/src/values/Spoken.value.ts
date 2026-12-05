/**
 * How a line says one value of a cell: in the cell's own sentence, or as its box writes it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A value said through its row in the cell's own sentence (`InSentence`: a whole number, a decimal or a day a column writes with its row), else as the cell's box writes it (`InBox`).
 *
 * @category models
 */
export const Spoken = S.TaggedUnion({
  InSentence: {
    text: S.String.pipe(S.annotateKey({ description: "The cell's sentence for the value, through its row." }))
  },
  InBox: {}
}).pipe($I.annotate("Spoken", { description: "How a line says one value of a cell." }))

/**
 * Runtime type of {@link Spoken}.
 *
 * @category models
 */
export type Spoken = typeof Spoken.Type

/**
 * Companion namespace for {@link Spoken}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace Spoken {
  /**
   * The cell's own sentence for the value.
   *
   * @category type-level
   */
  export type InSentence = Extract<Spoken, { readonly _tag: "InSentence" }>
  /**
   * Encoded forms of {@link InSentence}.
   *
   * @category type-level
   */
  export namespace InSentence {
    /**
     * Encoded form of {@link InSentence}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "InSentence"
      readonly text: string
    }
  }
  /**
   * No sentence: the value is said as its box writes it.
   *
   * @category type-level
   */
  export type InBox = Extract<Spoken, { readonly _tag: "InBox" }>
  /**
   * Encoded forms of {@link InBox}.
   *
   * @category type-level
   */
  export namespace InBox {
    /**
     * Encoded form of {@link InBox}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "InBox"
    }
  }
  /**
   * Encoded form of {@link Spoken}.
   *
   * @category type-level
   */
  export type Encoded = InSentence.Encoded | InBox.Encoded
}
