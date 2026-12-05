/**
 * A value as a cell's editor box writes it, told apart from a value its column's reading cannot write.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A value written through its column's reading (`Written`, "12.50", "2026-03-04"), or a value that reading cannot
 * write (`Unwritten`: a value of another type than the column reads).
 *
 * @category models
 */
export const BoxText = S.TaggedUnion({
  Written: { text: S.String.pipe(S.annotateKey({ description: "The value as the column's reading writes it." })) },
  Unwritten: {}
}).pipe($I.annotate("BoxText", { description: "A value as a cell's editor box writes it, or not written." }))

/**
 * Runtime type of {@link BoxText}.
 *
 * @category models
 */
export type BoxText = typeof BoxText.Type

/**
 * Companion namespace for {@link BoxText}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace BoxText {
  /**
   * The value as the column's reading writes it.
   *
   * @category type-level
   */
  export type Written = Extract<BoxText, { readonly _tag: "Written" }>
  /**
   * Encoded forms of {@link Written}.
   *
   * @category type-level
   */
  export namespace Written {
    /**
     * Encoded form of {@link Written}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Written"
      readonly text: string
    }
  }
  /**
   * A value the column's reading cannot write.
   *
   * @category type-level
   */
  export type Unwritten = Extract<BoxText, { readonly _tag: "Unwritten" }>
  /**
   * Encoded forms of {@link Unwritten}.
   *
   * @category type-level
   */
  export namespace Unwritten {
    /**
     * Encoded form of {@link Unwritten}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Unwritten"
    }
  }
  /**
   * Encoded form of {@link BoxText}.
   *
   * @category type-level
   */
  export type Encoded = Written.Encoded | Unwritten.Encoded
}
