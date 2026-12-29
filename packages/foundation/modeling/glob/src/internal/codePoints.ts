/**
 * Counts and offsets by code point, so that a character outside the basic plane is one character and not two halves.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Str from "effect/String"

/**
 * Counts the characters of a text. A pair of halves is one, and a half on its own is one.
 *
 * **Example** (Count a character outside the basic plane)
 *
 * ```ts
 * import { codePointLength } from "./codePoints.ts"
 *
 * codePointLength("a\u{1000d}") // => 2
 * codePointLength("a\ud800") // => 2
 * ```
 *
 * @category getters
 */
export const codePointLength = (text: string): number => A.fromIterable(text).length

/**
 * Tells whether an offset stands between the two halves of one character.
 *
 * **Example** (Find the offset inside a pair)
 *
 * ```ts
 * import { splitsPair } from "./codePoints.ts"
 *
 * splitsPair("a\u{1000d}", 2) // => true
 * splitsPair("a\u{1000d}", 1) // => false
 * ```
 *
 * @category predicates
 */
export const splitsPair: {
  /**
   * Data-last: the offset first, for a pipe.
   *
   * **Example** (Check the end of a text)
   *
   * ```ts
   * import { splitsPair } from "./codePoints.ts"
   *
   * splitsPair(2)("\u{1000d}") // => false
   * ```
   */
  (offset: number): (text: string) => boolean
  /**
   * Data-first: the text, then the offset.
   *
   * **Example** (Check two halves in the wrong order)
   *
   * ```ts
   * import { splitsPair } from "./codePoints.ts"
   *
   * splitsPair("\udc0d\ud800", 1) // => false
   * ```
   */
  (text: string, offset: number): boolean
} = dual(
  2,
  (text: string, offset: number): boolean =>
    offset > 0 && /^[\ud800-\udbff][\udc00-\udfff]/.test(Str.slice(offset - 1, offset + 1)(text))
)
