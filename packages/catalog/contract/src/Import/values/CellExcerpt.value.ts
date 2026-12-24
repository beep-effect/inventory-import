/**
 * A cell quoted by a stored import case. The prefix ends on a whole character and its length is measured
 * in UTF-16 units, as in the spreadsheet and the original review.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

const limit = 80

/**
 * A long source cell cited by a stored reason or proposal
 *
 * **Details**
 *
 * A bounded prefix and original length retained for a long input cell.
 *
 * @see {@link CellExcerpt.Encoded} for the `prefix` and `length` fields
 * @category models
 */
export class CellExcerpt extends S.Opaque<CellExcerpt, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.String.check(S.isMaxLength(limit)).annotateKey({
      description: "Up to 80 UTF-16 units from the start of the cell"
    }),
    length: S.Int.check(S.isGreaterThan(limit)).annotateKey({
      description: "Length of the whole original cell in UTF-16 units"
    })
  }).pipe($I.annotate("CellExcerpt", { description: "A long source cell cited by a stored reason or proposal" }))
) {}
export declare namespace CellExcerpt {
  /**
   * The prefix and original length written in place of a long cell.
   *
   * @see {@link CellExcerpt} for the schema that checks the `prefix` and `length` fields
   * @category models
   */
  export interface Encoded {
    readonly prefix: string
    readonly length: number
  }
}

/**
 * A cell value retained in full or as an excerpt for later explanation.
 *
 * @see {@link CaseText.Encoded} for the input alternatives `string` and `CellExcerpt.Encoded`
 * @see {@link CellExcerpt} for the structured alternative to a plain string
 * @category models
 */
export const CaseText = S.Union([S.String, CellExcerpt]).pipe(
  $I.annotate("CaseText", { description: "A cell value retained in full or as an excerpt for later explanation." })
)
export type CaseText = typeof CaseText.Type
export declare namespace CaseText {
  /**
   * A complete cell string or its stored excerpt.
   *
   * @see {@link CaseText} for the schema that distinguishes the cases `string` and `CellExcerpt.Encoded`
   * @category models
   */
  export type Encoded = string | CellExcerpt.Encoded
}

/**
 * Preserve the complete short value, or the longest prefix through unit 80 that ends on a whole character.
 *
 * @category converting
 */
export const storedText = (value: CaseText): CaseText => {
  if (typeof value !== "string" || value.length <= limit) return value
  const head = Str.takeLeft(limit)(value)
  const prefix = /[\uD800-\uDBFF]$/.test(head) ? Str.takeLeft(limit - 1)(value) : head
  return CellExcerpt.make({ prefix, length: value.length })
}
