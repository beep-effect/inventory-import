/**
 * What a model answers a request for suggestions with, before the guard rates it.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

/** What a model answers with: a value per row it was shown, and a heading per field. No rating: the guard rates. */
export const SuggestAnswer = S.Struct({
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
}).annotate({ description: "A model's suggestions for an import: names, categories and columns, with no rating" })
/** The decoded value of `SuggestAnswer`. */
export type SuggestAnswer = typeof SuggestAnswer.Type
