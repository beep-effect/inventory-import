/**
 * What a model answers a request for suggestions with, before the guard rates it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A model's suggestions for an import: names, categories and columns, with no rating
 *
 * **Details**
 *
 * What a model answers with: a value per row it was shown, and a heading per field. No rating: the guard rates.
 *
 * @see {@link SuggestAnswer.Encoded} for fields such as `names` and `categories`
 * @category models
 */
export class SuggestAnswer extends S.Opaque<SuggestAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    names: S.Array(
      S.Struct({
        rowNumber: S.Int.annotateKey({ description: "A rowNumber from rowsWithoutName" }),
        name: S.Trim.annotateKey({
          description: "A short name for the item, taken from its description: the thing itself, in title case"
        })
      })
    ),
    categories: S.Array(
      S.Struct({
        rowNumber: S.Int.annotateKey({ description: "A rowNumber from rowsWithoutCategory" }),
        category: S.Trim.annotateKey({ description: "One value copied from the categories list, exactly as written" })
      })
    ),
    columns: S.Array(
      S.Struct({
        field: S.String.annotateKey({ description: "A field from fieldsWithoutColumn" }),
        heading: S.String.annotateKey({ description: "A heading from unusedHeadings, exactly as written" })
      })
    )
  }).pipe(
    $I.annotate("SuggestAnswer", {
      description: "A model's suggestions for an import: names, categories and columns, with no rating"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeOption = S.decodeOption(this)
}
export declare namespace SuggestAnswer {
  /**
   * The `SuggestAnswer` shape as it is encoded.
   *
   * @see {@link SuggestAnswer} for the schema that checks fields such as `names` and `categories`
   * @category models
   */
  export interface Encoded {
    readonly names: ReadonlyArray<{ readonly rowNumber: number; readonly name: string }>
    readonly categories: ReadonlyArray<{ readonly rowNumber: number; readonly category: string }>
    readonly columns: ReadonlyArray<{ readonly field: string; readonly heading: string }>
  }
}
