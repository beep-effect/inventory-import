/**
 * A value read as search text: text as it is, a number as its digits, anything else as no text. The held list's
 * cells and the table's search are read the same way.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../internal/identity.ts"

/**
 * A cell or search value read as search text, none as no text.
 *
 * **Details**
 *
 * Text as it is, a finite number as its digits, and anything else as no text.
 *
 * @category models
 */
export const SearchText = S.Union([
  S.String,
  S.Finite.pipe(
    S.decodeTo(
      S.String,
      SchemaTransformation.transform({ decode: (value: number): string => String(value), encode: Number })
    )
  )
]).pipe(
  S.catchDecoding(() => Effect.succeedSome("")),
  $I.annotate("SearchText", { description: "A cell or search value read as search text, none as no text." })
)

export type SearchText = typeof SearchText.Type

export declare namespace SearchText {
  /**
   * Text, or a number before it is read as its digits.
   *
   * @category models
   */
  export type Encoded = string | number
}

/**
 * Any value as search text: a value that is neither text nor a finite number is no text.
 *
 * **Example** (Making a numeric cell searchable)
 *
 * ```ts
 * import { searchTextOf } from "./SearchText.value.ts"
 *
 * searchTextOf(12) // => "12"
 * ```
 *
 * @category converting
 */
export const searchTextOf = (value: unknown): string =>
  Result.getOrThrowWith(S.decodeUnknownResult(SearchText)(value), identity)
