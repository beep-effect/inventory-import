/**
 * What a column says of one value outside a cell, told apart: in its owner's words, or as written.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What a column says of one value, outside a cell (a box's choice, a quick filter's entry, a range's bound): its
 * owner's words where a level gives words for it (a code reads "Each"), else the value as written (a code its list
 * does not hold, a value of another type). Either way it says a text; which one is told apart.
 *
 * @category models
 */
export const Said = S.TaggedUnion({
  InWords: {
    text: S.String.pipe(S.annotateKey({ description: "The owner's words for the value." }))
  },
  AsWritten: {
    text: S.String.pipe(S.annotateKey({ description: "The value as written, where no level has words for it." }))
  }
}).pipe($I.annotate("Said", { description: "What a column says of one value: in its owner's words, or as written." }))

/**
 * Runtime type of {@link Said}.
 *
 * @category models
 */
export type Said = typeof Said.Type

/**
 * Companion namespace for {@link Said}.
 *
 * @category type-level
 */
export declare namespace Said {
  /**
   * Encoded form of {@link Said}.
   *
   * @category type-level
   */
  export type Encoded =
    | { readonly _tag: "InWords"; readonly text: string }
    | { readonly _tag: "AsWritten"; readonly text: string }
}
