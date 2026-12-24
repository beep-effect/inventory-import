/**
 * A value as a cell's editor box writes it, told apart from a value its column's reading cannot write.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A value as a cell's editor box writes it, or not written.
 *
 * **Details**
 *
 * A value written through its column's reading (`Written`: "12.50", or a day as the column writes it), or a value
 * that reading cannot write (`Unwritten`: a value of another type than the column reads).
 *
 * @see {@link BoxText.Encoded} for the input alternatives `Written.Encoded` and `Unwritten.Encoded`
 * @category models
 */
export const BoxText = S.TaggedUnion({
  Written: { text: S.String.pipe(S.annotateKey({ description: "The value as the column's reading writes it." })) },
  Unwritten: {}
}).pipe($I.annotate("BoxText", { description: "A value as a cell's editor box writes it, or not written." }))

export type BoxText = typeof BoxText.Type

export declare namespace BoxText {
  /**
   * The value as the column's reading writes it.
   *
   * @category models
   */
  export type Written = Extract<BoxText, { readonly _tag: "Written" }>
  /**
   * Encoded forms of {@link Written}.
   *
   * @category models
   */
  export namespace Written {
    /**
     * Encoded form of {@link Written}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Written"
      readonly text: string
    }
  }
  /**
   * A value the column's reading cannot write.
   *
   * @category models
   */
  export type Unwritten = Extract<BoxText, { readonly _tag: "Unwritten" }>
  /**
   * Encoded forms of {@link Unwritten}.
   *
   * @category models
   */
  export namespace Unwritten {
    /**
     * Encoded form of {@link Unwritten}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unwritten"
    }
  }
  /**
   * Encoded form of {@link BoxText}.
   *
   * @see {@link BoxText} for the schema that distinguishes the cases `Written.Encoded` and `Unwritten.Encoded`
   * @category models
   */
  export type Encoded = Written.Encoded | Unwritten.Encoded
}
