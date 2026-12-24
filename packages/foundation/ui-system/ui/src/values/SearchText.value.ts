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

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * A cell or search value read as search text, none as no text.
 *
 * **Details**
 *
 * Text as it is, a finite number as its digits, and anything else as no text.
 *
 * @see {@link SearchText.Encoded} for the input alternatives `string` and `number`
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
  $I.annotate("SearchText", { description: "A cell or search value read as search text, none as no text." }),
  withStatics((schema) => {
    const decode = S.decodeUnknownResult(schema)
    return {
      decodeUnknownResult: decode,
      /** Read any value as search text, using empty text for unsupported input. */
      fromUnknown: (value: unknown): string => Result.getOrThrowWith(decode(value), identity)
    }
  })
)

export type SearchText = typeof SearchText.Type

export declare namespace SearchText {
  /**
   * Text, or a number before it is read as its digits.
   *
   * @see {@link SearchText} for the schema that distinguishes the cases `string` and `number`
   * @category models
   */
  export type Encoded = string | number
}
