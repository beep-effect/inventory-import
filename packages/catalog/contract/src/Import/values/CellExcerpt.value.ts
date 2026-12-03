/**
 * A cell quoted by a stored import case. The prefix ends on a whole character and its length is measured
 * in UTF-16 units, as in the spreadsheet and the original review.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

const limit = 80

export class CellExcerpt extends S.Opaque<CellExcerpt, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.String.check(S.isMaxLength(limit)).annotateKey({
      description: "Up to 80 UTF-16 units from the start of the cell"
    }),
    length: S.Int.check(S.isGreaterThan(limit)).annotateKey({
      description: "Length of the whole original cell in UTF-16 units"
    })
  }).annotate({ identifier: "CellExcerpt", description: "A long source cell cited by a stored reason or proposal" })
) {}
export declare namespace CellExcerpt {
  export interface Encoded {
    readonly prefix: string
    readonly length: number
  }
}

export const CaseText = S.Union([S.String, CellExcerpt])
export type CaseText = typeof CaseText.Type
export declare namespace CaseText {
  export type Encoded = string | CellExcerpt.Encoded
}

/** Preserve the complete short value, or the longest prefix through unit 80 that ends on a whole character. */
export const storedText = (value: CaseText): CaseText => {
  if (typeof value !== "string" || value.length <= limit) return value
  const head = Str.takeLeft(limit)(value)
  const prefix = /[\uD800-\uDBFF]$/.test(head) ? Str.takeLeft(limit - 1)(value) : head
  return CellExcerpt.make({ prefix, length: value.length })
}
