/**
 * A number as a person typed it into a filter's box, without the spaces round it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A number typed into a filter, without the spaces round it
 *
 * **Details**
 *
 * A number as a person typed it into a filter's box, read without the spaces round it: "  12 " filters as 12. A box
 * that is only spaces reads as empty, which leaves that end of a range open.
 *
 * **Example** (A number typed into a filter, without the spaces round it)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { TypedNumberText } from "@inventory/catalog-contract/Item/values/TypedNumberText.value"
 *
 * S.decodeOption(TypedNumberText)(" 12.50 ") // => O.some("12.50")
 * ```
 *
 * @see {@link TypedNumberText.Encoded} for the typed number text supplied as a string
 * @category models
 */
export const TypedNumberText = S.Trim.pipe(
  $I.annotate("TypedNumberText", {
    description: "A number typed into a filter, without the spaces round it"
  })
)
export type TypedNumberText = typeof TypedNumberText.Type
export declare namespace TypedNumberText {
  /**
   * The encoded value of `TypedNumberText`, written out.
   *
   * @see {@link TypedNumberText} for the schema that checks the typed number text supplied as a string
   * @category models
   */
  export type Encoded = string
}
